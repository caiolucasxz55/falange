"""Contratos de entrada e saida da task."""

from datetime import datetime
from typing import Optional

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

# `MIN_CRITERIOS` nao e importado de proposito: aqui a lista vazia e
# aceita, para nenhum cliente antigo parar de criar task. O minimo de 1 e
# exigido por quem escreve: o lint da pre-task, no MCP, e o formulario
# Nova task, na tela.
from backend.models.criterio import (
    MAX_CRITERIOS,
    MAX_TEXTO_CRITERIO,
    MIN_TEXTO_CRITERIO,
)
from backend.models.enums import Bloco, Estimativa, Origem, Prioridade, Status
from backend.schemas.limites import MAX_DESCRICAO, recusar_nulos
from backend.schemas.texto import NomeOpcional


class CriterioOut(BaseModel):
    """Um item do checklist de aceite da task."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    texto: str
    ordem: int
    # A prova. Nulo = nao verificado. Quem liga e `registrar_evidencia`;
    # a tela nao marca criterio, ela mostra o que foi provado.
    evidencia_id: Optional[int] = None
    cumprido_em: Optional[datetime] = None


class AlteracaoCriterioOut(BaseModel):
    """Uma mudanca de criterio feita depois que a task comecou.

    Sai do evento `criterio_alterado_apos_inicio`. `antes` e nulo na
    criacao; `depois`, na remocao.
    """

    criterio_id: Optional[int] = None
    acao: str
    antes: Optional[str] = None
    depois: Optional[str] = None
    # O criterio estava provado e a edicao soltou a prova.
    prova_desligada: bool = False
    autor_id: Optional[int] = None
    em: Optional[datetime] = None


def _texto_de_criterio(bruto: str) -> str:
    """Apara e confere o tamanho. Mesma regra da lista em `TaskNova`."""
    texto = (bruto or "").strip()
    if not MIN_TEXTO_CRITERIO <= len(texto) <= MAX_TEXTO_CRITERIO:
        raise ValueError(
            f"criterio com {len(texto)} chars; use de "
            f"{MIN_TEXTO_CRITERIO} a {MAX_TEXTO_CRITERIO}: '{texto[:40]}'"
        )
    return texto


class CriterioTexto(BaseModel):
    """Corpo de criar e de editar um criterio: so o texto."""

    texto: str

    @field_validator("texto")
    @classmethod
    def _apresentavel(cls, bruto: str) -> str:
        return _texto_de_criterio(bruto)


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    titulo: str
    descricao: str
    estimativa: Estimativa
    bloco: Bloco
    responsavel: Optional[str] = None
    # O id e o fato; o texto acima e o rotulo de quem nao tem conta.
    responsavel_id: Optional[int] = None
    autor_id: Optional[int] = None

    # Do grafo de dependencias, nao de coluna. `bloqueada` e DERIVADA de ter
    # dependencia nao concluida: nao ha estado para ficar desatualizado.
    depende_de: list[int] = Field(default_factory=list)
    travando: list[int] = Field(default_factory=list)
    # Dos que estao em `travando`, quem ainda espera: sem os concluidos, e
    # vazio se esta task ja acabou. E o "travando N" do card.
    esperando: list[int] = Field(default_factory=list)
    bloqueada: bool = False

    # Como se sabe que a task acabou. Vazia nas tasks antigas em que a
    # migration 0010 nao achou a linha "Criterio de aceite:" na descricao.
    criterios: list[CriterioOut] = Field(default_factory=list)

    # A entrega de que esta task faz parte, se faz de alguma.
    marco_id: Optional[int] = None

    # Derivado: algum criterio ficou sem prova (ou nao ha criterio nenhum).
    #
    # So interessa em task concluida, e ai e o preco da regra: o humano
    # fecha sem evidencia, e isso aparece. Nao e acusacao -- e a diferenca
    # entre "ninguem conferiu" e "ninguem sabe se alguem conferiu".
    concluida_sem_evidencia: bool = False

    status: Status
    prioridade: Prioridade
    criada_em: datetime
    atualizada_em: datetime
    iniciada_em: Optional[datetime] = None
    concluida_em: Optional[datetime] = None
    # Quando os criterios travaram: a primeira ida para em_andamento.
    criterios_travados_em: Optional[datetime] = None
    # O que mudou nos criterios DEPOIS disso, em ordem cronologica. O card
    # avisa quando nao esta vazia; o `verificar` cita cada item.
    criterios_alterados_apos_inicio: list[AlteracaoCriterioOut] = Field(
        default_factory=list
    )
    origem: Origem


class TaskNova(BaseModel):
    titulo: str = Field(min_length=1, max_length=120)
    descricao: str = Field(default="", max_length=MAX_DESCRICAO)
    estimativa: Estimativa
    bloco: Bloco
    prioridade: Prioridade = Prioridade.media
    responsavel: NomeOpcional = None
    # `origem` NAO entra aqui: e derivada do header X-Falange-Fonte pelo
    # backend. Deixar o cliente declarar quem escreveu a task permitiria
    # forjar autoria da IA e envenenar a calibracao e o perfil.

    # De 1 a 5 criterios, 10 a 200 chars cada. O limite estrutural e aqui; se
    # o criterio e observavel ou so uma promessa e julgamento do lint da
    # pre-task, no MCP -- a API nao deve reprovar o texto de um humano na
    # tela por heuristica de prosa.
    #
    # O default vazio e por compatibilidade: exigir aqui derrubaria a
    # criacao de qualquer cliente que ainda nao manda criterio. A Nova task
    # da tela ja exige ao menos 1 do lado dela.
    criterios: list[str] = Field(
        default_factory=list,
        max_length=MAX_CRITERIOS,
    )

    # Em que entrega esta task entra. Nao tem permissao propria, e e
    # tratado como `bloco`: dizer de qual entrega a task faz parte e
    # TRANSCREVER o pedido ("essa e da entrega de novembro"), nao decidir
    # a entrega. Criar o marco, isso sim e de admin ou lead.
    marco_id: Optional[int] = None

    @field_validator("criterios")
    @classmethod
    def _criterios_apresentaveis(cls, bruta: list[str]) -> list[str]:
        """Apara, descarta vazio e confere o tamanho de cada um.

        Aparar antes de medir e o que evita um criterio de espacos passar
        pelo minimo de 10 chars.
        """
        limpos = [c.strip() for c in bruta]
        limpos = [_texto_de_criterio(c) for c in limpos if c]
        if len(limpos) > MAX_CRITERIOS:
            raise ValueError(f"no maximo {MAX_CRITERIOS} criterios por task")
        return limpos


class TaskEdicao(BaseModel):
    """Edicao parcial: so os campos enviados sao alterados."""

    titulo: Optional[str] = Field(default=None, min_length=1, max_length=120)
    descricao: Optional[str] = Field(default=None, max_length=MAX_DESCRICAO)
    estimativa: Optional[Estimativa] = None
    bloco: Optional[Bloco] = None
    prioridade: Optional[Prioridade] = None
    # Aparado, e vazio virando None: e assim que a tela e o MCP
    # removem o responsavel, com uma representacao so no banco.
    responsavel: NomeOpcional = None

    # Tirar a task do marco e `marco_id: null`, operacao legitima.
    marco_id: Optional[int] = None

    # `responsavel` e `marco_id` ficam de fora: null neles significa
    # REMOVER, nao "campo ausente".
    _sem_nulos = model_validator(mode="before")(
        recusar_nulos("titulo", "descricao", "estimativa", "bloco", "prioridade")
    )


class DependenciaNova(BaseModel):
    """Uma aresta: esta task nao anda enquanto `depende_de` nao terminar."""

    depende_de: int


class MudancaStatus(BaseModel):
    status: Status


class Carga(BaseModel):
    escopo: str
    alvo: Optional[str]
    tasks_abertas: int
    limite: int
    sobrecarregado: bool
