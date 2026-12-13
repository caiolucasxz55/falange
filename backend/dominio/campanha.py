"""A campanha do war room: o trabalho do time como territorio.

Modulo puro. Nao abre sessao, nao faz HTTP: recebe as tasks da campanha (as
de um marco, ou as do projeto) ja montadas -- com `bloqueada`, `travando` e
`concluida_sem_evidencia` -- e a calibracao, e devolve o mapa.

O war room e o modo COLETIVO de ver o trabalho. As regras sao as do Falange
(sintonia, nao quantidade), e cada uma esta numa decisao daqui:

- **Sem ranking individual.** A saida nao tem responsavel nem conta por
  pessoa: quem conquista e o time.
- **Territorio e trabalho, nao contagem.** O tamanho de uma task no mapa
  vem da classe de estimativa medida contra a PP (ver
  `hexagonos_por_classe`). Quebrar uma G em quatro P troca 8 hexagonos por
  4 x 2 = 8: o mapa nao cresce por fatiar.
- **Sem prova, sem conquista plena.** Task concluida com criterio sem
  evidencia vira `sem_prova`, contada a parte e FORA do % conquistado.
- **Reabrir devolve o territorio.** O estado vem do status atual, nao de
  historico: a task reaberta volta a `livre` ou `em_combate` na hora.
"""

from datetime import datetime
from math import floor
from typing import Any, Iterator, Mapping, Optional

from backend.dominio.calibracao import AMOSTRA_MINIMA
from backend.dominio.priorizacao import DIAS_PARADA, dias_em_andamento

# Uma regiao por bloco, sempre as quatro e nesta ordem: a tela desenha o mapa
# no mesmo lugar toda vez, e regiao sem task aparece vazia em vez de sumir.
REGIOES = ("frontend", "backend", "infra", "seguranca")

# Proporcao nominal, para classe sem amostra: cada classe dobra a anterior.
NOMINAL = {"PP": 1, "P": 2, "M": 4, "G": 8}
MIN_HEXAGONOS = 1
MAX_HEXAGONOS = 8

# Estados do hexagono. Todos os hexagonos de uma task tem o mesmo.
LIVRE = "livre"
EM_COMBATE = "em_combate"
FORTALEZA = "fortaleza"
CONQUISTADO = "conquistado"
SEM_PROVA = "sem_prova"
ESTADOS = (LIVRE, EM_COMBATE, FORTALEZA, CONQUISTADO, SEM_PROVA)

# Quantas tasks entram em "as que mais travam" por regiao: o painel e para
# apontar onde mexer, nao para listar o grafo.
LIMITE_MAIS_TRAVAM = 3

# Vizinhos em coordenada axial (q, r), na ordem em que a espiral anda.
_DIRECOES = ((1, 0), (1, -1), (0, -1), (-1, 0), (-1, 1), (0, 1))


def _texto(valor: Any) -> Any:
    """Enum do ORM chega como Enum; o resto do modulo so quer texto."""
    return getattr(valor, "value", valor)


def _arredondar(x: float) -> int:
    """Meio para cima. O `round` do Python arredonda 2.5 para 2 (bancario):
    duas classes com a mesma razao poderiam sair com tamanhos diferentes so
    por cair num .5."""
    return floor(x + 0.5)


