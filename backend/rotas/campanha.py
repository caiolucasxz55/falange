"""Rota do war room: a campanha como mapa.

So le. A conta mora em `dominio/campanha.py`; aqui a rota busca as tasks,
monta o que o grafo deriva (bloqueada, travando, sem evidencia) e entrega.
Nenhuma tabela nova: tudo sai de task, dependencia, criterio e marco.
"""

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from backend.db import get_session
from backend.dominio import campanha as dom_campanha
from backend.dominio import previsao as dom_previsao
from backend.dominio.calibracao import calibrar
from backend.models import Projeto, Status
from backend.repositorio import criterios as repo_criterios
from backend.repositorio import dependencias as repo_deps
from backend.repositorio import eventos as repo_eventos
from backend.repositorio import marcos as repo_marcos
from backend.repositorio import tasks as repo_tasks
from backend.rotas.montagem import montar_tasks
from backend.schemas import TaskOut
from backend.seguranca.dependencias import Chamador, obter_chamador, obter_projeto

rotas = APIRouter(tags=["campanha"])


@rotas.get("/campanha")
async def campanha(
    marco_id: Optional[int] = Query(None, ge=1),
    chamador: Chamador = Depends(obter_chamador),
    projeto: Projeto = Depends(obter_projeto),
    session: AsyncSession = Depends(get_session),
):
    """O mapa da campanha: as tasks do marco, ou do projeto sem marco.

    A calibracao e a do projeto inteiro, nao so da campanha: o tamanho de
    uma classe e o que ela vale para este time, e um marco pequeno nao tem
    amostra para medir isso sozinho.
    """
    chamador.exigir("ler")

    marco = None
    if marco_id is not None:
        marco = await repo_marcos.buscar(session, projeto.id, marco_id)
        if marco is None:
            raise HTTPException(404, f"marco {marco_id} nao encontrado")

    todas = await repo_tasks.listar(session, projeto.id)
    da_campanha = [t for t in todas if marco is None or t.marco_id == marco.id]

    # O grafo e o do projeto: uma task do marco pode estar travada por outra
    # de fora dele, e isso tambem e fortaleza.
    arestas = await repo_deps.listar_arestas(session, projeto.id)
    concluidas = await repo_deps.concluidas(session, projeto.id)
    criterios = await repo_criterios.por_task(session, [t.id for t in da_campanha])
    montadas = montar_tasks(da_campanha, arestas, concluidas, criterios)
    calibracao = calibrar(
        [TaskOut.model_validate(t).model_dump() for t in todas if t.status == Status.concluida]
    )

    saida = dom_campanha.montar(
        [t.model_dump() for t in montadas],
        calibracao,
        datetime.now(timezone.utc),
        concluidas,
        await repo_eventos.retomadas(
            session, projeto.id, [t.id for t in da_campanha if t.status == Status.em_andamento]
        ),
    )
    saida["marco"] = (
        None
        if marco is None
        else {
            "id": marco.id,
            "nome": marco.nome,
            "data_alvo": marco.data_alvo,
            "fechado_em": marco.fechado_em,
            # A previsao da fase G1, a mesma da tela de evolucao: o war room
            # nao faz uma conta de prazo propria que poderia divergir.
            "previsao": dom_previsao.prever(
                {"nome": marco.nome, "data_alvo": marco.data_alvo, "fechado_em": marco.fechado_em},
                [t.model_dump() for t in montadas],
                calibracao,
            ),
        }
    )
    return saida
