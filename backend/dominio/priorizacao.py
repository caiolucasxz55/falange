"""Motor de priorizacao: decide o que vale a pena fazer agora.

Modulo puro. Nao abre sessao, nao faz HTTP, nao conhece ORM: recebe dados e
devolve dados. Assim o mesmo calculo serve o endpoint, o frontend e a IA, e
da para testar sem banco.

Nada de peso escondido em prompt: todo numero esta em PESOS ou nas constantes
logo abaixo, com o porque ao lado.
"""

from datetime import datetime
from typing import Any, Mapping, Optional

from backend.dominio import grafo

PESOS = {
    # Prioridade declarada pelo time: e a intencao explicita, pesa mais.
    "prioridade_alta": 30,
    "prioridade_media": 15,
    "prioridade_baixa": 0,
    # Cada task que esta esperando por esta aqui. Destravar o time vale mais
    # que avancar sozinho, por isso o peso alto por dependente.
    "destrava_por_task": 10,
    "destrava_teto": 40,
    # Idade evita que task boa fique esquecida para sempre, mas nao pode
    # dominar o ranking: o teto equivale a 15 dias.
    "idade_por_dia": 1,
    "idade_teto": 15,
    # Empurrao pequeno para o que sai rapido e tira uma pendencia do caminho.
    "quick_win": 5,
    # Task de marco com a data chegando. Pesa como `prioridade_alta` de
    # proposito: a regra de prioridade sempre disse que alta vale para
    # "pre-requisito de uma entrega proxima" -- agora ha dado para isso, e
    # o peso tem de bater com o que a regra prometia.
    "prazo_proximo": 30,
}

# Dias ate a data do marco para a task dele ganhar o peso de prazo.
#
# Uma semana e o horizonte em que "a entrega e proxima" muda o que vale a
# pena pegar hoje. Mais que isso, tudo de todo marco viraria urgente, e o
# peso deixaria de distinguir qualquer coisa.
DIAS_PRAZO_PROXIMO = 7

# Acima disso, "muita coisa e alta" deixa de ser prioridade e vira ruido.
LIMITE_INFLACAO = 0.4

# Dias em em_andamento sem concluir ate virar sinal de trabalho parado:
# parada e passar DISTO (5 dias e 1 hora ja e), contado com fracao.
DIAS_PARADA = 5

_ABERTAS = ("aberta", "em_andamento")


# Campos que chegam como Enum quando a origem e o ORM. Enum de str compara
# igual a string, mas quebra como chave de dict e imprime "Prioridade.baixa",
# entao normaliza na entrada e o resto do modulo so ve texto.
_CAMPOS_ENUM = ("prioridade", "estimativa", "bloco", "status")


def _texto(valor: Any) -> Any:
    return getattr(valor, "value", valor)


def _normalizar(tasks: list[dict]) -> list[dict]:
    return [{**t, **{c: _texto(t.get(c)) for c in _CAMPOS_ENUM}} for t in tasks]


def _dias(de: Optional[datetime], ate: datetime) -> float:
    if de is None:
        return 0.0
    return max(0.0, (ate - de).total_seconds() / 86400)


def dias_em_andamento(
    task: dict, agora: datetime, retomadas: Optional[Mapping[int, datetime]] = None
) -> Optional[float]:
    """Dias (com fracao) desde que a task foi, de novo, para em_andamento.

    A regra unica de "trabalho parado", usada pelo alerta daqui e pelas
    frentes paradas do war room: parada e em andamento, NAO bloqueada (a
    que espera dependencia e fortaleza, nao esquecida -- quem filtra e
    quem chama, porque o bloqueio vem do grafo) e com
    `dias_em_andamento > DIAS_PARADA`.

    Conta da ULTIMA ida para em_andamento (`retomadas`, dos eventos), nao
    do `iniciada_em`, que guarda so a primeira: reabrir e retomar hoje zera
    a contagem. Sem evento (task de antes da tabela), vale o `iniciada_em`.

    Para mostrar, use os dias COMPLETOS com "mais de": 5,4 dias e "ha mais
    de 5 dias", que e verdade e concorda com o limite.

    None se a task nao esta em andamento ou nao se sabe quando comecou.
    """
    if _texto(task.get("status")) != "em_andamento":
        return None
    desde = (retomadas or {}).get(task["id"]) or task.get("iniciada_em")
    if not isinstance(desde, datetime):
        return None
    return _dias(desde, agora)


