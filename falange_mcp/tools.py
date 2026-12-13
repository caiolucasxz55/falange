"""Logica das tools do Falange.

Este modulo NAO sabe o que e stdio ou SSE. Nenhum import de transporte,
nenhum decorator de servidor. Sao funcoes Python comuns -- o que permite
testar cada uma sem subir servidor nenhum.

Regra: as tools falam com o backend por HTTP. Nunca com o Postgres direto.
"""

import os
import re
from pathlib import Path

import httpx

from falange_mcp import credencial, git, transporte
from falange_mcp.config import settings
from falange_mcp.template import (
    BLOCOS,
    ESTIMATIVAS,
    NIVEIS_AUTONOMIA,
    ORIGENS_PREFERENCIA,
    PRIORIDADES,
    STATUS,
    TEMPLATE_CONTRATO,
    TIPOS_ACAO,
    TIPOS_DECISAO,
    TIPOS_EVIDENCIA,
    normalizar,
    validar_pre_task,
)

BACKEND = settings.backend_url

EXTENSOES_OK = {
    ".md", ".txt", ".rst", ".py", ".js", ".ts", ".tsx", ".jsx",
    ".json", ".yaml", ".yml", ".toml", ".sql", ".sh",
}
MAX_CHARS = 20_000
MAX_CHARS_PASTA = 60_000

# Teto por arquivo, em bytes. O corte de MAX_CHARS_PASTA e acumulado: sem
# este, um unico arquivo gigante seria lido inteiro para a memoria antes de
# qualquer verificacao.
MAX_BYTES_ARQUIVO = 1_000_000

# Pastas que nunca interessam: dependencia, build e lixo de ferramenta.
PASTAS_IGNORADAS = {
    ".git", "node_modules", ".venv", "__pycache__", ".next", "dist", "build",
    ".pytest_cache", ".mypy_cache", ".ruff_cache",
}

# Documentacao primeiro, codigo depois: a IA le o "porque" antes do "como".
EXTENSOES_DOC = {".md", ".rst", ".txt"}


def _erro_422(corpo: dict) -> str:
    """Traduz o 422 do FastAPI em uma frase acionavel."""
    partes = []
    for item in corpo.get("detail", []):
        campo = ".".join(str(x) for x in item.get("loc", []) if x != "body")
        partes.append(f"{campo}: {item.get('msg', 'invalido')}")
    return "; ".join(partes) or "payload invalido"


# O backend usa isto para saber que quem chamou foi a IA. Sem o header, a
# alteracao conta como correcao humana e vira aprendizado.
CABECALHO_FONTE = {"X-Falange-Fonte": "mcp"}


def _cabecalho_projeto() -> dict:
    """Em que projeto este servidor escreve.

    Vazio nao manda o header, e o backend cai no projeto padrao --
    e o que mantem funcionando quem ainda nao configurou nada.
    """
    if not settings.falange_projeto:
        return {}
    return {"X-Falange-Projeto": settings.falange_projeto}


def _pedir(metodo: str, caminho: str, **kw):
    """Chama o backend e NUNCA levanta: devolve o json ou {'erro': <frase>}.

    Uma excecao vira 'Error executing tool X' do lado do client MCP, o que
    nao diz nada para a IA. Um dict com 'erro' ela consegue ler e corrigir.
    """
    try:
        cabecalhos = {
            **CABECALHO_FONTE,
            **_cabecalho_projeto(),
            **(kw.pop("headers", None) or {}),
        }
        # A credencial de QUEM chamou, quando houver; senao o token do
        # servidor. Ver `falange_mcp/credencial.py`: no SSE, mandar sempre o
        # token do servidor fazia duas pessoas virarem a mesma conta.
        token = credencial.atual()
        if token:
            cabecalhos["Authorization"] = f"Bearer {token}"
        r = httpx.request(
            metodo, f"{BACKEND}{caminho}", timeout=10, headers=cabecalhos, **kw
        )
    except httpx.HTTPError as e:
        return {"erro": f"backend inacessivel em {BACKEND}: {e}"}

    if r.status_code == 429:
        return {"erro": f"limite de requisicoes: {r.json().get('detail', '')}"}
    if r.status_code == 403:
        return {"erro": str(r.json().get("detail", "acao nao permitida pelo MCP"))}
    if r.status_code == 401:
        # A mensagem depende de QUAL credencial foi usada: quem conectou
        # com token proprio nao tem `API_TOKEN` nenhum para conferir, e
        # mandar essa pessoa olhar o `.env` do servidor seria uma caca ao
        # tesouro para um token que ela so precisa gerar de novo.
        detalhe = ""
        try:
            detalhe = str(r.json().get("detail", ""))
        except Exception:
            pass
        if credencial.de_conexao():
            return {
                "erro": (
                    detalhe
                    or "o backend recusou o seu token de conexao; "
                    "gere outro na tela, em 'Conectar sua IA'"
                )
            }
        return {"erro": "backend recusou o token (FALANGE API_TOKEN confere?)"}
    if r.status_code == 204:
        return {"ok": True}
    if r.status_code == 422:
        return {"erro": _erro_422(r.json())}
    if r.status_code >= 400:
        try:
            return {"erro": str(r.json().get("detail", r.text))}
        except Exception:
            return {"erro": f"HTTP {r.status_code}: {r.text[:200]}"}
    return r.json()


# Campos femininos, para a mensagem de erro concordar.
_CAMPOS_FEMININOS = {"estimativa", "prioridade"}


def _canonizar(valor: str | None, validos: tuple[str, ...]) -> str | None:
    """Casa o valor com a opcao oficial ignorando acento e caixa.

    "Seguranca", "SEGURANCA" e "seguranca" chegam como o mesmo bloco. Valor
    que nao casa volta como veio, para a mensagem de erro citar o original.
    """
    if valor is None:
        return None
    alvo = normalizar(valor.strip())
    for oficial in validos:
        if normalizar(oficial) == alvo:
            return oficial
    return valor


