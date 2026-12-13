"""Campanha do war room: posicao, territorio e porcentagens.

Modulo puro, sem banco. O que estes testes prendem sao as regras de
`dominio/campanha.py`: a posicao nao depende do estado, o territorio e
trabalho (nao contagem), reabrir devolve, e sem prova nao e conquista.
"""

import json
from datetime import datetime, timedelta, timezone

import pytest

from backend.dominio.calibracao import AMOSTRA_MINIMA
from backend.dominio.campanha import (
    CONQUISTADO,
    EM_COMBATE,
    FORTALEZA,
    LIVRE,
    MAX_HEXAGONOS,
    NOMINAL,
    REGIOES,
    SEM_PROVA,
    espiral,
    estado,
    hexagonos_por_classe,
    montar,
)
from backend.dominio.priorizacao import DIAS_PARADA

AGORA = datetime(2026, 12, 12, 12, 0, tzinfo=timezone.utc)


def task(id, bloco="backend", estimativa="P", status="aberta", **extra):
    base = {
        "id": id,
        "titulo": f"task {id}",
        "bloco": bloco,
        "estimativa": estimativa,
        "status": status,
        "bloqueada": False,
        "travando": [],
        "depende_de": [],
        "criterios": [],
        "concluida_sem_evidencia": False,
        "iniciada_em": None,
        "concluida_em": None,
    }
    base.update(extra)
    return base


def provada(id, **extra):
    """Concluida com evidencia em todo criterio."""
    return task(
        id,
        status="concluida",
        criterios=[{"texto": "algo observavel", "evidencia_id": 1}],
        **extra,
    )


def calibracao(**medianas):
    """No formato de `dominio/calibracao.py`, com amostra suficiente."""
    return {
        "por_estimativa": {
            classe: {"n": AMOSTRA_MINIMA, "mediana_dias": mediana}
            for classe, mediana in medianas.items()
        }
    }


def regiao(saida, bloco):
    return next(r for r in saida["regioes"] if r["bloco"] == bloco)


def posicoes(saida):
    return [
        (r["bloco"], h["q"], h["r"], h["task_id"], h["parte"])
        for r in saida["regioes"]
        for h in r["hexagonos"]
    ]


# ------------------------------------------------------------------ posicao


def test_posicao_igual_depois_de_mudar_o_status():
    antes = [task(1), task(2, estimativa="M"), task(3, bloco="infra"), task(4)]
    depois = [
        task(1, status="em_andamento"),
        provada(2, estimativa="M"),
        task(3, bloco="infra", bloqueada=True),
        task(4, status="concluida", concluida_sem_evidencia=True),
    ]
    mapa_antes = montar(antes, None, AGORA)
    mapa_depois = montar(depois, None, AGORA)

    assert posicoes(mapa_antes) == posicoes(mapa_depois)
    # ...e a cor mudou: o teste nao passou por nada ter mudado.
    estados = {h["task_id"]: h["estado"] for r in mapa_depois["regioes"] for h in r["hexagonos"]}
    assert estados == {1: EM_COMBATE, 2: CONQUISTADO, 3: FORTALEZA, 4: SEM_PROVA}


def test_espiral_nao_repete_casa_e_cresce_por_aneis():
    casas = espiral()
    primeiras = [next(casas) for _ in range(1 + 6 + 12)]
    assert len(set(primeiras)) == len(primeiras)
    assert primeiras[0] == (0, 0)
    # Anel 1: todos a distancia 1 do centro (distancia axial).
    distancia = lambda q, r: max(abs(q), abs(r), abs(q + r))  # noqa: E731
    assert {distancia(*c) for c in primeiras[1:7]} == {1}
    assert {distancia(*c) for c in primeiras[7:19]} == {2}


def test_tasks_entram_em_ordem_de_id_e_cada_uma_em_casas_seguidas():
    mapa = montar([task(9, estimativa="PP"), task(3, estimativa="P")], None, AGORA)
    ordem = [h["task_id"] for h in regiao(mapa, "backend")["hexagonos"]]
    assert ordem == [3, 3, 9]


# ---------------------------------------------------- territorio e trabalho


