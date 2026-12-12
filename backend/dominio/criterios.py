"""Criterios de aceite depois que a task comeca. Modulo puro.

O criterio e o combinado de "como se sabe que acabou". Ate a task comecar,
ele e rascunho: quem descreve o trabalho ajusta a vontade. Na primeira ida
para em_andamento ele TRAVA (`task.criterios_travados_em`), e dali em
diante mexer nele e outra coisa -- e mudar a regra com o jogo andando.

Isso nao fica proibido, porque as vezes o combinado estava errado mesmo.
Fica caro e visivel:

- exige `editar_criterio_travado`, que e de admin, lead e dev, e nunca da
  IA. A IA e quem mais ganha afrouxando o criterio que ela mesma vai ter
  de provar; deixar a mudanca com ela faria a prova virar opcional.
- gera o evento `criterio_alterado_apos_inicio`, com o antes e o depois,
  que o `verificar` cita no veredito e o card mostra.
"""

from typing import Any, Iterable, Optional

ACAO_LIVRE = "editar_task"
ACAO_TRAVADA = "editar_criterio_travado"

# Valores de `acao` no evento.
CRIADO = "criado"
EDITADO = "editado"
REMOVIDO = "removido"


def _texto(valor: Any) -> Any:
    return getattr(valor, "value", valor)


def deve_travar(travados_em: Any, novo_status: Any) -> bool:
    """Esta mudanca de status trava os criterios agora?

    So a PRIMEIRA ida para em_andamento. Reabrir nao destrava, e concluir
    direto de aberta nao trava: sem inicio nao houve combinado em uso.
    """
    return travados_em is None and _texto(novo_status) == "em_andamento"


def acoes_exigidas(travados_em: Any) -> list[str]:
    """O que o chamador precisa alcancar para mexer num criterio."""
    if travados_em is None:
        return [ACAO_LIVRE]
    return [ACAO_LIVRE, ACAO_TRAVADA]


def recusa_ao_criar(quantos: int, maximo: int) -> Optional[str]:
    if quantos >= maximo:
        return (
            f"a task ja tem {quantos} criterios (maximo {maximo}): uma task "
            "que precisa de mais e duas tasks"
        )
    return None


def recusa_ao_remover(quantos: int, minimo: int) -> Optional[str]:
    """Remover o ultimo criterio e recusado.

    Task sem criterio nao tem o que provar, e a IA nao a conclui nunca --
    tirar o ultimo seria trocar um combinado ruim por nenhum. O caminho e
    editar o texto.
    """
    if quantos <= minimo:
        return (
            f"a task ficaria com menos de {minimo} criterio: edite o texto "
            "em vez de remover"
        )
    return None


def texto_mudou(antes: str, depois: str) -> bool:
    return (antes or "").strip() != (depois or "").strip()


def dados_do_evento(
    acao: str,
    criterio_id: int,
    ordem: Optional[int],
    antes: Optional[str],
    depois: Optional[str],
    tinha_prova: bool = False,
) -> dict:
    """O `dados` do evento `criterio_alterado_apos_inicio`.

    `antes` e nulo na criacao; `depois`, na remocao. `prova_desligada` diz
    se o criterio estava cumprido e deixou de estar -- editar o texto solta
    a prova, porque ela era do texto antigo.
    """
    return {
        "acao": acao,
        "criterio_id": criterio_id,
        "ordem": ordem,
        "antes": antes,
        "depois": depois,
        "prova_desligada": bool(tinha_prova) and acao != CRIADO,
    }


def _campo(item: Any, nome: str) -> Any:
    if isinstance(item, dict):
        return item.get(nome)
    return getattr(item, nome, None)


def alteracoes(eventos: Iterable[Any]) -> list[dict]:
    """Os eventos de criterio de uma task, como a TaskOut os mostra.

    Em ordem cronologica: e assim que o `verificar` conta a historia.
    """
    saida = []
    for evento in eventos:
        dados = _campo(evento, "dados") or {}
        saida.append(
            {
                "criterio_id": dados.get("criterio_id"),
                "acao": dados.get("acao"),
                "antes": dados.get("antes"),
                "depois": dados.get("depois"),
                "prova_desligada": bool(dados.get("prova_desligada")),
                "autor_id": _campo(evento, "autor_id"),
                "em": _campo(evento, "criado_em"),
            }
        )
    # Sem data vai para o fim; `0` so para dois nulos nao se compararem.
    saida.sort(key=lambda a: (a["em"] is None, a["em"] if a["em"] is not None else 0))
    return saida