def _checar(valor, validos, campo: str) -> str | None:
    if valor is not None and valor not in validos:
        genero = "invalida" if campo in _CAMPOS_FEMININOS else "invalido"
        return f"{campo} '{valor}' {genero}; use {'/'.join(validos)}"
    return None


# --------------------------------------------------------------------------
# tools que so repassam para o backend
# --------------------------------------------------------------------------

def criar_task(
    titulo: str,
    estimativa: str,
    bloco: str,
    descricao: str = "",
    prioridade: str = "media",
    responsavel: str | None = None,
    criterios: list[str] | None = None,
    marco_id: int | None = None,
) -> dict:
    """Cria uma task. estimativa: PP/P/M/G. bloco: frontend/backend/infra/seguranca.

    prioridade: alta/media/baixa (padrao media).

    marco_id: a entrega em que a task entra, quando o dev disser ("essa e
    da entrega de janeiro"). Os ids estao em `marcos` do `ver_evolucao`
    (so os abertos). Marco fechado o backend aceita, mas a tela nem
    oferece: confirme com o dev antes de usar um. Voce transcreve, nao
    escolhe a entrega; criar marco e da tela. 0 ou omitido: sem marco.

    criterios: de 1 a 5 criterios de aceite, 10 a 200 chars cada -- como se
    SABE que a task acabou. Cada um tem de ser observavel ("o login com
    token vencido retorna 401"), nao intencao ("funcionar bem"). Passe pelo
    `validar_task` antes: ele reprova criterio que so promete qualidade.
    """
    if marco_id is not None and marco_id < 0:
        return {"erro": "marco_id: use o id do marco, ou 0 para sem marco"}
    estimativa = _canonizar(estimativa, ESTIMATIVAS)
    bloco = _canonizar(bloco, BLOCOS)
    prioridade = _canonizar(prioridade, PRIORIDADES)
    for erro in (
        _checar(estimativa, ESTIMATIVAS, "estimativa"),
        _checar(bloco, BLOCOS, "bloco"),
        _checar(prioridade, PRIORIDADES, "prioridade"),
    ):
        if erro:
            return {"erro": erro}

    return _pedir(
        "POST",
        "/tasks",
        json={
            "titulo": titulo,
            "descricao": descricao,
            "estimativa": estimativa,
            "bloco": bloco,
            "prioridade": prioridade,
            "responsavel": responsavel,
            "criterios": criterios or [],
            # 0 e "sem marco", como no `editar_task` (id comeca em 1).
            "marco_id": marco_id or None,
            # `origem` nao vai no corpo: o backend deriva do header
            # X-Falange-Fonte, para a autoria nao ser forjavel.
        },
    )


def listar_tasks(
    bloco: str | None = None,
    status: str | None = None,
    responsavel: str | None = None,
    prioridade: str | None = None,
    bloqueada: bool | None = None,
) -> list | dict:
    """Lista tasks, das mais prioritarias para as menos.

    Filtros opcionais por bloco, status, responsavel e prioridade.

    `bloqueada=True` traz so o que espera por dependencia nao concluida;
    `False`, so o que da para pegar. Omitido, traz os dois.
    """
    bloco = _canonizar(bloco, BLOCOS)
    status = _canonizar(status, STATUS)
    prioridade = _canonizar(prioridade, PRIORIDADES)
    for erro in (
        _checar(bloco, BLOCOS, "bloco"),
        _checar(status, STATUS, "status"),
        _checar(prioridade, PRIORIDADES, "prioridade"),
    ):
        if erro:
            return {"erro": erro}

    params = {
        k: v
        for k, v in {
            "bloco": bloco,
            "status": status,
            "responsavel": responsavel,
            "prioridade": prioridade,
        }.items()
        if v
    }
    # Fora do dict por compreensao: `bloqueada=False` e um filtro valido, e
    # o `if v` o descartaria junto com o None.
    if bloqueada is not None:
        params["bloqueada"] = bloqueada
    return _pedir("GET", "/tasks", params=params or None)


def adicionar_dependencia(task_id: int, depende_de: int) -> dict:
    """Faz a task esperar por outra. Uma task pode esperar por VARIAS.

    Devolve a task com `depende_de` (de quem ela espera), `travando`
    (quem espera por ela) e `bloqueada` (tem dependencia nao
    concluida).

    Recusa com erro: depender de si mesma, de task de outro projeto,
    ou fechar um ciclo -- inclusive um ciclo longo, de varios passos.
    """
    return _pedir(
        "POST",
        f"/tasks/{task_id}/dependencias",
        json={"depende_de": depende_de},
    )


def remover_dependencia(task_id: int, depende_de: int) -> dict:
    """Solta a task de uma dependencia. As outras continuam valendo."""
    return _pedir(
        "DELETE", f"/tasks/{task_id}/dependencias/{depende_de}"
    )


def mudar_status(task_id: int, status: str) -> dict:
    """Move a task entre aberta / em_andamento / concluida.

    Nao mexe em dependencia nenhuma: `bloqueada` e derivada de ter
    dependencia nao concluida, entao concluir uma task ja libera
    quem esperava por ela, e reabrir volta a travar.
    """
    status = _canonizar(status, STATUS)
    erro = _checar(status, STATUS, "status")
    if erro:
        return {"erro": erro}
    return _pedir("PATCH", f"/tasks/{task_id}/status", json={"status": status})


