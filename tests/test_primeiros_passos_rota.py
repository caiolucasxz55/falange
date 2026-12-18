"""GET /primeiros-passos contra Postgres: o feito vem do dado de verdade.

A regra esta em `test_primeiros_passos.py`, pura. Este prova a juncao: que
a rota conta tasks e marcos do PROJETO no banco, e que cada passo vira
feito quando o dado aparece. Banco TEMPORARIO, como
`test_fluxo_criterio_travado.py`. Sem `FALANGE_TESTE_DATABASE_URL`, pula.
"""

import asyncio

import pytest

from tests.test_fluxo_criterio_travado import URL_SERVIDOR, banco_temporario  # noqa: F401

pytestmark = pytest.mark.skipif(
    not URL_SERVIDOR,
    reason="defina FALANGE_TESTE_DATABASE_URL (perfil teste, porta 5435)",
)

TOKEN = "token-compartilhado-do-teste"


def test_passos_ficam_feitos_quando_o_dado_existe(banco_temporario, monkeypatch):  # noqa: F811
    import httpx
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from backend.config import settings
    from backend.db import get_session
    from backend.main import app

    monkeypatch.setattr(settings, "api_token", TOKEN)
    monkeypatch.setattr(settings, "jwt_segredo", "j" * 40)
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
            transporte = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(
                transport=transporte, base_url="http://t", headers={"Authorization": f"Bearer {TOKEN}"}
            ) as api:

                async def feitos():
                    r = await api.get("/primeiros-passos")
                    assert r.status_code == 200, r.text
                    corpo = r.json()
                    assert corpo["total"] == 4
                    return {p["id"]: p["feito"] for p in corpo["passos"]}

                antes = await feitos()
                assert antes == {"criar_task": False, "conectar_ia": False, "convidar_time": False, "definir_marco": False}
                # Quem cria task (aqui, o admin sem login) recebe o convite e a gaveta.
                r = await api.get("/primeiros-passos")
                criar = next(p for p in r.json()["passos"] if p["id"] == "criar_task")
                assert criar["acao"] == {"rotulo": "Criar task", "destino": "nova-task"}

                r = await api.post(
                    "/tasks",
                    json={"titulo": "A primeira task do projeto", "estimativa": "P", "bloco": "backend",
                          "criterios": ["a task aparece no board do projeto"]},
                )
                assert r.status_code == 201, r.text
                assert (await feitos())["criar_task"] is True

                r = await api.post("/marcos", json={"nome": "Primeira entrega"})
                assert r.status_code == 201, r.text
                depois = await feitos()
                assert depois["definir_marco"] is True
                # Sem login nao ha token nem time: seguem por fazer.
                assert depois["conectar_ia"] is False and depois["convidar_time"] is False
        finally:
            app.dependency_overrides.clear()
            await engine.dispose()

    asyncio.run(fluxo())

