"""Rota dos primeiros passos de um projeto: so leitura."""

from dataclasses import asdict

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from backend.db import get_session
from backend.dominio import primeiros_passos as dominio
from backend.models import Projeto
from backend.repositorio import marcos as repo_marcos
from backend.repositorio import tasks as repo_tasks
from backend.repositorio import tokens_mcp as repo_tokens
from backend.repositorio import usuarios as repo_usuarios
from backend.schemas.primeiros_passos import PrimeirosPassosOut
from backend.seguranca.dependencias import Chamador, obter_chamador, obter_projeto

rotas = APIRouter(tags=["primeiros-passos"])


@rotas.get("/primeiros-passos", response_model=PrimeirosPassosOut)
async def ver_primeiros_passos(
    chamador: Chamador = Depends(obter_chamador),
    projeto: Projeto = Depends(obter_projeto),
    session: AsyncSession = Depends(get_session),
):
    """Os quatro passos do projeto, com o feito de cada um, no alcance de quem pede.

    O feito vem dos dados (ha task, token vivo, time, marco); o texto e a acao
    de cada passo dependem do papel: o leitor nao recebe "crie uma task".
    """
    chamador.exigir("ler")
    contagens = dominio.Contagens(
        tasks=await repo_tasks.contar(session, projeto.id),
        tokens_mcp=await repo_tokens.contar_vivos(session, projeto.id),
        pessoas=await repo_usuarios.contar_pessoas_ativas(session),
        marcos=await repo_marcos.contar(session, projeto.id),
    )
    passos = dominio.passos(contagens, chamador.acoes(), tem_conta=chamador.usuario is not None)
    return PrimeirosPassosOut(
        passos=[asdict(p) for p in passos],
        feitos=sum(1 for p in passos if p.feito),
        total=len(passos),
    )