def editar_task(
    task_id: int,
    titulo: str | None = None,
    descricao: str | None = None,
    estimativa: str | None = None,
    bloco: str | None = None,
    prioridade: str | None = None,
    responsavel: str | None = None,
    marco_id: int | None = None,
) -> dict:
    """Corrige campos de uma task existente. So os campos enviados mudam.

    Para remover o responsavel, passe responsavel="" (string vazia).

    marco_id: poe a task num marco (ids em `marcos` do `ver_evolucao`, so
    os abertos; marco fechado o backend aceita, mas confirme com o dev);
    marco_id=0 tira a task do marco.
    """
    if marco_id is not None and marco_id < 0:
        return {"erro": "marco_id: use o id do marco, ou 0 para tirar do marco"}
    estimativa = _canonizar(estimativa, ESTIMATIVAS)
    bloco = _canonizar(bloco, BLOCOS)
    prioridade = _canonizar(prioridade, PRIORIDADES)
    for erro in (
        _checar(estimativa, ESTIMATIVAS, "estimativa"),
        _checar(bloco, BLOCOS, "bloco"),
        _checar(prioridade, PRIORIDADES, "prioridade"),
    ):
        if erro:
            return {"erro": erro}

    campos = {
        k: v
        for k, v in {
            "titulo": titulo,
            "descricao": descricao,
            "estimativa": estimativa,
            "bloco": bloco,
            "prioridade": prioridade,
        }.items()
        if v is not None
    }
    # Convencao: "" remove o responsavel. Filtrar por None nao daria como
    # desatribuir, porque None significa "campo nao enviado".
    if responsavel is not None:
        campos["responsavel"] = responsavel or None
    # Mesma ideia com o marco: None e "nao mexe", 0 e "tira" (id comeca em 1).
    if marco_id is not None:
        campos["marco_id"] = marco_id or None
    if not campos:
        return {"erro": "informe ao menos um campo para alterar"}
    return _pedir("PATCH", f"/tasks/{task_id}", json=campos)


def adicionar_criterio(task_id: int, texto: str) -> dict:
    """Acrescenta um criterio de aceite no fim da lista (10 a 200 chars, ate 5).

    O criterio tem de ser OBSERVAVEL, como na criacao da task. Antes de a
    task comecar, mexer em criterio e livre. Depois da primeira ida para
    em_andamento os criterios TRAVAM: a IA leva 403, e quem muda e um
    humano (dev, lead ou admin) -- o criterio e o que voce vai ter de
    provar, e mudar a regra com a task andando nao e decisao sua. Diga ao
    dev o que mudaria e por que, e deixe com ele.
    """
    return _pedir("POST", f"/tasks/{task_id}/criterios", json={"texto": texto})


def editar_criterio(task_id: int, criterio_id: int, texto: str) -> dict:
    """Troca o texto de um criterio (ids em `criterios` da task).

    Se o criterio ja tinha prova, a prova SE SOLTA: ela era do texto
    antigo, e o criterio volta a "nao verificado". Travado depois do
    inicio da task, como em `adicionar_criterio`.
    """
    return _pedir(
        "PATCH",
        f"/tasks/{task_id}/criterios/{criterio_id}",
        json={"texto": texto},
    )


def remover_criterio(task_id: int, criterio_id: int) -> dict:
    """Remove um criterio. Destrutiva: o ultimo criterio nao sai (edite).

    Travado depois do inicio da task, como em `adicionar_criterio`.
    """
    return _pedir("DELETE", f"/tasks/{task_id}/criterios/{criterio_id}")


def apagar_task(task_id: int) -> dict:
    """Remove a task. Quem dependia dela fica sem bloqueio, nao quebra."""
    return _pedir("DELETE", f"/tasks/{task_id}")


def contar_tasks_por_bloco() -> dict:
    """Quantas tasks existem em cada bloco."""
    return _pedir("GET", "/tasks/contagem-por-bloco")


def verificar_sobrecarga(
    bloco: str | None = None,
    responsavel: str | None = None,
    limite: int | None = None,
) -> dict:
    """Quantas tasks abertas um bloco ou uma pessoa carrega, e se passou do limite.

    Informe bloco OU responsavel. `limite` e opcional: sem ele vale o padrao
    do servidor (LIMITE_SOBRECARGA).
    """
    bloco = _canonizar(bloco, BLOCOS)
    erro = _checar(bloco, BLOCOS, "bloco")
    if erro:
        return {"erro": erro}
    if bloco is None and responsavel is None:
        return {"erro": "informe bloco ou responsavel"}

    params = {
        k: v
        for k, v in {"bloco": bloco, "responsavel": responsavel, "limite": limite}.items()
        if v is not None
    }
    return _pedir("GET", "/carga", params=params)


def sugerir_proximas(
    responsavel: str | None = None,
    bloco: str | None = None,
    limite: int = 5,
) -> dict:
    """Ranking explicado do que da para pegar agora, com alertas da fila.

    E SUGESTAO, nao decisao: apresente os caminhos ao dev com os `motivos` e
    deixe ele escolher. Nao mude status nem prioridade por conta disso.

    Cada sugestao traz `score`, `motivos` (frases prontas) e `destrava`. Os
    `alertas` apontam inversao de prioridade, inflacao de "alta" e trabalho
    parado. Tasks bloqueadas ficam de fora: nao sao escolha do dev.
    """
    erro = _checar(_canonizar(bloco, BLOCOS), BLOCOS, "bloco")
    if erro:
        return {"erro": erro}

    params = {
        k: v
        for k, v in {
            "responsavel": responsavel,
            "bloco": _canonizar(bloco, BLOCOS),
            "limite": limite,
        }.items()
        if v is not None
    }
    return _pedir("GET", "/priorizacao", params=params)


def registrar_decisao(
    tipo: str,
    aceita: bool,
    sugerido: dict | None = None,
    escolhido: dict | None = None,
    motivo: str | None = None,
    responsavel: str | None = None,
    task_id: int | None = None,
) -> dict:
    """Guarda uma escolha feita com opcoes, para o Falange aprender com ela.

    Chame depois de TODA escolha que veio de pergunta, tanto a aceita quanto
    a recusada, com o `motivo` quando o dev disser.

    tipo: proxima_task, prioridade, estimativa, quebrar_task ou pre_task.
    Ponha em `escolhido["rotulo"]` uma etiqueta curta e estavel do caminho
    (ex.: "destravar", "prioritaria", "quebrar"): e por ela que o perfil
    agrupa as decisoes e descobre padrao.
    """
    erro = _checar(tipo, TIPOS_DECISAO, "tipo")
    if erro:
        return {"erro": erro}
    return _pedir(
        "POST",
        "/decisoes",
        json={
            "tipo": tipo,
            "sugerido": sugerido or {},
            "escolhido": escolhido or {},
            "aceita": aceita,
            "motivo": motivo,
            "responsavel": responsavel,
            "task_id": task_id,
        },
    )


