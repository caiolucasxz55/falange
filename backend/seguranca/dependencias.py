"""Quem esta chamando, e pode fazer o que.

Quatro portas chegam aqui, e a ordem importa:

1. **access token (JWT)** no `Authorization: Bearer` -- uma pessoa logada.
   A assinatura prova que ninguem forjou o token, mas o PAPEL vem do banco,
   nao do token: rebaixar ou desativar alguem tem efeito no request
   seguinte, nao no vencimento do token.
2. **token de conexao do MCP** (`flg_...`), tambem no `Bearer` -- uma
   pessoa conectando a IA dela de qualquer maquina, sem ter o repositorio.
   Identifica a MESMA conta do login, com o papel lido do banco igual. E o
   que faz a identidade por pessoa sobreviver a porta do MCP: antes dele,
   quem entrava pelo SSE usava as credenciais do servidor, e duas pessoas
   eram a mesma conta. Quem fala e a IA da pessoa, entao a permissao e a
   do dono INTERSECAO a do papel `ia`; a autoria continua sendo do dono.
3. **token compartilhado + `X-Falange-Fonte: mcp`** -- a conta de servico
   `falange-ia`. E o que torna as travas da IA regra de papel em vez de
   checagem de header.
4. **token compartilhado sem o header** -- a tela antes de ter login. Com
   `EXIGIR_LOGIN=false` isto e tratado como admin sem login, que e o
   comportamento de antes da V2; com true, e 401.

O middleware ja barrou quem nao tem token nenhum. Aqui o assunto e
identidade, nao porta.
"""

from typing import Optional

from fastapi import Depends, Header, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from backend.config import settings
from backend.db import get_session
from backend.dominio import papeis
from backend.models import Papel, Projeto, Usuario
from backend.repositorio import projetos as repo_projetos
from backend.repositorio import tokens_mcp as repo_tokens
from backend.repositorio import usuarios as repo
from backend.seguranca import token_mcp as mod_token_mcp
from backend.seguranca.contexto import definir_autor
from backend.seguranca.sessao import ler_access
from backend.seguranca.token import FONTE_MCP, PREFIXO


class Chamador:
    """Quem fez o request.

    `usuario` e None so no caso 4 (tela sem login, EXIGIR_LOGIN=false), e
    ai `sem_login` e True e o papel e admin -- para a V1 nao quebrar durante
    a transicao. Todo o resto do codigo pergunta `pode(...)` e nao precisa
    saber por qual porta a pessoa entrou.

    `via_ia` marca as duas portas da IA: o token de conexao (a IA de uma
    pessoa, com o papel DELA em `papel`) e a conta de servico. Por ela, a
    permissao e a intersecao com o papel `ia` (`dominio.papeis.pode`), e a
    autoria continua sendo do dono: `usuario` e `id` sao os dele.
    """

    def __init__(
        self,
        usuario: Optional[Usuario],
        papel: Optional[str],
        sem_login: bool = False,
        via_ia: bool = False,
    ):
        self.usuario = usuario
        self.papel = papel
        self.sem_login = sem_login
        self.via_ia = via_ia

    @property
    def id(self) -> Optional[int]:
        return self.usuario.id if self.usuario else None

    @property
    def nome(self) -> Optional[str]:
        """Nome de exibicao, usado para comparar com o campo `responsavel`.

        None sem login: ai nao da para provar que a pessoa e o responsavel
        que ela digitou, e atribuir passa a exigir permissao.
        """
        return self.usuario.nome if self.usuario else None

    @property
    def e_ia(self) -> bool:
        """Quem age e uma IA: a conta de servico ou a IA de alguem."""
        return self.via_ia or self.e_conta_de_servico

    @property
    def e_conta_de_servico(self) -> bool:
        """A conta `falange-ia` em si, que nao tem dono humano.

        Separado de `e_ia` porque ha UMA pergunta em que os dois casos
        respondem diferente: quem assina. A IA de uma pessoa escreve em
        nome dela; a conta de servico nao e ninguem.
        """
        return self.papel == papeis.PAPEL_IA

    def pode(self, acao: str) -> bool:
        return papeis.pode(self.papel, acao, via_ia=self.e_ia)

    def acoes(self) -> list[str]:
        """O que este chamador alcanca de fato, ja com a trava da IA."""
        return papeis.acoes_de(self.papel, via_ia=self.e_ia)

    def fonte(self, fonte_pedida: Optional[str]) -> Optional[str]:
        """A fonte desta escrita (ver `dominio.papeis.fonte_da_escrita`)."""
        return papeis.fonte_da_escrita(self.e_ia, fonte_pedida)

    def exigir(self, acao: str) -> None:
        """Levanta 403 com uma mensagem que diz o que falta, nao so 'nao'."""
        if not self.pode(acao):
            if self.e_ia:
                raise HTTPException(
                    403,
                    f"a IA nao pode '{acao}': peca ao dev para fazer isso na tela",
                )
            raise HTTPException(
                403, f"papel '{self.papel}' nao pode '{acao}'"
            )

    def exigir_propria(self, acao: str, autor_id: Optional[int]) -> None:
        """Permite a acao ampla, ou a restrita quando o item e do chamador.

        E o caso do dev: apaga o que criou, nao o que o time criou.
        """
        if self.pode(acao):
            return
        restrita = f"{acao}_propria"
        if self.pode(restrita) and autor_id is not None and autor_id == self.id:
            return
        if self.pode(restrita):
            raise HTTPException(403, f"papel '{self.papel}' so pode {restrita}")
        self.exigir(acao)


