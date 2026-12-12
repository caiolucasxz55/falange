"""Consultas e escritas dos criterios de aceite.

Criterio nasce com a task e e lido junto dela. Depois disso pode ser
acrescentado, editado ou removido um a um -- e, se a task ja comecou, cada
mudanca vira o evento `criterio_alterado_apos_inicio` (V3, Fase 0.2).

Quem decide SE pode mexer e a rota, pela matriz; o que muda e como se
registra, e aqui. A regra de julgamento esta em `dominio/criterios.py`.
"""

from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.dominio import criterios as dom
from backend.models import Criterio, Evento, Task, TipoEvento
from backend.repositorio import eventos


async def criar_para(
    session: AsyncSession, task_id: int, textos: list[str]
) -> None:
    """Grava a lista na ordem recebida. Nao commita: quem criou a task commita.

    A ordem e a da lista, nao a do id: e nela que a pessoa escreveu o
    checklist, e reordenar por id daria o mesmo resultado so por acidente.
    """
    for ordem, texto in enumerate(textos):
        session.add(Criterio(task_id=task_id, texto=texto, ordem=ordem))


async def por_task(
    session: AsyncSession, task_ids: list[int]
) -> dict[int, list[Criterio]]:
    """Os criterios das tasks pedidas, agrupados por task_id.

    Uma consulta para a lista inteira, nao uma por task: o board carrega
    dezenas de cards de uma vez, e `montar_tasks` seria N+1.
    """
    if not task_ids:
        return {}

    q = (
        select(Criterio)
        .where(Criterio.task_id.in_(task_ids))
        .order_by(Criterio.task_id, Criterio.ordem)
    )
    agrupados: dict[int, list[Criterio]] = {}
    for criterio in (await session.scalars(q)).all():
        agrupados.setdefault(criterio.task_id, []).append(criterio)
    return agrupados


async def buscar(
    session: AsyncSession, task_id: int, criterio_id: int
) -> Optional[Criterio]:
    """None tambem quando o criterio existe, mas e de OUTRA task."""
    criterio = await session.get(Criterio, criterio_id)
    return criterio if criterio is not None and criterio.task_id == task_id else None


async def contar(session: AsyncSession, task_id: int) -> int:
    q = select(func.count(Criterio.id)).where(Criterio.task_id == task_id)
    return int((await session.scalar(q)) or 0)


async def _registrar_mudanca(
    session: AsyncSession, task: Task, dados_evento: dict
) -> None:
    """O evento certo para a mudanca: travado ou nao.

    Antes do inicio e uma edicao da task como outra qualquer. Depois, e o
    evento proprio, com o antes e o depois -- e o que o card e o
    `verificar` mostram.
    """
    if task.criterios_travados_em is None:
        await eventos.registrar(
            session,
            task.projeto_id,
            TipoEvento.task_editada,
            task_id=task.id,
            dados={"campos": ["criterios"], "acao": dados_evento["acao"]},
        )
        return
    await eventos.registrar(
        session,
        task.projeto_id,
        TipoEvento.criterio_alterado_apos_inicio,
        task_id=task.id,
        dados=dados_evento,
    )


async def criar(session: AsyncSession, task: Task, texto: str) -> Criterio:
    """Acrescenta no fim da lista. Commita."""
    q = select(func.max(Criterio.ordem)).where(Criterio.task_id == task.id)
    ultima = await session.scalar(q)
    criterio = Criterio(
        task_id=task.id, texto=texto, ordem=0 if ultima is None else ultima + 1
    )
    session.add(criterio)
    await session.flush()
    await _registrar_mudanca(
        session,
        task,
        dom.dados_do_evento(dom.CRIADO, criterio.id, criterio.ordem, None, texto),
    )
    task.atualizada_em = func.now()
    await session.commit()
    # `atualizada_em` virou expressao SQL: sem o refresh, ler a task na
    # montagem da resposta dispararia lazy load fora do contexto async.
    await session.refresh(task)
    await session.refresh(criterio)
    return criterio


async def editar(
    session: AsyncSession, task: Task, criterio: Criterio, texto: str
) -> Criterio:
    """Troca o texto e SOLTA a prova: ela era do texto antigo.

    A evidencia continua existindo -- so deixa de cumprir este criterio.
    Texto igual nao e mudanca: sem evento e sem perder a prova.
    """
    if not dom.texto_mudou(criterio.texto, texto):
        return criterio

    tinha_prova = criterio.evidencia_id is not None
    antes = criterio.texto
    criterio.texto = texto
    criterio.evidencia_id = None
    criterio.cumprido_em = None
    await _registrar_mudanca(
        session,
        task,
        dom.dados_do_evento(
            dom.EDITADO, criterio.id, criterio.ordem, antes, texto, tinha_prova
        ),
    )
    task.atualizada_em = func.now()
    await session.commit()
    await session.refresh(task)
    await session.refresh(criterio)
    return criterio


async def remover(session: AsyncSession, task: Task, criterio: Criterio) -> None:
    """Remove. A ordem dos outros nao e refeita: buraco na ordem nao muda
    a leitura, e renumerar mexeria em linhas que ninguem pediu para mexer."""
    await _registrar_mudanca(
        session,
        task,
        dom.dados_do_evento(
            dom.REMOVIDO,
            criterio.id,
            criterio.ordem,
            criterio.texto,
            None,
            criterio.evidencia_id is not None,
        ),
    )
    await session.delete(criterio)
    task.atualizada_em = func.now()
    await session.commit()
    await session.refresh(task)


async def alteracoes_por_task(
    session: AsyncSession, task_ids: list[int]
) -> dict[int, list[Evento]]:
    """Os eventos `criterio_alterado_apos_inicio` das tasks pedidas.

    Uma consulta para a lista inteira, pela mesma razao de `por_task`.
    """
    if not task_ids:
        return {}
    q = (
        select(Evento)
        .where(
            Evento.task_id.in_(task_ids),
            Evento.tipo == TipoEvento.criterio_alterado_apos_inicio,
        )
        .order_by(Evento.criado_em, Evento.id)
    )
    agrupados: dict[int, list[Evento]] = {}
    for evento in (await session.scalars(q)).all():
        agrupados.setdefault(evento.task_id, []).append(evento)
    return agrupados