def ver_perfil() -> dict:
    """O que o Falange aprendeu com o time ate agora.

    Traz a calibracao, a taxa de aceitacao por tipo de decisao, as correcoes
    humanas mais comuns, as `preferencias_ativas` (que voce deve respeitar) e
    os `padroes_candidatos` (habitos detectados que ninguem confirmou ainda).

    Consulte ANTES de planejar. Nao transforme candidato em regra sozinho.
    """
    return _pedir("GET", "/perfil")


def registrar_preferencia(descricao: str, origem: str = "explicita") -> dict:
    """Guarda uma regra que o time quer que a IA siga.

    Vinda de VOCE, qualquer preferencia nasce INATIVA: a API nao deixa a IA
    ligar regra que ela mesma vai obedecer. Registre e peca ao dev para
    confirmar no painel "O que o Falange aprendeu" -- `confirmar_preferencia`
    tambem e recusada por aqui.

    `origem`: `explicita` (alguem pediu) ou `inferida` (padrao que voce
    detectou nos dados).
    """
    erro = _checar(origem, ORIGENS_PREFERENCIA, "origem")
    if erro:
        return {"erro": erro}
    return _pedir(
        "POST", "/preferencias", json={"descricao": descricao, "origem": origem}
    )


def listar_preferencias(ativa: bool | None = None) -> list | dict:
    """Lista as preferencias. `ativa=True` traz so as que valem agora."""
    params = {"ativa": ativa} if ativa is not None else None
    return _pedir("GET", "/preferencias", params=params)


def confirmar_preferencia(preferencia_id: int) -> dict:
    """Ativa uma preferencia. A API recusa isto vindo de voce.

    Existe para a mensagem de recusa ser clara em vez de a tool desaparecer:
    ligar regra e do humano, no painel. Com um "sim" explicito do dev, peca
    que ele confirme na tela.
    """
    return _pedir("PATCH", f"/preferencias/{preferencia_id}", json={"ativa": True})


def desativar_preferencia(preferencia_id: int) -> dict:
    """Desliga uma preferencia. Pode ser feito a qualquer momento."""
    return _pedir("PATCH", f"/preferencias/{preferencia_id}", json={"ativa": False})


def ver_autonomia() -> dict:
    """Quanto voce pode fazer sozinho, por tipo de acao.

    `nivel`: perguntar (pergunte a cada caso), confirmar_em_lote (faca tudo e
    mostre um resumo para aprovar ou desfazer) ou automatico (faca e reporte
    no fim). Consulte ANTES de cada acao dos quatro tipos.

    `pode` diz se o historico ja permite subir um degrau. Mesmo com true, a
    promocao so acontece com um sim explicito do dev: ofereca no fim da
    tarefa, uma vez, citando o `motivo`.

    Apagar task ou nota nao esta aqui: acao destrutiva nunca fica automatica.
    """
    return _pedir("GET", "/autonomia")


def definir_autonomia(tipo_acao: str, nivel: str) -> dict:
    """Muda o nivel de autonomia de uma acao.

    SUBIR so com pedido ou confirmacao explicita do dev. DESCER voce pode
    sugerir a qualquer momento, e o backend desce sozinho quando o humano
    discorda de algo feito no automatico.
    """
    for erro in (
        _checar(tipo_acao, TIPOS_ACAO, "tipo_acao"),
        _checar(nivel, NIVEIS_AUTONOMIA, "nivel"),
    ):
        if erro:
            return {"erro": erro}
    return _pedir("PATCH", f"/autonomia/{tipo_acao}", json={"nivel": nivel})


def ver_calibracao() -> dict:
    """O que as estimativas do time valeram na pratica, por classe e por bloco.

    Use ANTES de estimar: se PP costuma levar mais que o previsto neste
    projeto, estime com isso em conta em vez de repetir o chute de sempre.
    `veredito` e coerente, superestimada, subestimada ou sem_dados (amostra
    menor que `amostra_minima`). A duracao e tempo corrido, nao esforco.
    """
    return _pedir("GET", "/calibracao")


def ver_projeto() -> dict:
    """Em qual projeto do Falange voce esta escrevendo.

    Consulte ANTES de criar ou apagar qualquer coisa quando houver
    duvida: task, nota e preferencia ficam no projeto deste
    servidor, e nao ha como mover depois.

    `padrao: true` significa que este servidor nao foi configurado
    com um projeto proprio e esta caindo no projeto comum.

    Voce nao cria projeto: isso e do admin, na tela.
    """
    return _pedir("GET", "/projeto")


def ver_configuracao() -> dict:
    """Le o comportamento da plataforma.

    `perguntas_ativas` diz se a IA deve abrir opcoes antes de decidir. Com
    false, decida sozinho e reporte o que escolheu e por que.
    """
    return _pedir("GET", "/configuracao")


def definir_configuracao(perguntas_ativas: bool) -> dict:
    """Liga ou desliga as perguntas de multipla escolha da IA.

    So chame com pedido explicito do dev: e ele quem decide quanto quer ser
    consultado.
    """
    return _pedir(
        "PATCH", "/configuracao", json={"perguntas_ativas": perguntas_ativas}
    )


# --------------------------------------------------------------------------
# notas do time
# --------------------------------------------------------------------------


def registrar_nota(
    texto: str, autor: str | None = None, task_id: int | None = None
) -> dict:
    """Registra uma nota do time: problema, decisao ou duvida que precisa de
    mais gente, sem virar task.

    texto entre 5 e 2000 chars. `task_id` liga a nota a uma task existente.
    """
    return _pedir(
        "POST", "/notas", json={"texto": texto, "autor": autor, "task_id": task_id}
    )