def _dependentes_transitivos(
    tasks: list[dict], arestas: list[tuple[int, int]]
) -> dict[int, list[int]]:
    """Para cada task, quem espera por ela direta ou transitivamente.

    Se A trava B e B trava C, A destrava [B, C]. Tasks concluidas nao
    contam: quem ja terminou nao esta esperando ninguem.

    A caminhada mora em `dominio/grafo.py`. Aqui so fica o recorte do
    que interessa a fila: o que ainda nao acabou.
    """
    concluidas = {t["id"] for t in tasks if t.get("status") == "concluida"}
    return {
        # `sem_passar_por` e barreira, nao filtro: a concluida nao entra no
        # resultado E nao e atravessada. Filtrar depois da caminhada
        # devolvia dependente fantasma -- com C -> B -> A e B concluida,
        # A aparecia destravando C, que ja estava livre.
        task["id"]: sorted(
            grafo.alcancaveis(
                arestas, task["id"], reverso=True, sem_passar_por=concluidas
            )
        )
        for task in tasks
    }


def _prazos_dos_marcos(marcos: list[dict], agora: datetime) -> dict[int, dict]:
    """`{marco_id: {"nome", "dias"}}`, so dos marcos ABERTOS e COM data.

    Marco fechado nao cobra prazo (ja foi entregue) e marco sem data nao
    tem prazo a cobrar. Deixar os dois de fora aqui evita o `if` repetido
    em todo lugar que consulta.
    """
    hoje = agora.date()
    prazos: dict[int, dict] = {}
    for marco in marcos:
        if marco.get("fechado_em") is not None:
            continue
        data_alvo = marco.get("data_alvo")
        if data_alvo is None:
            continue
        if isinstance(data_alvo, datetime):
            data_alvo = data_alvo.date()
        prazos[marco["id"]] = {
            "nome": marco.get("nome") or f"marco {marco['id']}",
            "dias": (data_alvo - hoje).days,
        }
    return prazos


def _frase_do_prazo(prazo: dict) -> str:
    dias = prazo["dias"]
    if dias < 0:
        return f"'{prazo['nome']}' venceu ha {abs(dias)} dias"
    if dias == 0:
        return f"'{prazo['nome']}' vence hoje"
    return f"'{prazo['nome']}' vence em {dias} dias"


def _alerta_inversao(tasks: list[dict], dependentes: dict[int, list[int]]) -> list[dict]:
    """Task de prioridade menor travando uma alta: a fila esta invertida."""
    por_id = {t["id"]: t for t in tasks}
    alertas = []
    for task in tasks:
        if task.get("prioridade") == "alta" or task.get("status") == "concluida":
            continue
        travadas_altas = [
            outro
            for outro in dependentes.get(task["id"], [])
            if por_id.get(outro, {}).get("prioridade") == "alta"
        ]
        if travadas_altas:
            lista = ", ".join(f"#{i}" for i in travadas_altas)
            alertas.append(
                {
                    "tipo": "inversao",
                    "task_id": task["id"],
                    "mensagem": (
                        f"#{task['id']} esta como {task.get('prioridade')} mas trava "
                        f"{lista} (alta); considere subir a prioridade dela"
                    ),
                    "tasks_afetadas": travadas_altas,
                }
            )
    return alertas


