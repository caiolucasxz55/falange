"""Primeiros passos: o feito vem do dado, e cada papel ve os seus.

Puro: `dominio/primeiros_passos.py` recebe contagens e acoes, sem banco.
As acoes saem da matriz de verdade (`papeis.acoes_de`), para o teste quebrar
se um papel ganhar ou perder o que o passo oferece.
"""

import ast
from pathlib import Path

import pytest

from backend.dominio import papeis
from backend.dominio import primeiros_passos as pp

VAZIO = pp.Contagens(tasks=0, tokens_mcp=0, pessoas=1, marcos=0)
CHEIO = pp.Contagens(tasks=3, tokens_mcp=1, pessoas=4, marcos=2)


def acoes(papel: str) -> list[str]:
    return papeis.acoes_de(papel, via_ia=False)


def passo(lista: list[pp.Passo], ident: str) -> pp.Passo:
    return next(p for p in lista if p.id == ident)


def test_quatro_passos_na_ordem():
    ids = [p.id for p in pp.passos(VAZIO, acoes("admin"), tem_conta=True)]
    assert ids == ["criar_task", "conectar_ia", "convidar_time", "definir_marco"]


# ------------------------------------------------------------ criar a task


def test_criar_task_fica_feito_quando_ha_task():
    assert pp.criar_task(CHEIO, frozenset(acoes("dev"))).feito
    assert not pp.criar_task(VAZIO, frozenset(acoes("dev"))).feito


def test_criar_task_oferece_a_gaveta_a_quem_cria():
    p = pp.criar_task(VAZIO, frozenset(acoes("dev")))
    assert p.acao == pp.Acao("Criar task", pp.NOVA_TASK)
    assert "Crie a primeira task" in p.texto


def test_leitor_nao_recebe_crie_uma_task():
    p = pp.criar_task(VAZIO, frozenset(acoes("leitor")))
    assert p.acao is None
    assert p.texto.startswith("O time ainda nao criou tasks")
    assert "Crie" not in p.texto


def test_criar_task_feito_nao_oferece_acao():
    assert pp.criar_task(CHEIO, frozenset(acoes("admin"))).acao is None


# ----------------------------------------------------------- conectar a IA


def test_conectar_ia_fica_feito_com_token_vivo():
    assert pp.conectar_ia(CHEIO, tem_conta=True).feito
    assert not pp.conectar_ia(VAZIO, tem_conta=True).feito


def test_conectar_ia_com_conta_leva_ao_time():
    p = pp.conectar_ia(VAZIO, tem_conta=True)
    assert p.acao == pp.Acao("Conectar sua IA", "/time")


def test_conectar_ia_sem_login_pede_conta():
    p = pp.conectar_ia(VAZIO, tem_conta=False)
    assert p.acao is None
    assert "Entre com uma conta" in p.texto


# ---------------------------------------------------------- convidar o time


@pytest.mark.parametrize("pessoas, feito", [(0, False), (1, False), (2, True), (5, True)])
def test_convidar_time_pede_a_segunda_pessoa(pessoas, feito):
    c = pp.Contagens(tasks=0, tokens_mcp=0, pessoas=pessoas, marcos=0)
    assert pp.convidar_time(c, frozenset(acoes("admin"))).feito is feito


def test_so_quem_gere_usuarios_recebe_o_convite():
    assert pp.convidar_time(VAZIO, frozenset(acoes("admin"))).acao == pp.Acao("Convidar o time", "/time")
    for papel in ("lead", "dev", "leitor"):
        p = pp.convidar_time(VAZIO, frozenset(acoes(papel)))
        assert p.acao is None, papel
        assert "Peca a um admin" in p.texto


# ---------------------------------------------------------- definir um marco


def test_definir_marco_fica_feito_quando_ha_marco():
    assert pp.definir_marco(CHEIO, frozenset(acoes("lead"))).feito
    assert not pp.definir_marco(VAZIO, frozenset(acoes("lead"))).feito


def test_definir_marco_conforme_gerir_marcos():
    for papel in papeis.PAPEIS_HUMANOS:
        p = pp.definir_marco(VAZIO, frozenset(acoes(papel)))
        alcanca = papeis.pode(papel, "gerir_marcos")
        assert (p.acao == pp.Acao("Definir um marco", "/evolucao")) is alcanca, papel


# --------------------------------------------------------------- pureza


def test_dominio_nao_importa_sessao_nem_http():
    fonte = Path(pp.__file__).read_text(encoding="utf-8")
    importados = set()
    for no in ast.walk(ast.parse(fonte)):
        if isinstance(no, ast.Import):
            importados.update(a.name.split(".")[0] for a in no.names)
        elif isinstance(no, ast.ImportFrom) and no.module:
            importados.add(no.module.split(".")[0] if not no.module.startswith("backend") else no.module)
    proibidos = {"sqlalchemy", "fastapi", "httpx", "starlette"}
    assert not importados & proibidos, importados
    assert not any(m.startswith(("backend.repositorio", "backend.rotas", "backend.db")) for m in importados if isinstance(m, str))