def listar_notas(
    resolvida: bool | None = None, task_id: int | None = None
) -> list | dict:
    """Lista as notas, mais recentes primeiro.

    resolvida=False mostra so as abertas; task_id filtra as de uma task.
    """
    params = {
        k: v
        for k, v in {"resolvida": resolvida, "task_id": task_id}.items()
        if v is not None
    }
    return _pedir("GET", "/notas", params=params or None)


def resolver_nota(nota_id: int) -> dict:
    """Marca a nota como resolvida. Nao apaga: o registro fica no historico."""
    return _pedir("PATCH", f"/notas/{nota_id}/resolver")


def editar_nota(
    nota_id: int,
    texto: str | None = None,
    autor: str | None = None,
    task_id: int | None = None,
    resolvida: bool | None = None,
) -> dict:
    """Corrige uma nota. So os campos enviados mudam.

    `resolvida=False` reabre uma nota fechada por engano; `task_id` liga a
    nota a uma task depois do registro.
    """
    campos = {
        k: v
        for k, v in {
            "texto": texto,
            "autor": autor,
            "task_id": task_id,
            "resolvida": resolvida,
        }.items()
        if v is not None
    }
    if not campos:
        return {"erro": "informe ao menos um campo para alterar"}
    return _pedir("PATCH", f"/notas/{nota_id}", json=campos)


def apagar_nota(nota_id: int) -> dict:
    """Remove a nota de vez. Para so encerrar o assunto, use resolver_nota."""
    return _pedir("DELETE", f"/notas/{nota_id}")


# --------------------------------------------------------------------------
# leitura de arquivo (com raiz permitida)
# --------------------------------------------------------------------------

def _resolver_caminho(caminho: str) -> Path:
    """Resolve dentro de FALANGE_DOCS_ROOT. Recusa qualquer coisa fora.

    Importa porque o servidor SSE pode ser exposto ao time: sem isso a tool
    viraria leitura arbitraria de arquivo na maquina do servidor.
    """
    root = settings.docs_root
    bruto = Path(caminho)
    alvo = (bruto if bruto.is_absolute() else root / bruto).resolve()

    if not alvo.is_relative_to(root):
        raise ValueError(f"caminho fora da raiz permitida ({root}): {caminho}")
    if not alvo.exists():
        raise ValueError(f"arquivo ou pasta nao encontrado: {caminho}")
    if alvo.is_file() and alvo.stat().st_size > MAX_BYTES_ARQUIVO:
        raise ValueError(
            f"arquivo com {alvo.stat().st_size} bytes (maximo {MAX_BYTES_ARQUIVO})"
        )
    # Pasta passa direto: a filtragem por extensao acontece arquivo a arquivo.
    if alvo.is_file() and alvo.suffix.lower() not in EXTENSOES_OK:
        raise ValueError(f"extensao nao suportada: {alvo.suffix}")
    return alvo


def _extrair_estrutura(texto: str) -> dict:
    return {
        "titulos": re.findall(r"^#{1,4}\s+(.+)$", texto, re.M)[:40],
        "marcadores": re.findall(r"(?:TODO|FIXME|XXX|HACK)[:\s]+(.{0,120})", texto)[:20],
        "itens": re.findall(r"^\s*[-*]\s+(.{0,120})$", texto, re.M)[:40],
    }


def _ler_pasta(raiz: Path) -> tuple[str, list[str], list[dict]]:
    """Concatena os arquivos da pasta ate MAX_CHARS_PASTA.

    Devolve (conteudo, lidos, ignorados). Cada ignorado diz o motivo, para a
    IA saber o que ficou de fora em vez de achar que leu tudo.
    """
    candidatos: list[Path] = []
    ignorados: list[dict] = []

    for pasta, subpastas, arquivos in os.walk(raiz):
        atual = Path(pasta)
        podadas = sorted(d for d in subpastas if d in PASTAS_IGNORADAS)
        for nome in podadas:
            ignorados.append(
                {
                    "caminho": f"{(atual / nome).relative_to(raiz).as_posix()}/",
                    "motivo": "pasta ignorada",
                }
            )
        # Poda in-place: os.walk nao desce no que sai desta lista.
        subpastas[:] = sorted(d for d in subpastas if d not in PASTAS_IGNORADAS)

        for nome in sorted(arquivos):
            arquivo = atual / nome
            if arquivo.suffix.lower() not in EXTENSOES_OK:
                ignorados.append(
                    {
                        "caminho": arquivo.relative_to(raiz).as_posix(),
                        "motivo": "extensao",
                    }
                )
            elif arquivo.stat().st_size > MAX_BYTES_ARQUIVO:
                ignorados.append(
                    {
                        "caminho": arquivo.relative_to(raiz).as_posix(),
                        "motivo": "tamanho",
                    }
                )
            else:
                candidatos.append(arquivo)

    # Doc antes de codigo; dentro de cada grupo, ordem alfabetica do caminho.
    candidatos.sort(
        key=lambda a: (
            0 if a.suffix.lower() in EXTENSOES_DOC else 1,
            a.relative_to(raiz).as_posix(),
        )
    )

    partes: list[str] = []
    lidos: list[str] = []
    usado = 0
    estourou = False

    for arquivo in candidatos:
        relativo = arquivo.relative_to(raiz).as_posix()
        if estourou:
            ignorados.append({"caminho": relativo, "motivo": "limite"})
            continue

        corpo = arquivo.read_text(encoding="utf-8", errors="replace")
        bloco = f"=== {relativo} ===\n{corpo}\n"
        if usado + len(bloco) > MAX_CHARS_PASTA:
            # Se nem o primeiro arquivo cabe, entra cortado: melhor material
            # parcial do que devolver nada.
            if not partes:
                partes.append(bloco[:MAX_CHARS_PASTA])
                lidos.append(relativo)
                usado = MAX_CHARS_PASTA
            else:
                ignorados.append({"caminho": relativo, "motivo": "limite"})
            estourou = True
            continue

        partes.append(bloco)
        lidos.append(relativo)
        usado += len(bloco)

    return "".join(partes), lidos, ignorados


