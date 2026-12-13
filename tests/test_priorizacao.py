"""Testes do motor de priorizacao. Modulo puro: nao precisa de banco."""

from datetime import datetime, timedelta, timezone
from enum import Enum

from backend.dominio.priorizacao import PESOS, dias_em_andamento, ranquear

AGORA = datetime(2026, 10, 4, 12, 0, tzinfo=timezone.utc)


def task(id, **campos):
    """Task com os campos que o motor le; o resto vem do padrao."""
    base = {
        "id": id,
        "titulo": f"Task {id}",
        "descricao": "",
        "estimativa": "P",
        "bloco": "backend",
        "prioridade": "media",
        "responsavel": None,
        "status": "aberta",
        "criada_em": AGORA,
        "iniciada_em": None,
        "concluida_em": None,
    }
    base.update(campos)
    return base


def arestas(*pares):
    """Acucar: arestas(2, 1) le-se "a 2 depende da 1"."""
    return list(pares)


def por_id(resultado):
    return {s["id"]: s for s in resultado["sugestoes"]}


def tipos(resultado):
    return [a["tipo"] for a in resultado["alertas"]]


def test_destravamento_conta_a_cadeia_transitiva():
    # 1 trava 2, 2 trava 3: a 1 destrava duas tasks, nao uma.
    tasks = [task(1), task(2), task(3)]

    saida = ranquear(tasks, AGORA, arestas=arestas((2, 1), (3, 2)))
    primeira = por_id(saida)[1]

    assert primeira["destrava"] == [2, 3]
    assert any("destrava 2 tasks (#2, #3)" in m for m in primeira["motivos"])
    assert primeira["score"] == PESOS["prioridade_media"] + 2 * PESOS["destrava_por_task"]


def test_tetos_de_destravamento_e_idade_sao_respeitados():
    # 6 dependentes diretos passariam de 60, mas o teto e 40.
    tasks = [task(1, prioridade="baixa", criada_em=AGORA - timedelta(days=90))]
    tasks += [task(i) for i in range(2, 8)]
    ligacoes = [(i, 1) for i in range(2, 8)]

    primeira = por_id(ranquear(tasks, AGORA, arestas=ligacoes))[1]

    assert primeira["score"] == PESOS["destrava_teto"] + PESOS["idade_teto"]


def test_task_bloqueada_fica_fora_das_sugestoes():
    tasks = [task(1), task(2), task(3, status="concluida")]

    sugeridas = por_id(ranquear(tasks, AGORA, arestas=arestas((2, 1))))

    assert set(sugeridas) == {1}


def test_task_em_andamento_da_pessoa_vem_primeiro():
    # A 2 tem score maior, mas a 1 ja esta comecada por quem perguntou.
    tasks = [
        task(1, responsavel="caio", status="em_andamento", iniciada_em=AGORA),
        task(2, prioridade="alta"),
    ]

    saida = ranquear(tasks, AGORA, responsavel="caio")

    assert [s["id"] for s in saida["sugestoes"]] == [1, 2]
    assert saida["sugestoes"][0]["score"] < saida["sugestoes"][1]["score"]
    assert "termine antes de comecar" in saida["sugestoes"][0]["motivos"]


def test_sem_responsavel_a_ordem_segue_o_score():
    tasks = [
        task(1, responsavel="caio", status="em_andamento", iniciada_em=AGORA),
        task(2, prioridade="alta"),
    ]

    assert [s["id"] for s in ranquear(tasks, AGORA)["sugestoes"]] == [2, 1]


def test_desempate_por_id():
    tasks = [task(3), task(1), task(2)]

    assert [s["id"] for s in ranquear(tasks, AGORA)["sugestoes"]] == [1, 2, 3]