async def _do_access(
    session: AsyncSession, cabecalho: str
) -> Optional[Chamador]:
    """Resolve um JWT. None quando o cabecalho nao carrega um JWT nosso."""
    if not settings.jwt_segredo:
        return None
    corpo = ler_access(cabecalho[len(PREFIXO) :], settings.jwt_segredo)
    if corpo is None:
        return None

    sessao = await repo.buscar_sessao(session, corpo["sessao_id"])
    if not repo.sessao_viva(sessao) or sessao.usuario_id != corpo["usuario_id"]:
        raise HTTPException(401, "sessao encerrada ou expirada; entre de novo")

    usuario = await repo.buscar(session, corpo["usuario_id"])
    if usuario is None or not usuario.ativo:
        raise HTTPException(401, "usuario inativo ou removido")

    # Papel do BANCO, nao do token.
    return Chamador(usuario, usuario.papel.value)


async def _resolver_token_mcp(request: Request, session: AsyncSession):
    """A linha do token de conexao desta requisicao, resolvida UMA vez.

    Memoizada em `request.state` porque DUAS dependencias precisam dela --
    `obter_chamador` (quem e a pessoa) e `obter_projeto` (onde ela
    escreve) -- e o FastAPI nao garante a ordem entre elas. Sem isto, cada
    request validaria o token duas vezes e gravaria `ultimo_uso_em` duas
    vezes.

    Devolve None quando o header nao tem a cara de um token nosso: ai o
    porteiro segue tentando as outras credenciais. Mas quando TEM a cara e
    nao presta, levanta 401 -- um token no nosso formato que nao confere e
    uma tentativa, nao um cliente de outro tipo.
    """
    if hasattr(request.state, "token_mcp_resolvido"):
        return request.state.token_mcp_resolvido

    request.state.token_mcp_resolvido = None

    cabecalho = request.headers.get("authorization") or ""
    if not cabecalho.startswith(PREFIXO):
        return None
    separado = mod_token_mcp.partes(cabecalho[len(PREFIXO) :])
    if separado is None:
        return None
    prefixo, segredo = separado

    # Um SELECT por indice unico, e so depois o hash. E para isto que o
    # prefixo existe em claro: sem ele, conferir um token exigiria hashear
    # contra todas as linhas da tabela.
    linha = await repo_tokens.buscar_por_prefixo(session, prefixo)
    if not repo_tokens.token_vivo(linha) or not mod_token_mcp.confere(
        segredo, linha.hash_segredo if linha else None
    ):
        # Mesma resposta para prefixo inexistente, segredo errado, token
        # revogado e token vencido: distinguir entrega informacao de graca.
        raise HTTPException(401, "token de conexao invalido, revogado ou vencido")

    request.state.token_mcp_resolvido = linha
    await repo_tokens.marcar_uso(session, linha.id)
    return linha


async def _do_token_mcp(
    request: Request, session: AsyncSession
) -> Optional[Chamador]:
    """O chamador por tras de um token de conexao, ou None."""
    linha = await _resolver_token_mcp(request, session)
    if linha is None:
        return None

    usuario = await repo.buscar(session, linha.usuario_id)
    if usuario is None or not usuario.ativo:
        raise HTTPException(401, "usuario inativo ou removido")

    # Papel do BANCO, como no JWT: o token identifica, nao congela
    # permissao. Rebaixar alguem vale no request seguinte.
    #
    # E `via_ia`: quem usa o token de conexao e a IA da pessoa, nao a
    # pessoa. Sem isto o Claude de um admin era admin -- ativava
    # preferencia, promovia a propria autonomia, mexia em usuario. O papel
    # fica o do dono (a IA nunca alcanca mais que ele); a permissao e a
    # intersecao com `ia`.
    return Chamador(usuario, usuario.papel.value, via_ia=True)