def test_quebrar_uma_g_em_quatro_p_sem_calibracao_nao_muda_nada():
    # Nominal: G = 8, P = 2. Quatro P sao exatamente uma G.
    resto = [task(10, estimativa="M"), provada(11, estimativa="P"), task(12, estimativa="PP")]
    com_g = montar(resto + [provada(1, estimativa="G")], None, AGORA)
    com_ps = montar(resto + [provada(i, estimativa="P") for i in (1, 2, 3, 4)], None, AGORA)

    assert regiao(com_g, "backend")["total"] == regiao(com_ps, "backend")["total"]
    assert regiao(com_g, "backend")["pct_conquistado"] == regiao(com_ps, "backend")["pct_conquistado"]


@pytest.mark.parametrize(
    "pp,p,g",
    [
        (0.5, 1.0, 4.0),  # razoes inteiras: 2 e 8
        (0.48, 1.0, 4.0),  # 2.08 -> 2 e 8.33 -> 8
        (0.6, 0.9, 3.6),  # 1.5 -> 2 (4P = 8) e 6.0 -> 6
        (0.5, 0.7, 2.8),  # 1.4 -> 1 (4P = 4) e 5.6 -> 6
    ],
)
def test_quebrar_uma_g_em_quatro_p_com_calibracao_fica_dentro_da_tolerancia(pp, p, g):
    """A tolerancia, e de onde ela sai.

    A quebra e honesta: a G vale quatro P na calibracao (g = 4p), entao a
    razao exata da G e r_G = 4 r_P. Cada task vira round(r) hexagonos, e
    arredondar erra no maximo 0.5 por task enquanto r <= 8.5 (o teto de 8
    tambem erra no maximo 0.5 ate ai). Logo, com x = hexagonos da G e
    y = soma dos hexagonos das quatro P:

        |x - y| <= |x - r_G| + |r_G - y| <= 0.5 + 4 * 0.5 = 2.5

    Com o resto da regiao fixo (t0 hexagonos, c0 deles conquistados) e as
    duas versoes concluidas com prova, o % e f(h) = (h + c0) / (h + t0), e

        f(x) - f(y) = (x - y) (t0 - c0) / ((x + t0) (y + t0))

    Como x e y sao >= 1, o denominador e >= (1 + t0)^2, e a diferenca
    fica abaixo de 2.5 (t0 - c0) / (1 + t0)^2. Essa e a tolerancia: ela
    so existe por arredondamento, e encolhe com o tamanho da regiao.
    """
    assert g == pytest.approx(4 * p)  # a premissa da quebra honesta
    assert g / pp <= MAX_HEXAGONOS + 0.5

    cal = calibracao(PP=pp, P=p, M=(p + g) / 2, G=g)
    # Uma regiao de tamanho de verdade: a tolerancia cai com 1 / t0.
    resto = [task(10, estimativa="M"), provada(11, estimativa="P"), task(12, estimativa="PP")]
    resto += [task(20 + i, estimativa="M") for i in range(8)]
    com_g = montar(resto + [provada(1, estimativa="G")], cal, AGORA)
    com_ps = montar(resto + [provada(i, estimativa="P") for i in (1, 2, 3, 4)], cal, AGORA)

    escala = com_g["escala"]
    x = escala["G"]["hexagonos"]
    y = 4 * escala["P"]["hexagonos"]
    assert abs(x - y) <= 2.5

    t0 = regiao(com_g, "backend")["total"] - x
    c0 = regiao(com_g, "backend")["contagem"][CONQUISTADO] - x
    tolerancia_pp = 100 * 2.5 * (t0 - c0) / (1 + t0) ** 2

    diferenca = abs(
        regiao(com_g, "backend")["pct_conquistado"] - regiao(com_ps, "backend")["pct_conquistado"]
    )
    # +0.1: as duas porcentagens saem arredondadas a uma casa.
    assert diferenca <= tolerancia_pp + 0.1