def gerar_tasks_a_partir_de_arquivo(caminho: str) -> dict:
    """Le um arquivo OU uma pasta e devolve o material para a IA redigir as
    pre-tasks.

    Pasta e percorrida de forma recursiva, so com as extensoes suportadas,
    pulando dependencia e build; documentacao vem antes de codigo e o
    resultado traz `arquivos_lidos` e `arquivos_ignorados`.

    NAO cria nada no banco e NAO inventa texto: devolve conteudo, estrutura
    extraida, o contrato do template e as tasks que ja existem (para a IA
    nao propor duplicata). Quem redige e a IA que chamou esta tool.
    """
    try:
        alvo = _resolver_caminho(caminho)
    except ValueError as e:
        return {"erro": str(e)}

    if alvo.is_dir():
        texto, lidos, ignorados = _ler_pasta(alvo)
        extra = {"arquivos_lidos": lidos, "arquivos_ignorados": ignorados}
        truncado = any(i["motivo"] == "limite" for i in ignorados)
        tamanho = len(texto)
    else:
        texto = alvo.read_text(encoding="utf-8", errors="replace")
        extra = {}
        truncado = len(texto) > MAX_CHARS
        # tamanho_chars segue sendo o do arquivo inteiro, nao o do trecho.
        tamanho = len(texto)
        texto = texto[:MAX_CHARS]

    # Backend fora do ar nao impede a leitura do arquivo: a IA ainda consegue
    # redigir, so perde a checagem de duplicata.
    atuais = listar_tasks()
    if isinstance(atuais, dict):
        existentes, erro_backend = [], atuais.get("erro")
    else:
        existentes = [
            {"id": t["id"], "titulo": t["titulo"], "bloco": t["bloco"]} for t in atuais
        ]
        erro_backend = None

    return {
        "arquivo": str(alvo),
        "tamanho_chars": tamanho,
        "truncado": truncado,
        "conteudo": texto,
        "estrutura": _extrair_estrutura(texto),
        **extra,
        "template": TEMPLATE_CONTRATO,
        "blocos_validos": list(BLOCOS),
        "estimativas_validas": list(ESTIMATIVAS),
        "tasks_existentes": existentes,
        "aviso_backend": erro_backend,
        "instrucao": (
            "Redija as pre-tasks seguindo exatamente o template acima. "
            "NAO chame criar_task ainda: devolva a lista para revisao humana. "
            "Passe cada uma por validar_task antes de sugerir ao usuario."
        ),
    }


def _classe_da_mediana(calibracao: dict, mediana: float) -> str | None:
    """Em que classe essa duracao real cairia, segundo as faixas do backend."""
    for classe, dados in (calibracao.get("por_estimativa") or {}).items():
        faixa = dados.get("faixa") or {}
        minimo, maximo = faixa.get("minimo_dias"), faixa.get("maximo_dias")
        abaixo_do_teto = maximo is None or mediana <= maximo
        acima_do_piso = minimo is None or mediana >= minimo
        if acima_do_piso and abaixo_do_teto:
            return classe
    return None


def _aviso_calibracao(estimativa: str, bloco: str) -> str | None:
    """Frase curta quando os dados do projeto discordam da estimativa.

    E aviso, nao reprovacao: nao entra em `motivos` e nao muda o veredito.
    O bloco tem precedencia sobre o geral, porque infra e frontend costumam
    ter ritmos diferentes.
    """
    calibracao = ver_calibracao()
    # Backend fora do ar ou resposta inesperada: segue sem aviso, em silencio.
    if not isinstance(calibracao, dict) or calibracao.get("erro"):
        return None

    do_bloco = (calibracao.get("por_bloco") or {}).get(bloco, {}).get(estimativa)
    geral = (calibracao.get("por_estimativa") or {}).get(estimativa)

    for dados, escopo in ((do_bloco, f"em {bloco}"), (geral, "neste projeto")):
        if not dados or dados.get("veredito") not in ("superestimada", "subestimada"):
            continue
        mediana = dados["mediana_dias"]
        sugerida = _classe_da_mediana(calibracao, mediana)
        lado = "mais rapido" if dados["veredito"] == "superestimada" else "mais devagar"
        frase = (
            f"{escopo}, {estimativa} costuma sair {lado} que a faixa "
            f"(mediana {mediana} dias, n={dados['n']})"
        )
        if sugerida and sugerida != estimativa:
            frase += f"; os dados sugerem {sugerida}"
        return frase
    return None


def validar_task(
    titulo: str,
    descricao: str,
    estimativa: str,
    bloco: str,
    prioridade: str = "media",
    checar_duplicata: bool = True,
    criterios: list[str] | None = None,
) -> dict:
    """Veredito sobre uma pre-task: aprovada ou precisa_de_ajuste + motivos.

    `criterios` e a lista de aceite (1 a 5). Omitida, o veredito procura a
    linha "Criterio de aceite:" na descricao, no formato antigo -- mas o
    campo `criterios` da resposta devolve o que foi entendido, ja em lista.
    """
    existentes = []
    if checar_duplicata:
        atuais = listar_tasks()
        if not isinstance(atuais, dict):
            existentes = atuais

    veredito = validar_pre_task(
        {
            "titulo": titulo,
            "descricao": descricao,
            "estimativa": estimativa,
            "bloco": bloco,
            "prioridade": prioridade,
            "criterios": criterios or [],
        },
        existentes,
    )
    # Campo separado de proposito: a calibracao informa, nao reprova.
    veredito["aviso_calibracao"] = _aviso_calibracao(
        _canonizar(estimativa, ESTIMATIVAS), _canonizar(bloco, BLOCOS)
    )
    return veredito