async def _projeto_do_token(request: Request, session: AsyncSession):
    """O projeto amarrado ao token desta requisicao, ou None."""
    linha = await _resolver_token_mcp(request, session)
    if linha is None:
        return None

    projeto = await repo_projetos.buscar(session, linha.projeto_id)
    if projeto is None:
        # O projeto do token foi apagado. A FK e CASCADE, entao isto nao
        # deveria acontecer -- se acontecer, recusar e melhor que cair no
        # `padrao` e escrever no lugar errado.
        raise HTTPException(
            409, "o projeto deste token de conexao nao existe mais"
        )
    return projeto


def veio_de_token_mcp(request: Request) -> bool:
    """Esta requisicao se autenticou com um token de conexao?

    Le o que `_resolver_token_mcp` memoizou. Serve para as rotas que
    exigem uma PESSOA de fato logada, nao uma credencial de maquina que
    ela gerou.
    """
    return getattr(request.state, "token_mcp_resolvido", None) is not None


async def obter_projeto(
    request: Request,
    session: AsyncSession = Depends(get_session),
    x_falange_projeto: Optional[str] = Header(default=None),
) -> Projeto:
    """Em qual projeto esta esta chamada.

    Ordem: o token de conexao manda, depois o header, depois o `padrao`.

    O token vem primeiro porque quem conecta de fora nao tem um
    `.mcp.json` nosso para definir `FALANGE_PROJETO` -- deixar cair no
    `padrao` escreveria no projeto errado em silencio, que e o erro que a
    Fase D resolveu com 404 em slug desconhecido. O projeto foi escolhido
    quando o token nasceu; e ali que a decisao foi tomada.
    """
    do_token = await _projeto_do_token(request, session)
    if do_token is not None:
        return do_token

    if x_falange_projeto:
        projeto = await repo_projetos.buscar_por_slug(session, x_falange_projeto)
        if projeto is None:
            raise HTTPException(
                404, f"projeto '{x_falange_projeto}' nao existe"
            )
        return projeto

    padrao = await repo_projetos.buscar_padrao(session)
    if padrao is None:
        raise HTTPException(
            503, "projeto padrao ausente; rode as migrations"
        )
    return padrao


def _marcar_autor(chamador: Chamador) -> Chamador:
    """Deixa o id do chamador visivel para o registro de eventos.

    O repositorio escreve a linha de historia na mesma transacao da
    mudanca, e nao conhece quem chamou. Ver `seguranca/contexto.py` --
    inclusive o limite: so registro, nunca autorizacao.
    """
    definir_autor(chamador.id)
    return chamador


async def obter_chamador(
    request: Request,
    session: AsyncSession = Depends(get_session),
    x_falange_fonte: Optional[str] = Header(default=None),
) -> Chamador:
    cabecalho = request.headers.get("authorization") or ""

    if cabecalho.startswith(PREFIXO):
        chamador = await _do_access(session, cabecalho)
        if chamador is not None:
            return _marcar_autor(chamador)

        # JWT vem antes porque e o caso mais comum (toda a tela), e porque
        # `partes()` do token de conexao e barato: so olha o formato, sem
        # ir ao banco quando nao casa.
        chamador = await _do_token_mcp(request, session)
        if chamador is not None:
            return _marcar_autor(chamador)

    # Nao era JWT nem token de conexao: e o token compartilhado, que o
    # middleware ja validou.
    if x_falange_fonte == FONTE_MCP:
        conta = await repo.buscar_conta_ia(session)
        if conta is None or not conta.ativo:
            raise HTTPException(
                503, "conta de servico falange-ia ausente ou inativa; rode as migrations"
            )
        return _marcar_autor(Chamador(conta, conta.papel.value, via_ia=True))

    # Transicao, e so para o bootstrap: o token compartilhado vale como admin
    # enquanto nao existe nenhuma conta humana. Depois da primeira, fecha --
    # senao bastaria apagar o cookie de sessao para virar admin.
    if papeis.admin_sem_login(
        settings.exigir_login, await repo.existe_conta_humana(session)
    ):
        return _marcar_autor(Chamador(None, Papel.admin.value, sem_login=True))

    raise HTTPException(
        401, "faca login: o token compartilhado nao identifica ninguem"
    )