def test_porcentagem_e_de_trabalho_e_nao_de_quantidade():
    # Uma G conquistada e tres PP livres: 1 de 4 tasks, mas 8 de 11 hexagonos.
    mapa = montar([provada(1, estimativa="G")] + [task(i, estimativa="PP") for i in (2, 3, 4)], None, AGORA)
    assert regiao(mapa, "backend")["pct_conquistado"] == round(100 * 8 / 11, 1)


# ------------------------------------------------- reabrir e sem prova


def test_reabrir_devolve_o_territorio():
    aberta = montar([task(1, estimativa="M"), task(2)], None, AGORA)
    conquistada = montar([provada(1, estimativa="M"), task(2)], None, AGORA)
    reaberta = montar(
        [task(1, estimativa="M", criterios=[{"texto": "algo observavel", "evidencia_id": 1}]), task(2)],
        None,
        AGORA,
    )

    assert regiao(conquistada, "backend")["pct_conquistado"] > 0
    assert regiao(reaberta, "backend")["pct_conquistado"] == regiao(aberta, "backend")["pct_conquistado"] == 0
    assert regiao(reaberta, "backend")["contagem"][LIVRE] == regiao(aberta, "backend")["contagem"][LIVRE]


def test_sem_prova_nao_entra_no_pct_conquistado():
    mapa = montar(
        [task(1, status="concluida", concluida_sem_evidencia=True), provada(2), task(3)],
        None,
        AGORA,
    )
    r = regiao(mapa, "backend")
    # 2 hexagonos cada: um conquistado, um sem prova, um livre.
    assert r["contagem"][SEM_PROVA] == 2
    assert r["pct_conquistado"] == round(100 * 2 / 6, 1)
    assert r["pct_sem_prova"] == round(100 * 2 / 6, 1)
    assert mapa["total"]["pct_conquistado"] == r["pct_conquistado"]


# ------------------------------------------------------ regiao e fallback


def test_regiao_vazia_volta_com_zero_e_sem_erro():
    mapa = montar([task(1, bloco="frontend")], None, AGORA)
    assert [r["bloco"] for r in mapa["regioes"]] == list(REGIOES)
    for bloco in ("backend", "infra", "seguranca"):
        r = regiao(mapa, bloco)
        assert r["hexagonos"] == [] and r["total"] == 0 and r["tasks"] == 0
        assert r["pct_conquistado"] == 0.0 and r["pct_sem_prova"] == 0.0


def test_campanha_sem_task_nenhuma():
    mapa = montar([], None, AGORA)
    assert len(mapa["regioes"]) == 4
    assert mapa["total"]["total"] == 0 and mapa["total"]["pct_conquistado"] == 0.0


def test_sem_calibracao_vale_a_proporcao_nominal():
    escala = hexagonos_por_classe(None)
    assert {c: e["hexagonos"] for c, e in escala.items()} == {"PP": 1, "P": 2, "M": 4, "G": 8}
    assert {e["fonte"] for e in escala.values()} == {"nominal"}

    mapa = montar([task(i, estimativa=c) for i, c in enumerate(NOMINAL, 1)], None, AGORA)
    contas = {t["estimativa"]: t["hexagonos"] for t in mapa["tasks"]}
    assert contas == NOMINAL


def test_amostra_curta_tambem_cai_no_nominal():
    curta = {"por_estimativa": {"PP": {"n": AMOSTRA_MINIMA - 1, "mediana_dias": 0.2},
                                "G": {"n": AMOSTRA_MINIMA, "mediana_dias": 3.0}}}
    escala = hexagonos_por_classe(curta)
    # Sem a PP medida nao ha regua: a G medida tambem fica nominal.
    assert escala["G"] == {"hexagonos": 8, "fonte": "nominal", "mediana_dias": 3.0, "no_teto": False}


def test_escala_nao_mistura_medida_com_nominal():
    # PP e P medidas, M e G sem amostra. Misturando, P sairia 7 e M 4: a
    # task menor viraria o trabalho maior. Tudo nominal, entao.
    parcial = {"por_estimativa": {"PP": {"n": AMOSTRA_MINIMA, "mediana_dias": 0.2},
                                  "P": {"n": AMOSTRA_MINIMA, "mediana_dias": 1.4}}}
    escala = hexagonos_por_classe(parcial)
    assert {c: e["hexagonos"] for c, e in escala.items()} == NOMINAL
    assert {e["fonte"] for e in escala.values()} == {"nominal"}