# ---------------------------------------------------------------------------
# evidencia
# ---------------------------------------------------------------------------


def coletar_evidencias(task_id: int) -> dict:
    """Os commits do repositorio local que citam #<task_id>. SO LEITURA.

    Procura `#<id>` no titulo e no corpo dos commits e devolve sha, titulo,
    data, autor e arquivos tocados -- material para conferir o trabalho com
    `git show` antes de registrar qualquer prova.

    NAO registra nada e NAO escreve no repositorio. Para transformar um
    destes commits em prova, chame `registrar_evidencia` com o sha.

    So funciona no servidor local (stdio): no SSE o processo roda longe do
    seu repositorio, e ler o git de la nao diria nada sobre o seu trabalho.
    """
    if not transporte.e_local():
        return {
            "erro": (
                "coletar_evidencias so funciona no servidor local (stdio): "
                "este processo e o SSE e nao alcanca o seu repositorio. "
                "Rode a coleta na sua maquina, ou registre a evidencia "
                "direto com registrar_evidencia e o sha"
            )
        }

    raiz = settings.repo_root
    commits, erro = git.commits_da_task(task_id, raiz)
    if erro:
        return {"erro": f"{erro} (FALANGE_REPO_ROOT={raiz})"}

    return {
        "task_id": task_id,
        "repositorio": str(raiz),
        "padrao": f"#{task_id}",
        "commits": commits,
        # Dito explicitamente para nao se confundir "nao achei commit" com
        # "o trabalho nao foi feito": pode so nao ter a convencao no titulo.
        "observacao": (
            "nenhum commit cita #%d; talvez o titulo nao siga a convencao "
            "'#<id>'" % task_id
            if not commits
            else "confira com git show antes de registrar"
        ),
    }


def ver_diff_do_commit(sha: str, arquivo: str | None = None) -> dict:
    """O diff de um commit, para CONFERIR o que ele realmente mudou. SO LEITURA.

    Serve ao passo que o titulo do commit nao resolve: dizer se um criterio
    de aceite foi cumprido exige ler o que mudou, nao acreditar na mensagem.

    `arquivo` limita a um caminho so, quando o commit e grande.
    So funciona no servidor local (stdio).
    """
    if not transporte.e_local():
        return {
            "erro": (
                "ver_diff_do_commit so funciona no servidor local (stdio): "
                "este processo nao alcanca o seu repositorio"
            )
        }

    diff, erro = git.diff_do_commit(sha, settings.repo_root, arquivo)
    if erro:
        return {"erro": erro}
    return {"sha": sha, "arquivo": arquivo, "diff": diff}


def registrar_evidencia(
    task_id: int,
    tipo: str,
    referencia: str = "",
    resumo: str = "",
    criterio_ids: list[int] | None = None,
) -> dict:
    """Anexa uma prova a task e liga os criterios que ela cumpre.

    tipo: commit | teste | link | manual.

    - `commit`: referencia = sha (7 a 40 chars hex). O backend confere o
      formato; se o commit existe e o que ele faz, quem confere e quem le.
    - `teste`: referencia = o teste que cobre o criterio
      (ex.: tests/test_grafo.py::test_recusa_ciclo_longo).
    - `link`: referencia = a URL.
    - `manual`: sem referencia para dar, entao o `resumo` e obrigatorio --
      e a unica coisa que alguem vai poder ler depois.

    `criterio_ids` sao os ids que ESTA prova cumpre (veja `criterios` na
    task). Uma prova pode cumprir varios. Lista vazia anexa a prova sem
    fechar criterio nenhum, o que serve para contexto.

    Isto e o que destrava concluir: a IA so conclui task com prova ligada a
    TODOS os criterios. Nao registre prova que voce nao conferiu -- a
    evidencia existe para alguem auditar depois, nao para liberar o status.
    """
    tipo = _canonizar(tipo, TIPOS_EVIDENCIA)
    erro = _checar(tipo, TIPOS_EVIDENCIA, "tipo")
    if erro:
        return {"erro": erro}

    return _pedir(
        "POST",
        f"/tasks/{task_id}/evidencias",
        json={
            "tipo": tipo,
            "referencia": referencia,
            "resumo": resumo,
            "criterio_ids": criterio_ids or [],
        },
    )


def listar_evidencias(task_id: int) -> list | dict:
    """As provas ja anexadas a uma task."""
    return _pedir("GET", f"/tasks/{task_id}/evidencias")


def apagar_evidencia(task_id: int, evidencia_id: int) -> dict:
    """Apaga uma prova. Os criterios dela voltam a "nao verificado".

    Destrutiva: apaga o rastro de uma verificacao. Use quando a prova
    registrada estiver ERRADA (sha do commit trocado, teste que nao cobre o
    criterio), nao para destravar a conclusao de outra forma.
    """
    saida = _pedir("DELETE", f"/tasks/{task_id}/evidencias/{evidencia_id}")
    if isinstance(saida, dict) and saida.get("erro"):
        return saida
    return {"apagada": evidencia_id, "task_id": task_id}


# ---------------------------------------------------------------------------
# evolucao
# ---------------------------------------------------------------------------


def ver_evolucao(semanas: int = 8) -> dict:
    """Como o time esta andando: throughput, tempo de ciclo e marcos.

    Sai dos EVENTOS, nao do estado atual: "quantas tasks sairam por
    semana" e "quanto tempo leva do comeco ao fim" sao perguntas sobre a
    passagem do tempo, e a task guarda so o agora.

    Se vier `aviso`, ha pouco historico -- o registro comeca quando a
    tabela de eventos passou a existir, e o que aconteceu antes nao
    aparece. Diga isso em vez de concluir que o time parou.
    """
    return _pedir("GET", "/evolucao", params={"semanas": semanas})


