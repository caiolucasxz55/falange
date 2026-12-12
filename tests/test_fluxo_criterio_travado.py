"""Fluxo dos criterios travados ao iniciar (V3, Fase 0.2), contra Postgres.

    task vai para em_andamento -> `criterios_travados_em` preenchido ->
    edicao pela IA leva 403 -> edicao por um dev passa e gera o evento

Os outros testes do projeto sao puros. Este nao pode ser: o que ele prova
mora na juncao de rota, repositorio, migration e enum do Postgres -- um
duble de sessao testaria o duble. Roda o app inteiro em processo (ASGI),
com middleware e dependencias de verdade, num banco TEMPORARIO criado e
apagado aqui dentro. Nada e escrito no banco que a URL aponta: ela so serve
para alcancar o servidor.

Sem `FALANGE_TESTE_DATABASE_URL` o teste e pulado. Para rodar, com o
perfil `teste` no ar (o `db-teste` publica a 5435):

    FALANGE_TESTE_DATABASE_URL=postgresql+asyncpg://falange:falange@127.0.0.1:5435/falange
"""

import asyncio
import os
import pathlib
import secrets
import subprocess
import sys

import pytest

URL_SERVIDOR = os.environ.get("FALANGE_TESTE_DATABASE_URL", "")

pytestmark = pytest.mark.skipif(
    not URL_SERVIDOR,
    reason="defina FALANGE_TESTE_DATABASE_URL (perfil teste, porta 5435)",
)

RAIZ = pathlib.Path(__file__).resolve().parent.parent

TOKEN_COMPARTILHADO = "token-compartilhado-do-teste"
SEGREDO_JWT = "j" * 40

CRITERIOS = [
    "o endpoint devolve 409 quando o ciclo fecha",
    "a mensagem de erro cita as duas tasks",
]


def _trocar_banco(url: str, nome: str) -> str:
    base, _, _ = url.rpartition("/")
    return f"{base}/{nome}"


async def _admin(url: str, sql: str) -> None:
    import asyncpg

    conexao = await asyncpg.connect(url.replace("postgresql+asyncpg://", "postgresql://"))
    try:
        await conexao.execute(sql)
    finally:
        await conexao.close()


@pytest.fixture(scope="module")
def banco_temporario():
    nome = f"falange_pytest_{secrets.token_hex(4)}"
    asyncio.run(_admin(URL_SERVIDOR, f'CREATE DATABASE "{nome}"'))
    url = _trocar_banco(URL_SERVIDOR, nome)
    try:
        subprocess.run(
            [sys.executable, "-m", "alembic", "upgrade", "head"],
            cwd=RAIZ,
            env={**os.environ, "DATABASE_URL": url},
            check=True,
            capture_output=True,
        )
        yield url
    finally:
        asyncio.run(_admin(URL_SERVIDOR, f'DROP DATABASE IF EXISTS "{nome}" WITH (FORCE)'))