def hexagonos_por_classe(calibracao: Optional[dict]) -> dict[str, dict]:
    """Quantos hexagonos vale cada classe, e de onde saiu o numero.

    `N = mediana da classe / mediana de PP`, arredondado, de 1 a 8.

    Tudo medido ou tudo nominal: a escala so usa as medianas quando AS
    QUATRO classes tem amostra (`AMOSTRA_MINIMA`, a da calibracao).
    Misturar seria comparar regua com palpite -- com PP e P medidas e M
    nominal, uma P podia sair com 7 hexagonos e a M com 4, e o mapa diria
    que a task menor e o trabalho maior. `fonte` diz qual valeu.

    Limite conhecido do teto: classe com mais de 8 vezes a mediana da PP
    vira 8, e ai fatiar uma G em M pode crescer o mapa. O teto e da regra
    (docs/visual.md) e existe para uma task nao engolir a regiao; quando
    ele corta, `no_teto` sai True naquela classe, para a tela poder dizer.
    """
    medidas = (calibracao or {}).get("por_estimativa") or {}

    def mediana(classe: str) -> Optional[float]:
        dados = medidas.get(classe) or {}
        valor = dados.get("mediana_dias")
        if dados.get("n", 0) >= AMOSTRA_MINIMA and valor and valor > 0:
            return float(valor)
        return None

    medianas = {classe: mediana(classe) for classe in NOMINAL}
    if any(m is None for m in medianas.values()):
        return {
            classe: {"hexagonos": nominal, "fonte": "nominal", "mediana_dias": medianas[classe], "no_teto": False}
            for classe, nominal in NOMINAL.items()
        }

    regua = medianas["PP"]
    saida: dict[str, dict] = {}
    for classe, propria in medianas.items():
        razao = _arredondar(propria / regua)
        saida[classe] = {
            "hexagonos": min(MAX_HEXAGONOS, max(MIN_HEXAGONOS, razao)),
            "fonte": "medida",
            "mediana_dias": propria,
            "no_teto": razao > MAX_HEXAGONOS,
        }
    return saida


def estado(task: dict) -> str:
    """O estado de uma task no mapa, so a partir do que ela e AGORA.

    Concluida decide primeiro: com prova e conquistado, sem e sem_prova.
    Depois bloqueio: toda task nao concluida que espera outra e fortaleza,
    aberta ou em andamento -- ninguem toma aquele territorio enquanto a
    dependencia nao cair, e e isso que o time precisa ver ali, nao quem
    esta mexendo. Por fim em andamento, e o resto e livre.
    """
    status = _texto(task.get("status"))
    if status == "concluida":
        return SEM_PROVA if task.get("concluida_sem_evidencia") else CONQUISTADO
    if task.get("bloqueada"):
        return FORTALEZA
    if status == "em_andamento":
        return EM_COMBATE
    return LIVRE


def espiral() -> Iterator[tuple[int, int]]:
    """Coordenadas axiais a partir de (0, 0), anel por anel.

    Anel k tem 6k hexagonos; cada anel comeca no mesmo canto e da a volta na
    mesma direcao. Deterministico: a n-esima casa e sempre a mesma.
    """
    yield (0, 0)
    k = 1
    while True:
        q, r = -k, k  # o canto de partida do anel: (0,0) + direcao 4 vezes k
        for dq, dr in _DIRECOES:
            for _ in range(k):
                yield (q, r)
                q, r = q + dq, r + dr
        k += 1


def _pct(parte: int, todo: int) -> float:
    return round(100 * parte / todo, 1) if todo else 0.0