def test_alerta_de_inversao_aponta_a_alta_travada():
    # A 1 e baixa mas trava a 3 (alta), por tabela, via 2.
    tasks = [
        task(1, prioridade="baixa"),
        task(2),
        task(3, prioridade="alta"),
    ]
    saida = ranquear(tasks, AGORA, arestas=arestas((2, 1), (3, 2)))

    inversoes = [a for a in saida["alertas"] if a["tipo"] == "inversao"]

    # As duas travam a alta: a 1 por tabela e a 2 diretamente.
    assert {a["task_id"] for a in inversoes} == {1, 2}
    por_task = {a["task_id"]: a for a in inversoes}
    assert por_task[1]["tasks_afetadas"] == [3]
    assert "#3" in por_task[1]["mensagem"] and "baixa" in por_task[1]["mensagem"]


def test_inversao_ignora_quem_nao_trava_alta():
    tasks = [task(1, prioridade="baixa"), task(2, prioridade="media")]

    assert "inversao" not in tipos(ranquear(tasks, AGORA))


def test_alerta_de_inflacao_so_acima_do_limite():
    # 2 de 5 = 40%, no limite e ainda aceitavel.
    no_limite = [task(i, prioridade="alta") for i in (1, 2)]
    no_limite += [task(i) for i in (3, 4, 5)]
    assert "inflacao" not in tipos(ranquear(no_limite, AGORA))

    # 3 de 5 = 60%, passou.
    acima = [task(i, prioridade="alta") for i in (1, 2, 3)]
    acima += [task(i) for i in (4, 5)]
    assert "inflacao" in tipos(ranquear(acima, AGORA))


def test_alerta_de_parada_so_depois_de_cinco_dias():
    recente = [
        task(1, status="em_andamento", iniciada_em=AGORA - timedelta(days=5)),
    ]
    assert "parada" not in tipos(ranquear(recente, AGORA))

    antiga = [
        task(1, status="em_andamento", iniciada_em=AGORA - timedelta(days=6)),
    ]
    alerta = [a for a in ranquear(antiga, AGORA)["alertas"] if a["tipo"] == "parada"]
    assert alerta and "6 dias" in alerta[0]["mensagem"]


def test_parada_conta_da_ultima_retomada():
    """Reaberta e retomada hoje nao e parada, mesmo com `iniciada_em` velho.

    `iniciada_em` guarda o PRIMEIRO inicio; quem diz a retomada sao os
    eventos (`retomadas`). Sem evento, vale o `iniciada_em`.
    """
    reaberta = [task(1, status="em_andamento", iniciada_em=AGORA - timedelta(days=30))]
    hoje = {1: AGORA - timedelta(hours=2)}
    assert "parada" not in tipos(ranquear(reaberta, AGORA, retomadas=hoje))
    assert "parada" in tipos(ranquear(reaberta, AGORA))
    assert dias_em_andamento(reaberta[0], AGORA, hoje) < 1  # 2 horas


def test_parada_passa_de_cinco_dias_e_diz_mais_de():
    """O limite e 5 dias com fracao; o texto diz os completos com "mais de".

    5,4 dias ja e parada (o limite nao virou 6 por arredondar), e a
    mensagem diz "ha mais de 5 dias", que e verdade.
    """
    quase = task(1, status="em_andamento", iniciada_em=AGORA - timedelta(days=5.4))
    assert dias_em_andamento(quase, AGORA) == 5.4
    alerta = [a for a in ranquear([quase], AGORA)["alertas"] if a["tipo"] == "parada"]
    assert alerta and "ha mais de 5 dias" in alerta[0]["mensagem"]
    assert dias_em_andamento(task(2, status="aberta", iniciada_em=AGORA), AGORA) is None


def test_bloqueada_nao_e_parada():
    """Espera dependencia: e fortaleza no war room, e aqui tambem fica fora."""
    velha = AGORA - timedelta(days=30)
    tasks = [
        task(1, status="aberta"),
        task(2, status="em_andamento", iniciada_em=velha),
    ]
    assert "parada" not in tipos(ranquear(tasks, AGORA, arestas=arestas((2, 1))))
    assert "parada" in tipos(ranquear(tasks, AGORA))