def test_criterio_trava_no_inicio_e_so_humano_mexe_depois(banco_temporario, monkeypatch):
    import httpx
    from sqlalchemy import select
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from backend.config import settings
    from backend.db import get_session
    from backend.main import app
    from backend.models import Evento, Papel, TipoEvento
    from backend.repositorio import usuarios as repo_usuarios
    from backend.seguranca import sessao as mod_sessao

    monkeypatch.setattr(settings, "api_token", TOKEN_COMPARTILHADO)
    monkeypatch.setattr(settings, "jwt_segredo", SEGREDO_JWT)
    monkeypatch.setattr(settings, "limite_por_minuto", 0)
    monkeypatch.setattr(settings, "exigir_login", False)

    async def fluxo():
        engine = create_async_engine(banco_temporario)
        fabrica = async_sessionmaker(engine, expire_on_commit=False)

        async def sessao_do_teste():
            async with fabrica() as session:
                yield session

        app.dependency_overrides[get_session] = sessao_do_teste
        try:
            # Um dev de verdade, com sessao aberta e JWT assinado.
            async with fabrica() as session:
                dev = await repo_usuarios.criar(
                    session,
                    {"email": "dev@teste.dev", "nome": "Dev Teste", "papel": Papel.dev},
                )
                _bruto, hash_refresh = mod_sessao.gerar_refresh()
                aberta = await repo_usuarios.abrir_sessao(
                    session, dev.id, hash_refresh, mod_sessao.expira_em(1)
                )
            jwt_dev = mod_sessao.criar_access(dev.id, aberta.id, "dev", SEGREDO_JWT, 15)

            ia = {
                "Authorization": f"Bearer {TOKEN_COMPARTILHADO}",
                "X-Falange-Fonte": "mcp",
            }
            humano = {"Authorization": f"Bearer {jwt_dev}"}

            transporte = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(transport=transporte, base_url="http://t") as api:
                r = await api.post(
                    "/tasks",
                    headers=ia,
                    json={
                        "titulo": "Recusar ciclo de dependencia",
                        "estimativa": "P",
                        "bloco": "backend",
                        "criterios": CRITERIOS,
                    },
                )
                assert r.status_code == 201, r.text
                task = r.json()
                tid = task["id"]
                c1, c2 = (c["id"] for c in task["criterios"])
                assert task["criterios_travados_em"] is None

                # Antes do inicio: a IA ajusta o criterio livremente.
                r = await api.patch(
                    f"/tasks/{tid}/criterios/{c2}",
                    headers=ia,
                    json={"texto": "a mensagem de erro cita as duas tasks pelo id"},
                )
                assert r.status_code == 200, r.text
                assert r.json()["criterios_alterados_apos_inicio"] == []

                # 1. vai para em_andamento -> trava
                r = await api.patch(
                    f"/tasks/{tid}/status", headers=ia, json={"status": "em_andamento"}
                )
                assert r.status_code == 200, r.text
                travada_em = r.json()["criterios_travados_em"]
                assert travada_em is not None

                # Uma prova no criterio 1, para ver ela se soltar na edicao.
                r = await api.post(
                    f"/tasks/{tid}/evidencias",
                    headers=ia,
                    json={
                        "tipo": "manual",
                        "resumo": "conferido a mao no ambiente de teste",
                        "criterio_ids": [c1],
                    },
                )
                assert r.status_code == 201, r.text

                # 2. a IA leva 403 em criar, editar e remover
                tentativas = [
                    api.patch(
                        f"/tasks/{tid}/criterios/{c1}",
                        headers=ia,
                        json={"texto": "qualquer coisa mais frouxa que antes"},
                    ),
                    api.post(
                        f"/tasks/{tid}/criterios",
                        headers=ia,
                        json={"texto": "um criterio novo depois do inicio"},
                    ),
                    api.delete(f"/tasks/{tid}/criterios/{c2}", headers=ia),
                ]
                for tentativa in tentativas:
                    r = await tentativa
                    assert r.status_code == 403, r.text
                    assert "editar_criterio_travado" in r.json()["detail"]
                    assert "peca ao dev" in r.json()["detail"]

                # 3. o dev edita: passa, solta a prova e gera o evento
                novo = "o endpoint devolve 409 e nao grava a aresta"
                r = await api.patch(
                    f"/tasks/{tid}/criterios/{c1}", headers=humano, json={"texto": novo}
                )
                assert r.status_code == 200, r.text
                saida = r.json()
                criterio = next(c for c in saida["criterios"] if c["id"] == c1)
                assert criterio["texto"] == novo
                assert criterio["evidencia_id"] is None, "a prova era do texto antigo"

                [alteracao] = saida["criterios_alterados_apos_inicio"]
                assert alteracao["acao"] == "editado"
                assert alteracao["antes"] == CRITERIOS[0]
                assert alteracao["depois"] == novo
                assert alteracao["prova_desligada"] is True
                assert alteracao["autor_id"] == dev.id

                # Reabrir nao destrava.
                r = await api.patch(
                    f"/tasks/{tid}/status", headers=ia, json={"status": "aberta"}
                )
                assert r.json()["criterios_travados_em"] == travada_em
                r = await api.patch(
                    f"/tasks/{tid}/criterios/{c2}",
                    headers=ia,
                    json={"texto": "reaberta continua travada para a IA"},
                )
                assert r.status_code == 403

                # A lista tambem sai no GET da lista, nao so na resposta.
                r = await api.get("/tasks", headers=ia)
                [da_lista] = [t for t in r.json() if t["id"] == tid]
                assert len(da_lista["criterios_alterados_apos_inicio"]) == 1

            # O evento esta no banco, com o autor certo.
            async with fabrica() as session:
                eventos = (
                    await session.scalars(
                        select(Evento).where(
                            Evento.task_id == tid,
                            Evento.tipo == TipoEvento.criterio_alterado_apos_inicio,
                        )
                    )
                ).all()
            assert len(eventos) == 1
            assert eventos[0].autor_id == dev.id
            assert eventos[0].dados["antes"] == CRITERIOS[0]
        finally:
            app.dependency_overrides.pop(get_session, None)
            await engine.dispose()

    asyncio.run(fluxo())
