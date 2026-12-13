"""Testes das tools: conversoes de valor e o que elas fazem com a resposta.

Nao tocam no backend: `_pedir` e trocado por um espiao. A campanha de
exemplo sai do `dominio/campanha.py` de verdade, para a resposta ter o
formato que a rota devolve.
"""

import json
from datetime import timedelta

from backend.dominio.campanha import montar
from falange_mcp import tools
from falange_mcp.template import BLOCOS, ESTIMATIVAS, PRIORIDADES
from falange_mcp.tools import _canonizar, _checar
from tests.test_campanha import AGORA, provada, task


def test_canonizar_aceita_acento_e_caixa():
    assert _canonizar("segurança", BLOCOS) == "seguranca"
    assert _canonizar("SEGURANCA", BLOCOS) == "seguranca"
    assert _canonizar(" Infra ", BLOCOS) == "infra"
    assert _canonizar("média", PRIORIDADES) == "media"
    assert _canonizar("p", ESTIMATIVAS) == "P"


def test_canonizar_devolve_o_original_quando_nao_casa():
    # Assim a mensagem de erro cita o que a pessoa escreveu.
    assert _canonizar("mobile", BLOCOS) == "mobile"
    assert _canonizar(None, BLOCOS) is None


def test_mensagem_de_erro_concorda_em_genero():
    assert "prioridade 'urgente' invalida" in _checar("urgente", PRIORIDADES, "prioridade")
    assert "estimativa 'XG' invalida" in _checar("XG", ESTIMATIVAS, "estimativa")
    assert "bloco 'mobile' invalido" in _checar("mobile", BLOCOS, "bloco")


def test_bloqueada_false_sobrevive_a_montagem_dos_params(monkeypatch):
    """`False` e filtro, nao ausencia.

    Os outros filtros sao montados com `if v`, que descarta vazio. Jogar
    `bloqueada` no mesmo dict faria `bloqueada=False` -- "so o que da para
    pegar" -- virar "sem filtro", e a lista voltaria com tudo.
    """
    enviados = {}

    def espiao(metodo, caminho, params=None, **resto):
        enviados["params"] = params
        return []

    monkeypatch.setattr(tools, "_pedir", espiao)

    tools.listar_tasks(bloqueada=False)
    assert enviados["params"] == {"bloqueada": False}

    tools.listar_tasks(bloqueada=True, status="aberta")
    assert enviados["params"] == {"status": "aberta", "bloqueada": True}

    tools.listar_tasks()
    assert enviados["params"] is None


def test_marco_id_na_criacao_e_na_edicao(monkeypatch):
    """Na edicao, None nao mexe e 0 tira do marco (o `null` do backend)."""
    enviados = []

    def espiao(metodo, caminho, json=None, **resto):
        enviados.append(json)
        return {}

    monkeypatch.setattr(tools, "_pedir", espiao)

    tools.criar_task("titulo qualquer", "P", "backend", marco_id=3)
    assert enviados[-1]["marco_id"] == 3
    tools.criar_task("titulo qualquer", "P", "backend", marco_id=0)
    assert enviados[-1]["marco_id"] is None
    assert "erro" in tools.criar_task("titulo qualquer", "P", "backend", marco_id=-2)

    tools.editar_task(7, marco_id=3)
    assert enviados[-1] == {"marco_id": 3}

    tools.editar_task(7, marco_id=0)
    assert enviados[-1] == {"marco_id": None}

    tools.editar_task(7, titulo="outro")
    assert "marco_id" not in enviados[-1]

    assert "erro" in tools.editar_task(7, marco_id=-1)
    assert len(enviados) == 5  # os negativos nem chegaram ao backend


# ---------------------------------------------------------------------------
# situacao_da_campanha: so numero que veio do /campanha
# ---------------------------------------------------------------------------

def _numeros(valor) -> list:
    """Toda folha numerica de um json (bool nao conta: e int no Python)."""
    if isinstance(valor, bool):
        return []
    if isinstance(valor, (int, float)):
        return [valor]
    if isinstance(valor, dict):
        return [n for v in valor.values() for n in _numeros(v)]
    if isinstance(valor, list):
        return [n for v in valor for n in _numeros(v)]
    return []


def _campanha_de_verdade() -> dict:
    """Uma resposta de GET /campanha montada pelo dominio, com marco."""
    antes = AGORA - timedelta(days=9)
    tasks = [
        provada(1, bloco="backend", concluida_em=AGORA.isoformat()),
        task(2, bloco="backend", status="concluida", concluida_sem_evidencia=True),
        task(3, bloco="frontend", status="em_andamento", iniciada_em=antes),
        task(4, bloco="frontend", estimativa="M", bloqueada=True, depende_de=[5]),
        task(5, bloco="infra", travando=[4]),
        provada(6, bloco="seguranca", estimativa="PP"),
    ]
    campanha = montar(tasks, None, AGORA, concluidas={1, 2, 6})
    campanha["marco"] = {
        "id": 3,
        "nome": "Entrega de janeiro",
        "data_alvo": "2027-01-15",
        "fechado_em": None,
        "previsao": {"veredito": "no_prazo", "restantes": 3},
    }
    return campanha