def test_sobrecarga_vira_aviso_sem_mexer_no_score():
    tasks = [task(1, responsavel="caio")]
    cargas = {"caio": {"tasks_abertas": 9, "limite": 5, "sobrecarregado": True}}

    sem = ranquear(tasks, AGORA, responsavel="caio")
    com = ranquear(tasks, AGORA, cargas=cargas, responsavel="caio")

    assert com["avisos"] and "9 tasks abertas" in com["avisos"][0]
    assert sem["avisos"] == []
    assert com["sugestoes"][0]["score"] == sem["sugestoes"][0]["score"]


class PrioridadeFalsa(str, Enum):
    """Imita o enum do ORM, que chega pelo model_dump sem virar string."""

    alta = "alta"
    media = "media"


def test_enum_do_orm_nao_perde_o_peso_da_prioridade():
    # Enum de str compara igual a "media", mas quebra como chave de PESOS.
    tasks = [task(1, prioridade=PrioridadeFalsa.media)]

    saida = ranquear(tasks, AGORA)["sugestoes"][0]

    assert saida["score"] == PESOS["prioridade_media"]
    assert "prioridade media" in saida["motivos"]
    assert saida["prioridade"] == "media"


def test_duas_dependencias_so_destravam_juntas():
    """Caso que o modelo antigo nao sabia expressar.

    Com um ponteiro so, a 3 nao podia esperar por 1 E 2 ao mesmo tempo.
    Agora pode -- e nenhuma das duas sozinha a libera, entao nenhuma ganha
    peso de destravamento.
    """
    tasks = [task(1), task(2), task(3)]
    ligacoes = arestas((3, 1), (3, 2))

    saida = ranquear(tasks, AGORA, arestas=ligacoes)
    sugeridas = por_id(saida)

    # A 3 esta bloqueada pelas duas e fica fora.
    assert set(sugeridas) == {1, 2}
    # Nenhuma das duas destrava a 3 sozinha, mas ambas a alcancam.
    assert sugeridas[1]["destrava"] == [3]
    assert sugeridas[2]["destrava"] == [3]


def test_concluir_uma_das_duas_nao_basta():
    tasks = [task(1, status="concluida"), task(2), task(3)]

    sugeridas = por_id(ranquear(tasks, AGORA, arestas=arestas((3, 1), (3, 2))))

    # A 3 continua travada pela 2.
    assert set(sugeridas) == {2}


# ---------------------------------------------------------------------------
# prazo de marco
# ---------------------------------------------------------------------------


def marco(id=1, nome="Entrega de novembro", dias=None, fechado_em=None):
    """Marco com a data a `dias` de AGORA. `dias=None` = sem data."""
    data_alvo = None if dias is None else (AGORA.date() + timedelta(days=dias))
    return {
        "id": id,
        "nome": nome,
        "data_alvo": data_alvo,
        "fechado_em": fechado_em,
    }


def test_task_de_marco_proximo_sobe_no_ranking():
    """O peso que faltava para a regra de prioridade ter dado real.

    A regra sempre disse que `alta` vale para "pre-requisito de uma
    entrega proxima". Antes nao havia como o sistema saber o que era uma
    entrega; agora ha, e o peso bate com o de `prioridade_alta`.
    """
    tasks = [
        task(1, prioridade="media", marco_id=1),
        task(2, prioridade="media"),
    ]
    saida = ranquear(tasks, AGORA, marcos=[marco(dias=3)])
    assert [s["id"] for s in saida["sugestoes"]] == [1, 2]
    assert any("vence em 3 dias" in m for m in saida["sugestoes"][0]["motivos"])


def test_marco_distante_nao_pesa():
    """Alem de uma semana, tudo de todo marco viraria urgente."""
    tasks = [task(1, prioridade="media", marco_id=1), task(2, prioridade="media")]
    saida = ranquear(tasks, AGORA, marcos=[marco(dias=30)])
    scores = {s["id"]: s["score"] for s in saida["sugestoes"]}
    assert scores[1] == scores[2]