def resumo_periodo(dias: int = 7) -> dict:
    """O que mudou, o que travou e o que esta em risco nos ultimos N dias.

    Junta tres coisas que a IA precisaria pedir separadas: os eventos do
    periodo, os alertas da priorizacao e a previsao dos marcos.

    Use para "como foi a semana", "o que andou", "o que esta em risco".
    NAO inventa causa: diga o que os numeros mostram e, quando nao houver
    historico, diga que nao ha -- e diferente de dizer que nada aconteceu.
    """
    if dias < 1 or dias > 90:
        return {"erro": "dias: use de 1 a 90"}

    semanas = max(1, min(26, (dias + 6) // 7))
    evolucao = _pedir("GET", "/evolucao", params={"semanas": semanas})
    if isinstance(evolucao, dict) and evolucao.get("erro"):
        return evolucao

    priorizacao = _pedir("GET", "/priorizacao", params={"limite": 5})
    if isinstance(priorizacao, dict) and priorizacao.get("erro"):
        return priorizacao

    marcos = evolucao.get("marcos") or []
    return {
        "dias": dias,
        "throughput": evolucao.get("throughput"),
        "tempo_de_ciclo": evolucao.get("tempo_de_ciclo"),
        "o_que_aconteceu": evolucao.get("por_tipo"),
        "eventos_no_periodo": evolucao.get("eventos_no_periodo"),
        # Os alertas ja vem explicados pela priorizacao: inversao,
        # inflacao, trabalho parado e marco em risco.
        "alertas": priorizacao.get("alertas"),
        "em_risco": [
            m for m in marcos if m.get("veredito") in ("em_risco", "atrasado")
        ],
        "marcos": marcos,
        "aviso": evolucao.get("aviso"),
    }


def _regiao_do_boletim(r: dict) -> dict:
    """Uma regiao do /campanha, sem as coordenadas.

    Regiao sem task vem sem porcentagem: o backend devolve 0.0 para ela
    (divisao por zero vira zero), e "o frontend esta 0% conquistado" seria
    narrar uma frente que nem existe nesta campanha.
    """
    if r["total"] == 0:
        return {"regiao": r["bloco"], "tasks": r["tasks"], "vazia": True}
    return {
        "regiao": r["bloco"],
        "vazia": False,
        "tasks": r["tasks"],
        "pct_conquistado": r["pct_conquistado"],
        "pct_sem_prova": r["pct_sem_prova"],
        "hexagonos": r["total"],
        "hexagonos_por_estado": r["contagem"],
        # Em combate ha mais de `dias_parada` dias desde a ultima retomada;
        # `dias` sao os COMPLETOS: diga "ha mais de N dias".
        "frentes_paradas": r["frentes_paradas"],
        # O que ainda segura outras tasks (fortaleza ou ainda aberta).
        "mais_travam": r["mais_travam"],
    }


def situacao_da_campanha(marco_id: int | None = None) -> dict:
    """A campanha do war room, para narrar em tom de boletim de guerra.

    Sem `marco_id` (ou com 0, como no `criar_task`), o projeto inteiro;
    com ele, so as tasks daquele marco.
    O territorio e trabalho: cada regiao e um bloco (frontend, backend,
    infra, seguranca), e `pct_conquistado` e a parte do trabalho concluida
    COM prova em todo criterio. `pct_sem_prova` (concluida sem prova) fica
    fora do conquistado -- diga isso, nao some as duas.

    `hexagonos_por_estado` conta HEXAGONOS (trabalho), nao tasks: uma G
    conquistada sao ate 8. Para falar de quantidade de task, use `tasks`
    e a lista `tasks`.

    Narre SO com os numeros que vierem aqui: nao calcule media, tendencia
    nem previsao que nao esteja nos campos. Se vier `vazia` -- na campanha
    ou numa regiao --, diga que ali nao ha territorio e nao fale em
    porcentagem. Quem conquista e o time: nao ha placar por pessoa, e os
    dados nem trazem responsavel.

    Cada numero e copiado da resposta de GET /campanha; esta tool so
    escolhe os campos (sem as coordenadas dos hexagonos, que sao da tela).
    """
    if marco_id is not None and marco_id < 0:
        return {"erro": "marco_id: use o id do marco, ou 0 para o projeto inteiro"}
    # 0 e "sem marco" nas outras tools; aqui, o projeto inteiro. O backend
    # recusaria 0 com 422.
    params = {"marco_id": marco_id} if marco_id else None
    campanha = _pedir("GET", "/campanha", params=params)
    if isinstance(campanha, dict) and campanha.get("erro"):
        return campanha

    marco = campanha.get("marco")
    if marco is not None:
        previsao = marco.get("previsao") or {}
        marco = {
            "id": marco.get("id"),
            "nome": marco.get("nome"),
            "data_alvo": marco.get("data_alvo"),
            "fechado_em": marco.get("fechado_em"),
            "veredito": previsao.get("veredito"),
            "previsao": previsao,
        }

    total = campanha["total"]
    if total["total"] == 0:
        # Sem a previsao: "0 tasks, 0 dias restantes" e numero de campanha
        # que nao tem territorio, e convida a narrar o que nao existe.
        if marco is not None:
            marco = {k: v for k, v in marco.items() if k != "previsao"}
        return {
            "marco": marco,
            "vazia": True,
            "aviso": (
                "esta campanha ainda nao tem task: nao ha territorio para "
                "conquistar, e porcentagem aqui nao diria nada"
            ),
        }

    return {
        "marco": marco,
        "vazia": False,
        "total": {
            "pct_conquistado": total["pct_conquistado"],
            "pct_sem_prova": total["pct_sem_prova"],
            "hexagonos": total["total"],
            "hexagonos_por_estado": total["contagem"],
        },
        "regioes": [_regiao_do_boletim(r) for r in campanha["regioes"]],
        "dias_parada": campanha["dias_parada"],
        "tasks": [
            {
                "id": t["id"],
                "titulo": t["titulo"],
                "regiao": t["bloco"],
                "estado": t["estado"],
                "concluida_em": t["concluida_em"],
            }
            for t in campanha["tasks"]
        ],
    }
