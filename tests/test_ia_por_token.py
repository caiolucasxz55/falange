"""A IA nunca herda mais que o papel `ia` (V3, Fase 0.1).

Antes, `_do_token_mcp` montava o chamador com o papel inteiro do dono: o
Claude de um admin ativava preferencia, promovia a propria autonomia,
mudava configuracao e geria usuario -- as quatro acoes que a linha `ia` da
matriz existe para negar.

Os testes passam pelo caminho REAL de `obter_chamador`, com um token de
conexao de verdade no header; so o banco e trocado por dubles. Assim o que
se testa e a montagem do chamador, e nao uma copia dela.
"""

import asyncio
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from backend.dominio import papeis
from backend.models import Origem, Papel, Status, Usuario
from backend.rotas import tasks as rotas_tasks
from backend.schemas import MudancaStatus, TaskNova
from backend.seguranca import dependencias
from backend.seguranca import token_mcp as mod_token_mcp

# As quatro acoes que aumentam a confianca na IA ou mexem em quem e quem.
QUATRO = (
    "ativar_preferencia",
    "promover_autonomia",
    "definir_configuracao",
    "gerir_usuarios",
)

ID_DONO = 7


def rodar(coro):
    return asyncio.run(coro)


def pessoa(papel: str) -> Usuario:
    return Usuario(
        id=ID_DONO, nome="Ana Dona", email="ana@x.dev", papel=Papel(papel), ativo=True
    )


def pedido(authorization: str):
    """O minimo de `Request` que as dependencias leem."""
    return SimpleNamespace(
        headers={"authorization": authorization}, state=SimpleNamespace()
    )


@pytest.fixture
def banco_falso(monkeypatch):
    """Troca as consultas de identidade por dubles. Devolve o configurador."""
    estado = {"usuario": None, "linha": None}

    async def buscar_por_prefixo(_session, prefixo):
        linha = estado["linha"]
        return linha if linha is not None and linha.prefixo == prefixo else None

    async def marcar_uso(_session, _id):
        return None

    async def buscar_usuario(_session, usuario_id):
        usuario = estado["usuario"]
        return usuario if usuario is not None and usuario.id == usuario_id else None

    monkeypatch.setattr(dependencias.repo_tokens, "buscar_por_prefixo", buscar_por_prefixo)
    monkeypatch.setattr(dependencias.repo_tokens, "marcar_uso", marcar_uso)
    monkeypatch.setattr(dependencias.repo, "buscar", buscar_usuario)
    # Sem segredo de JWT, o porteiro nem tenta ler o token como JWT.
    monkeypatch.setattr(dependencias.settings, "jwt_segredo", "")

    def com_token(papel: str) -> str:
        token, prefixo, hash_segredo = mod_token_mcp.gerar()
        estado["usuario"] = pessoa(papel)
        estado["linha"] = SimpleNamespace(
            id=1,
            usuario_id=ID_DONO,
            projeto_id=1,
            prefixo=prefixo,
            hash_segredo=hash_segredo,
            revogado_em=None,
            expira_em=None,
        )
        return token

    return com_token


def chamador_do_token(banco_falso, papel: str, fonte=None):
    token = banco_falso(papel)
    return rodar(
        dependencias.obter_chamador(
            pedido(f"Bearer {token}"), session=None, x_falange_fonte=fonte
        )
    )


def chamador_da_tela(monkeypatch, papel: str):
    """O mesmo dono, logado na tela (JWT)."""
    usuario = pessoa(papel)

    async def buscar_sessao(_session, _id):
        return SimpleNamespace(usuario_id=ID_DONO)

    async def buscar_usuario(_session, _id):
        return usuario

    monkeypatch.setattr(dependencias.settings, "jwt_segredo", "s" * 40)
    monkeypatch.setattr(
        dependencias, "ler_access", lambda _t, _s: {"sessao_id": 1, "usuario_id": ID_DONO}
    )
    monkeypatch.setattr(dependencias.repo, "buscar_sessao", buscar_sessao)
    monkeypatch.setattr(dependencias.repo, "sessao_viva", lambda _s: True)
    monkeypatch.setattr(dependencias.repo, "buscar", buscar_usuario)
    return rodar(
        dependencias.obter_chamador(
            pedido("Bearer um.jwt.qualquer"), session=None, x_falange_fonte=None
        )
    )


# ---------------------------------------------------------------------------
# a matriz inteira
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("papel", papeis.PAPEIS)
def test_o_token_de_p_alcanca_a_sse_p_e_ia_alcancam_a(banco_falso, papel):
    """Para todo papel P e toda acao A: token de P alcanca A <=> P e ia alcancam A."""
    chamador = chamador_do_token(banco_falso, papel)
    for acao in papeis.ACOES:
        esperado = papeis.pode(papel, acao) and papeis.pode(papeis.PAPEL_IA, acao)
        assert chamador.pode(acao) is esperado, (
            f"token de {papel} {'deveria' if esperado else 'NAO deveria'} "
            f"alcancar '{acao}'"
        )


@pytest.mark.parametrize("papel", papeis.PAPEIS)
def test_a_lista_de_acoes_do_token_e_a_intersecao(banco_falso, papel):
    """`/eu` desenha a tela a partir disto: tem de bater com `pode`."""
    chamador = chamador_do_token(banco_falso, papel)
    esperado = set(papeis.acoes_de(papel)) & set(papeis.acoes_de(papeis.PAPEL_IA))
    assert set(chamador.acoes()) == esperado