def montar(
    tasks: list[dict],
    calibracao: Optional[dict],
    agora: datetime,
    concluidas: Optional[set[int]] = None,
    retomadas: Optional[Mapping[int, datetime]] = None,
) -> dict:
    """O mapa da campanha: hexagonos por regiao, contas e o resumo das tasks.

    Posicao: cada regiao tem a propria espiral, em coordenada LOCAL (o
    centro da regiao e (0, 0); a tela decide onde desenhar cada regiao).
    As tasks entram em ordem de id e cada uma ocupa as proximas N casas.
    A posicao depende so de id, bloco e estimativa -- nunca do estado:
    mudar o status muda a cor, nao move o hexagono.

    % conquistado = hexagonos conquistados / hexagonos da regiao. Como o
    hexagono e trabalho (classe medida contra a PP), a porcentagem e de
    trabalho, nao de quantidade de task.

    `retomadas`: a ultima ida de cada task para em_andamento (eventos);
    e dela que contam os dias de uma frente parada.

    `concluidas`: ids concluidos do projeto. "Mais travam" conta so quem
    ainda espera -- o `travando` do grafo lista todo dependente, inclusive
    o que ja terminou, e esse nao esta travado por ninguem.
    """
    concluidas = concluidas or set()
    escala = hexagonos_por_classe(calibracao)
    por_regiao: dict[str, list[dict]] = {bloco: [] for bloco in REGIOES}
    for task in tasks:
        bloco = _texto(task.get("bloco"))
        if bloco in por_regiao:
            por_regiao[bloco].append(task)

    regioes = []
    resumo_tasks = []
    total = {e: 0 for e in ESTADOS}

    for bloco in REGIOES:
        da_regiao = sorted(por_regiao[bloco], key=lambda t: t["id"])
        casas = espiral()
        hexagonos = []
        contagem = {e: 0 for e in ESTADOS}
        frentes_paradas = []
        mais_travam = []

        for task in da_regiao:
            classe = _texto(task.get("estimativa"))
            # Sem classe conhecida, vale o que a M vale nesta escala.
            n = escala.get(classe, escala["M"])["hexagonos"]
            meu_estado = estado(task)
            for parte in range(n):
                q, r = next(casas)
                hexagonos.append(
                    {"q": q, "r": r, "task_id": task["id"], "parte": parte, "estado": meu_estado}
                )
            contagem[meu_estado] += n

            # Frente parada: a mesma regra do alerta da priorizacao (um numero
            # so para "parada"), contada da ultima retomada. So frente EM
            # COMBATE: a bloqueada e fortaleza no mapa, e parada por esperar
            # outra task nao e frente esquecida.
            dias = dias_em_andamento(task, agora, retomadas)
            if meu_estado == EM_COMBATE and dias is not None and dias > DIAS_PARADA:
                # Dias COMPLETOS: a tela le "ha mais de N dias".
                frentes_paradas.append({"task_id": task["id"], "titulo": task.get("titulo", ""), "dias": int(dias)})

            travando = [t for t in (task.get("travando") or []) if t not in concluidas]
            if travando and _texto(task.get("status")) != "concluida":
                mais_travam.append(
                    {
                        "task_id": task["id"],
                        "titulo": task.get("titulo", ""),
                        "travando": travando,
                        "estado": meu_estado,
                    }
                )

            resumo_tasks.append(
                {
                    "id": task["id"],
                    "titulo": task.get("titulo", ""),
                    "bloco": bloco,
                    "estimativa": classe,
                    "status": _texto(task.get("status")),
                    "estado": meu_estado,
                    "hexagonos": n,
                    "travando": travando,
                    "depende_de": list(task.get("depende_de") or []),
                    "criterios": [
                        {"texto": c.get("texto", ""), "provado": c.get("evidencia_id") is not None}
                        for c in (task.get("criterios") or [])
                    ],
                    "concluida_em": task.get("concluida_em"),
                }
            )

        mais_travam.sort(key=lambda t: (-len(t["travando"]), t["task_id"]))
        frentes_paradas.sort(key=lambda t: (-t["dias"], t["task_id"]))
        soma = sum(contagem.values())
        for e in ESTADOS:
            total[e] += contagem[e]
        regioes.append(
            {
                "bloco": bloco,
                "tasks": len(da_regiao),
                "hexagonos": hexagonos,
                "contagem": contagem,
                "total": soma,
                "pct_conquistado": _pct(contagem[CONQUISTADO], soma),
                "pct_sem_prova": _pct(contagem[SEM_PROVA], soma),
                "frentes_paradas": frentes_paradas,
                "mais_travam": mais_travam[:LIMITE_MAIS_TRAVAM],
            }
        )

    soma_total = sum(total.values())
    return {
        "regioes": regioes,
        "total": {
            "contagem": total,
            "total": soma_total,
            "pct_conquistado": _pct(total[CONQUISTADO], soma_total),
            "pct_sem_prova": _pct(total[SEM_PROVA], soma_total),
        },
        "escala": escala,
        "tasks": resumo_tasks,
        "dias_parada": DIAS_PARADA,
    }