def test_classe_medida_usa_a_razao_contra_a_pp_entre_1_e_8():
    escala = hexagonos_por_classe(calibracao(PP=0.5, P=1.25, M=0.3, G=20.0))
    assert escala["PP"]["hexagonos"] == 1
    assert escala["P"]["hexagonos"] == 3  # 2.5 arredonda para cima
    assert escala["M"]["hexagonos"] == 1  # 0.6 -> 1: nunca some do mapa
    assert escala["G"]["hexagonos"] == 8  # 40 -> teto
    assert escala["G"]["no_teto"] and not escala["P"]["no_teto"]
    assert {e["fonte"] for e in escala.values()} == {"medida"}


# -------------------------------------------------------- estado e painel


def test_bloqueada_em_andamento_e_fortaleza():
    assert estado(task(1, status="em_andamento", bloqueada=True)) == FORTALEZA
    assert estado(task(1, status="em_andamento")) == EM_COMBATE
    assert estado(task(1)) == LIVRE


def test_frente_parada_e_as_que_mais_travam():
    velha = AGORA - timedelta(days=DIAS_PARADA + 2)
    nova = AGORA - timedelta(days=1)
    mapa = montar(
        [
            task(1, status="em_andamento", iniciada_em=velha),
            task(2, status="em_andamento", iniciada_em=nova),
            task(3, travando=[7]),
            task(4, travando=[5, 6]),
            provada(8, travando=[9]),  # concluida nao trava mais ninguem
        ],
        None,
        AGORA,
    )
    r = regiao(mapa, "backend")
    assert [f["task_id"] for f in r["frentes_paradas"]] == [1]
    assert r["frentes_paradas"][0]["dias"] == DIAS_PARADA + 2
    assert [t["task_id"] for t in r["mais_travam"]] == [4, 3]


def test_frente_parada_so_em_combate_e_da_ultima_retomada():
    """Fortaleza nao e frente parada; retomada recente zera a contagem."""
    velha = AGORA - timedelta(days=30)
    mapa = montar(
        [
            task(1, status="em_andamento", iniciada_em=velha),
            task(2, status="em_andamento", iniciada_em=velha, bloqueada=True),
            task(3, status="em_andamento", iniciada_em=velha),
            task(4, status="em_andamento", iniciada_em=AGORA - timedelta(days=DIAS_PARADA + 0.4)),
        ],
        None,
        AGORA,
        retomadas={3: AGORA - timedelta(days=1)},
    )
    r = regiao(mapa, "backend")
    # 2: bloqueada (fortaleza no mapa); 3: retomada ontem. A 4, com 5,4
    # dias, passa do limite e sai com os dias completos ("mais de 5").
    assert r["frentes_paradas"] == [
        {"task_id": 1, "titulo": "task 1", "dias": 30},
        {"task_id": 4, "titulo": "task 4", "dias": DIAS_PARADA},
    ]


def test_mais_travam_nao_conta_dependente_ja_concluido():
    # A trava 3 tasks ja concluidas; E trava 1 que ainda espera.
    mapa = montar(
        [task(1, travando=[5, 6, 7]), task(2, travando=[8])],
        None,
        AGORA,
        concluidas={5, 6, 7},
    )
    r = regiao(mapa, "backend")
    assert [(t["task_id"], t["travando"]) for t in r["mais_travam"]] == [(2, [8])]


def test_task_sem_classe_vale_a_m_da_escala():
    cal = calibracao(PP=0.5, P=1.0, M=1.5, G=4.0)  # M medida = 3
    mapa = montar([task(1, estimativa=None)], cal, AGORA)
    assert mapa["tasks"][0]["hexagonos"] == mapa["escala"]["M"]["hexagonos"] == 3


def test_sem_ranking_individual():
    mapa = montar([task(1, responsavel="Caio"), provada(2, responsavel="Bia")], None, AGORA)
    texto = json.dumps(mapa, default=str)
    assert "responsavel" not in texto and "Caio" not in texto and "Bia" not in texto