@pytest.mark.parametrize("papel", papeis.PAPEIS)
@pytest.mark.parametrize("acao", papeis.ACOES)
def test_a_regra_pura_e_a_intersecao(papel, acao):
    assert papeis.pode(papel, acao, via_ia=True) is (
        papeis.pode(papel, acao) and papeis.pode(papeis.PAPEL_IA, acao)
    )


# ---------------------------------------------------------------------------
# o criterio de aceite da 0.1
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("acao", QUATRO)
def test_o_claude_de_um_admin_leva_403_nas_quatro(banco_falso, acao):
    chamador = chamador_do_token(banco_falso, "admin")
    assert chamador.papel == "admin", "o papel continua sendo o do dono"
    with pytest.raises(HTTPException) as erro:
        chamador.exigir(acao)
    assert erro.value.status_code == 403
    # A mensagem e a da IA, nao "papel 'admin' nao pode": quem le e o
    # Claude, e o caminho e pedir ao dev.
    assert "peca ao dev para fazer isso na tela" in erro.value.detail


@pytest.mark.parametrize("acao", QUATRO)
def test_o_mesmo_admin_pela_tela_consegue_as_quatro(monkeypatch, acao):
    chamador = chamador_da_tela(monkeypatch, "admin")
    assert not chamador.e_ia
    chamador.exigir(acao)  # nao levanta


def test_o_token_e_ia_e_a_conta_de_servico_continua_sendo(banco_falso):
    chamador = chamador_do_token(banco_falso, "dev")
    assert chamador.e_ia and chamador.via_ia
    # Mas nao e a conta de servico: a IA de alguem assina pelo dono.
    assert not chamador.e_conta_de_servico
    assert chamador.id == ID_DONO


def test_a_conta_de_servico_continua_ia(monkeypatch):
    conta = Usuario(id=1, nome="Falange IA", email="ia@x", papel=Papel.ia, ativo=True)

    async def buscar_conta_ia(_session):
        return conta

    monkeypatch.setattr(dependencias.repo, "buscar_conta_ia", buscar_conta_ia)
    chamador = rodar(
        dependencias.obter_chamador(
            pedido("Bearer token-compartilhado"), session=None, x_falange_fonte="mcp"
        )
    )
    assert chamador.e_ia and chamador.e_conta_de_servico
    for acao in QUATRO:
        assert not chamador.pode(acao)


# ---------------------------------------------------------------------------
# o lado de dentro: origem `ia`, autor o dono
# ---------------------------------------------------------------------------


@pytest.fixture
def criacao_capturada(monkeypatch):
    capturado = {}

    async def criar(_session, dados, criterios):
        capturado["dados"] = dados
        return SimpleNamespace(id=99)

    async def por_task(_session, _ids):
        return {}

    monkeypatch.setattr(rotas_tasks.repo, "criar", criar)
    monkeypatch.setattr(rotas_tasks.repo_criterios, "por_task", por_task)
    monkeypatch.setattr(rotas_tasks, "montar_task", lambda task, *_: task)
    return capturado


NOVA = dict(titulo="Algo", estimativa="P", bloco="backend")


@pytest.mark.parametrize("fonte", [None, "mcp"], ids=["sem-header", "com-header"])
def test_task_do_token_sai_com_origem_ia_e_autor_dono(
    banco_falso, criacao_capturada, fonte
):
    """Sem o header tambem: a porta da IA e IA, nao depende do cliente."""
    chamador = chamador_do_token(banco_falso, "admin", fonte=fonte)
    rodar(
        rotas_tasks.criar_task(
            TaskNova(**NOVA),
            chamador=chamador,
            projeto=SimpleNamespace(id=1),
            session=None,
            x_falange_fonte=fonte,
        )
    )
    dados = criacao_capturada["dados"]
    assert dados["origem"] is Origem.ia
    assert dados["autor_id"] == ID_DONO


def test_task_da_tela_sai_com_origem_humano(monkeypatch, criacao_capturada):
    chamador = chamador_da_tela(monkeypatch, "admin")
    rodar(
        rotas_tasks.criar_task(
            TaskNova(**NOVA),
            chamador=chamador,
            projeto=SimpleNamespace(id=1),
            session=None,
            x_falange_fonte=None,
        )
    )
    assert criacao_capturada["dados"]["origem"] is Origem.humano


def test_o_token_sem_header_nao_conclui_sem_prova(banco_falso, monkeypatch):
    """O furo que o header deixava: tirar o header liberava concluir."""

    async def buscar(_session, _projeto_id, task_id):
        return SimpleNamespace(id=task_id)

    async def por_task(_session, _ids):
        return {}

    monkeypatch.setattr(rotas_tasks.repo, "buscar", buscar)
    monkeypatch.setattr(rotas_tasks.repo_criterios, "por_task", por_task)

    chamador = chamador_do_token(banco_falso, "admin", fonte=None)
    with pytest.raises(HTTPException) as erro:
        rodar(
            rotas_tasks.mudar_status(
                5,
                MudancaStatus(status=Status.concluida),
                chamador=chamador,
                projeto=SimpleNamespace(id=1),
                session=None,
                x_falange_fonte=None,
            )
        )
    assert erro.value.status_code == 409


def test_fonte_da_escrita_aperta_e_nunca_afrouxa():
    assert papeis.fonte_da_escrita(True, None) == "mcp"
    assert papeis.fonte_da_escrita(True, "outra") == "mcp"
    assert papeis.fonte_da_escrita(False, "mcp") == "mcp"
    assert papeis.fonte_da_escrita(False, None) is None