def test_marco_fechado_nao_cobra_prazo():
    saida = ranquear(
        [task(1, marco_id=1)], AGORA, marcos=[marco(dias=1, fechado_em=AGORA)]
    )
    assert not any("vence" in m for m in saida["sugestoes"][0]["motivos"])


def test_marco_sem_data_nao_cobra_prazo():
    saida = ranquear([task(1, marco_id=1)], AGORA, marcos=[marco(dias=None)])
    assert not any("vence" in m for m in saida["sugestoes"][0]["motivos"])


def test_a_frase_muda_com_hoje_e_com_vencido():
    hoje = ranquear([task(1, marco_id=1)], AGORA, marcos=[marco(dias=0)])
    assert any("vence hoje" in m for m in hoje["sugestoes"][0]["motivos"])

    vencido = ranquear([task(1, marco_id=1)], AGORA, marcos=[marco(dias=-2)])
    assert any("venceu ha 2 dias" in m for m in vencido["sugestoes"][0]["motivos"])


def test_alerta_de_marco_em_risco():
    tasks = [task(1, marco_id=1), task(2, marco_id=1), task(3)]
    saida = ranquear(tasks, AGORA, marcos=[marco(dias=2)])
    risco = [a for a in saida["alertas"] if a["tipo"] == "marco_em_risco"]
    assert len(risco) == 1
    assert risco[0]["tasks_afetadas"] == [1, 2]
    assert "2 task(s) aberta(s)" in risco[0]["mensagem"]


def test_marco_proximo_sem_task_aberta_nao_alerta():
    """Tudo pronto nao e risco: alertar ali ensinaria a ignorar o alerta."""
    tasks = [task(1, marco_id=1, status="concluida")]
    saida = ranquear(tasks, AGORA, marcos=[marco(dias=1)])
    assert not [a for a in saida["alertas"] if a["tipo"] == "marco_em_risco"]


def test_sem_marcos_nada_muda():
    """Compatibilidade: quem nao passa `marcos` continua funcionando igual."""
    tasks = [task(1, prioridade="alta"), task(2)]
    com = ranquear(tasks, AGORA, marcos=[])
    sem = ranquear(tasks, AGORA)
    assert [s["score"] for s in com["sugestoes"]] == [
        s["score"] for s in sem["sugestoes"]
    ]


def test_task_concluida_no_meio_corta_a_cadeia():
    """O dependente fantasma, e o score inflado que vinha com ele.

    Com C -> B -> A e B CONCLUIDA, C nao espera mais por A: a unica
    dependencia de C e B, e B ja acabou. Antes, a caminhada percorria o
    grafo inteiro e so depois filtrava concluidas, entao A aparecia
    destravando C -- ganhando +10 de score por destravar algo que ja
    estava livre, e C aparecia como candidata livre na MESMA resposta.
    """
    tasks = [task(1), task(2, status="concluida"), task(3)]
    arestas = [(2, 1), (3, 2)]

    saida = ranquear(tasks, AGORA, arestas=arestas)
    por_id = {s["id"]: s for s in saida["sugestoes"]}

    assert por_id[1]["destrava"] == []
    assert por_id[1]["score"] == por_id[3]["score"], (
        "a #1 nao pode valer mais que a #3: ela nao destrava nada"
    )


def test_cadeia_viva_continua_contando():
    """O contrario do teste acima: com B ABERTA, a cadeia inteira vale.

    Sem isto, a correcao do fantasma poderia ter matado o transitivo.
    """
    tasks = [task(1), task(2), task(3)]
    saida = ranquear(tasks, AGORA, arestas=[(2, 1), (3, 2)])
    assert saida["sugestoes"][0]["id"] == 1
    assert saida["sugestoes"][0]["destrava"] == [2, 3]