def _espiar(monkeypatch, resposta):
    chamadas = []

    def espiao(metodo, caminho, params=None, **resto):
        chamadas.append((metodo, caminho, params))
        return resposta

    monkeypatch.setattr(tools, "_pedir", espiao)
    return chamadas


def test_situacao_da_campanha_copia_os_numeros_do_backend(monkeypatch):
    """O boletim nao inventa numero: tudo sai da resposta, campo a campo."""
    resposta = _campanha_de_verdade()
    _espiar(monkeypatch, resposta)

    saida = tools.situacao_da_campanha()

    assert saida["vazia"] is False
    total = resposta["total"]
    assert saida["total"] == {
        "pct_conquistado": total["pct_conquistado"],
        "pct_sem_prova": total["pct_sem_prova"],
        "hexagonos": total["total"],
        "hexagonos_por_estado": total["contagem"],
    }
    # Campo a campo, e com as CHAVES conferidas: um campo calculado a mais
    # (soma, media) quebraria a igualdade de chaves.
    assert [r["regiao"] for r in saida["regioes"]] == [r["bloco"] for r in resposta["regioes"]]
    for dela, dele in zip(saida["regioes"], resposta["regioes"]):
        assert dele["total"] > 0  # o exemplo tem task nas quatro regioes
        assert dela == {
            "regiao": dele["bloco"],
            "vazia": False,
            "tasks": dele["tasks"],
            "pct_conquistado": dele["pct_conquistado"],
            "pct_sem_prova": dele["pct_sem_prova"],
            "hexagonos": dele["total"],
            "hexagonos_por_estado": dele["contagem"],
            "frentes_paradas": dele["frentes_paradas"],
            "mais_travam": dele["mais_travam"],
        }
    assert saida["tasks"] == [
        {
            "id": t["id"],
            "titulo": t["titulo"],
            "regiao": t["bloco"],
            "estado": t["estado"],
            "concluida_em": t["concluida_em"],
        }
        for t in resposta["tasks"]
    ]
    assert set(saida) == {"marco", "vazia", "total", "regioes", "dias_parada", "tasks"}
    assert saida["marco"]["veredito"] == "no_prazo"
    assert saida["dias_parada"] == resposta["dias_parada"]

    # Rede de seguranca, nao a prova (essa e a de cima): todo numero da
    # saida existe na resposta.
    da_resposta = set(_numeros(resposta))
    inventados = [n for n in _numeros(saida) if n not in da_resposta]
    assert not inventados, f"numeros que nao vieram do /campanha: {inventados}"

    # As coordenadas sao da tela: nenhum {q, r} em lugar nenhum da saida.
    assert '"q":' not in json.dumps(saida) and '"r":' not in json.dumps(saida)


def test_situacao_da_campanha_vazia_nao_fala_em_porcentagem(monkeypatch):
    resposta = montar([], None, AGORA)
    resposta["marco"] = {
        "id": 1,
        "nome": "Marco sem task",
        "data_alvo": None,
        "fechado_em": None,
        "previsao": {"veredito": "sem_data", "tasks_total": 0, "dias_de_trabalho_restante": 0.0},
    }
    _espiar(monkeypatch, resposta)

    saida = tools.situacao_da_campanha(marco_id=1)

    assert saida["vazia"] is True
    assert "nao tem task" in saida["aviso"]
    texto = json.dumps(saida)
    assert "pct" not in texto and "%" not in texto
    # O unico numero e o id do marco: nem porcentagem, nem a previsao
    # ("0 tasks, 0 dias") de uma campanha sem territorio.
    assert _numeros(saida) == [1]
    assert saida["marco"] == {
        "id": 1,
        "nome": "Marco sem task",
        "data_alvo": None,
        "fechado_em": None,
        "veredito": "sem_data",
    }


def test_regiao_sem_task_vem_sem_porcentagem(monkeypatch):
    """O backend da 0.0 para regiao vazia; o boletim nao pode narrar isso."""
    resposta = montar([provada(1, bloco="backend")], None, AGORA, concluidas={1})
    resposta["marco"] = None
    _espiar(monkeypatch, resposta)

    regioes = {r["regiao"]: r for r in tools.situacao_da_campanha()["regioes"]}

    assert regioes["backend"]["pct_conquistado"] == 100.0
    for vazia in ("frontend", "infra", "seguranca"):
        assert regioes[vazia] == {"regiao": vazia, "tasks": 0, "vazia": True}


def test_situacao_da_campanha_repassa_o_marco(monkeypatch):
    chamadas = _espiar(monkeypatch, _campanha_de_verdade())

    tools.situacao_da_campanha(marco_id=3)
    tools.situacao_da_campanha()
    tools.situacao_da_campanha(marco_id=0)  # 0 = sem marco, como no criar_task

    assert chamadas == [
        ("GET", "/campanha", {"marco_id": 3}),
        ("GET", "/campanha", None),
        ("GET", "/campanha", None),
    ]
    assert "erro" in tools.situacao_da_campanha(marco_id=-1)
    assert len(chamadas) == 3


def test_situacao_da_campanha_devolve_o_erro_do_backend(monkeypatch):
    _espiar(monkeypatch, {"erro": "marco 99 nao encontrado"})
    assert tools.situacao_da_campanha(marco_id=99) == {"erro": "marco 99 nao encontrado"}