def ranquear(
    tasks: list[dict],
    agora: datetime,
    cargas: Optional[dict[str, dict]] = None,
    responsavel: Optional[str] = None,
    arestas: Optional[list[tuple[int, int]]] = None,
    marcos: Optional[list[dict]] = None,
    retomadas: Optional[Mapping[int, datetime]] = None,
) -> dict[str, Any]:
    """Ordena o que da para fazer agora e explica cada escolha.

    Entram so tasks aberta/em_andamento que nao estao bloqueadas: o que esta
    travado nao e escolha do dev, e sim consequencia.

    Devolve {"sugestoes", "alertas", "avisos"}. Cada sugestao traz `score` e
    `motivos` em frases curtas, para a IA explicar sem inventar razao.
    """
    cargas = cargas or {}
    tasks = _normalizar(tasks)
    # `{marco_id: dias_ate_a_data}`, so dos marcos abertos com data. O
    # resto nao tem prazo para cobrar.
    prazos = _prazos_dos_marcos(marcos or [], agora)
    arestas = list(arestas or [])
    dependentes = _dependentes_transitivos(tasks, arestas)

    # Bloqueada e derivada do grafo, nao lida de um campo: e a mesma
    # conta que a API expoe em `TaskOut.bloqueada`, e ter duas fontes
    # para o mesmo fato e como elas divergem.
    concluidas = {t["id"] for t in tasks if t.get("status") == "concluida"}
    candidatas = [
        t
        for t in tasks
        if t.get("status") in _ABERTAS
        and not grafo.bloqueada(arestas, t["id"], concluidas)
    ]

    sugestoes = []
    for task in candidatas:
        motivos: list[str] = []
        score = 0

        prioridade = task.get("prioridade", "media")
        peso_prioridade = PESOS.get(f"prioridade_{prioridade}", 0)
        score += peso_prioridade
        if peso_prioridade:
            motivos.append(f"prioridade {prioridade}")

        espera = dependentes.get(task["id"], [])
        if espera:
            bruto = len(espera) * PESOS["destrava_por_task"]
            score += min(bruto, PESOS["destrava_teto"])
            lista = ", ".join(f"#{i}" for i in espera)
            plural = "tasks" if len(espera) > 1 else "task"
            motivos.append(f"destrava {len(espera)} {plural} ({lista})")

        dias = int(_dias(task.get("criada_em"), agora))
        if dias:
            score += min(dias * PESOS["idade_por_dia"], PESOS["idade_teto"])
            motivos.append(f"aberta ha {dias} dias")

        if task.get("estimativa") == "PP":
            score += PESOS["quick_win"]
            motivos.append("quick win (PP)")

        prazo = prazos.get(task.get("marco_id"))
        if prazo is not None and prazo["dias"] <= DIAS_PRAZO_PROXIMO:
            score += PESOS["prazo_proximo"]
            motivos.append(_frase_do_prazo(prazo))

        # Trabalho comecado tem precedencia sobre trabalho novo: troca de
        # contexto custa caro. Entra como chave de ordenacao, nao como score,
        # para nao distorcer a comparacao entre as demais.
        primeiro = (
            responsavel is not None
            and task.get("responsavel") == responsavel
            and task.get("status") == "em_andamento"
        )
        if primeiro:
            motivos.append("termine antes de comecar")

        sugestoes.append(
            {
                "id": task["id"],
                "titulo": task.get("titulo"),
                "prioridade": prioridade,
                "estimativa": task.get("estimativa"),
                "bloco": task.get("bloco"),
                "responsavel": task.get("responsavel"),
                "status": task.get("status"),
                "score": score,
                "motivos": motivos,
                "destrava": espera,
                "_primeiro": primeiro,
            }
        )

    # Empate resolvido pelo id: resultado estavel, sem aleatoriedade.
    sugestoes.sort(key=lambda s: (not s["_primeiro"], -s["score"], s["id"]))
    for sugestao in sugestoes:
        del sugestao["_primeiro"]

    alertas = _alerta_inversao(tasks, dependentes)

    abertas = [t for t in tasks if t.get("status") in _ABERTAS]
    altas = [t for t in abertas if t.get("prioridade") == "alta"]
    if abertas and len(altas) / len(abertas) > LIMITE_INFLACAO:
        porcento = round(100 * len(altas) / len(abertas))
        alertas.append(
            {
                "tipo": "inflacao",
                "task_id": None,
                "mensagem": (
                    f"{porcento}% das abertas estao como alta "
                    f"({len(altas)} de {len(abertas)}); se tudo e prioridade, nada e"
                ),
                "tasks_afetadas": sorted(t["id"] for t in altas),
            }
        )

    for task in tasks:
        parada = dias_em_andamento(task, agora, retomadas)
        # Bloqueada espera dependencia: o alerta seria sobre a outra task.
        if parada is None or parada <= DIAS_PARADA or grafo.bloqueada(arestas, task["id"], concluidas):
            continue
        alertas.append(
            {
                "tipo": "parada",
                "task_id": task["id"],
                "mensagem": (
                    f"#{task['id']} esta em andamento ha mais de {int(parada)} dias; "
                    "trabalho parado ou esquecido"
                ),
                "tasks_afetadas": [task["id"]],
            }
        )

    # Marco com a data chegando e task aberta: a soma de trabalho restante
    # mora em `dominio/previsao.py`; aqui o alerta e mais simples de
    # proposito -- "a data esta perto e ainda ha coisa aberta". Repetir a
    # previsao inteira aqui faria duas contas de prazo que podem divergir.
    for marco_id, prazo in sorted(prazos.items()):
        if prazo["dias"] > DIAS_PRAZO_PROXIMO:
            continue
        do_marco = [
            t["id"]
            for t in tasks
            if t.get("marco_id") == marco_id and t.get("status") in _ABERTAS
        ]
        if not do_marco:
            continue
        alertas.append(
            {
                "tipo": "marco_em_risco",
                "task_id": None,
                "mensagem": (
                    f"{_frase_do_prazo(prazo)} e ainda ha {len(do_marco)} "
                    f"task(s) aberta(s) nele"
                ),
                "tasks_afetadas": sorted(do_marco),
            }
        )

    avisos = []
    if responsavel is not None:
        carga = cargas.get(responsavel)
        if carga and carga.get("sobrecarregado"):
            avisos.append(
                f"{responsavel} ja tem {carga.get('tasks_abertas')} tasks abertas "
                f"(limite {carga.get('limite')}); considere terminar antes de pegar mais"
            )

    return {"sugestoes": sugestoes, "alertas": alertas, "avisos": avisos}
