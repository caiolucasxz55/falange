"""Primeiros passos de um projeto: o que falta para ele estar de pe.

Puro: recebe contagens e o que o chamador alcanca, e devolve os quatro
passos com o feito de cada um. Sem sessao e sem HTTP -- quem conta e o
repositorio, quem responde e a rota.

O progresso e derivado dos dados, sem tabela nova: um passo esta feito
quando o dado que ele pede existe (ha task, ha token vivo, ha time, ha
marco). E cada papel ve os seus: quem nao pode criar task nao recebe "crie
uma task", recebe o que esta acontecendo e o que ele pode fazer.
"""

from dataclasses import dataclass
from typing import Iterable, Optional

# Destino da acao de um passo: "nova-task" abre a gaveta; o resto e rota.
NOVA_TASK = "nova-task"


@dataclass(frozen=True)
class Contagens:
    """O que existe no projeto agora."""

    tasks: int
    #: Tokens de conexao do MCP vivos (nao revogados, nao vencidos) do projeto.
    tokens_mcp: int
    #: Pessoas com conta ativa (a conta de servico da IA nao conta).
    pessoas: int
    marcos: int


@dataclass(frozen=True)
class Acao:
    rotulo: str
    destino: str


@dataclass(frozen=True)
class Passo:
    id: str
    titulo: str
    feito: bool
    #: O que fazer (ou o que ja aconteceu), na voz de quem le.
    texto: str
    #: None quando o papel nao alcanca o passo, ou quando ja esta feito.
    acao: Optional[Acao]


def _plural(n: int, um: str, varios: str) -> str:
    return f"{n} {um if n == 1 else varios}"


def criar_task(c: Contagens, acoes: frozenset[str]) -> Passo:
    feito = c.tasks > 0
    if feito:
        texto = f"O projeto tem {_plural(c.tasks, 'task', 'tasks')}."
    elif "criar_task" in acoes:
        texto = "Crie a primeira task, ou peca a IA para gerar as tasks a partir da documentacao."
    else:
        # O leitor nao recebe "crie uma task": ele nao pode, e o convite
        # seria um botao que da 403.
        texto = "O time ainda nao criou tasks. Quando criar, elas aparecem aqui."
    acao = Acao("Criar task", NOVA_TASK) if not feito and "criar_task" in acoes else None
    return Passo("criar_task", "Criar a primeira task", feito, texto, acao)


def conectar_ia(c: Contagens, tem_conta: bool) -> Passo:
    feito = c.tokens_mcp > 0
    if feito:
        texto = f"A IA tem {_plural(c.tokens_mcp, 'token ativo', 'tokens ativos')} neste projeto."
    elif tem_conta:
        texto = "Gere um token de conexao e cole no seu cliente de IA: ela passa a trabalhar no Falange como voce."
    else:
        # Sem login nao ha de quem ser o token.
        texto = "Entre com uma conta para gerar o token de conexao da IA."
    acao = Acao("Conectar sua IA", "/time") if not feito and tem_conta else None
    return Passo("conectar_ia", "Conectar a IA", feito, texto, acao)


def convidar_time(c: Contagens, acoes: frozenset[str]) -> Passo:
    # Uma pessoa sozinha ainda nao e time: o passo pede a segunda conta.
    feito = c.pessoas >= 2
    if feito:
        texto = f"O time tem {_plural(c.pessoas, 'pessoa', 'pessoas')} com conta."
    elif "gerir_usuarios" in acoes:
        texto = "Crie as contas do time: nao ha convite por email, voce entrega a senha a pessoa."
    else:
        texto = "Peca a um admin para criar as contas do time."
    acao = Acao("Convidar o time", "/time") if not feito and "gerir_usuarios" in acoes else None
    return Passo("convidar_time", "Convidar o time", feito, texto, acao)


def definir_marco(c: Contagens, acoes: frozenset[str]) -> Passo:
    feito = c.marcos > 0
    if feito:
        texto = f"O projeto tem {_plural(c.marcos, 'marco', 'marcos')}."
    elif "gerir_marcos" in acoes:
        texto = "Defina a proxima entrega com data: a previsao diz se o ritmo do time chega nela."
    else:
        texto = "Um lead ou admin define as entregas com data."
    acao = Acao("Definir um marco", "/evolucao") if not feito and "gerir_marcos" in acoes else None
    return Passo("definir_marco", "Definir um marco", feito, texto, acao)


def passos(contagens: Contagens, acoes: Iterable[str], tem_conta: bool) -> list[Passo]:
    """Os quatro passos, na ordem em que fazem sentido."""
    alcance = frozenset(acoes)
    return [
        criar_task(contagens, alcance),
        conectar_ia(contagens, tem_conta),
        convidar_time(contagens, alcance),
        definir_marco(contagens, alcance),
    ]
