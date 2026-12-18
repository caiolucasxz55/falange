"""GET /tasks?responsavel= contra Postgres: o filtro ignora caixa e espaco.

O vinculo da task com a conta (`usuarios.buscar_por_nome`) ja ignora caixa
e espaco nas pontas; o filtro tem de fazer o mesmo, senao o chip "Minhas"
da tela (?responsavel=<meu nome>) perde a task gravada como "caio" que esta
ligada a conta "Caio".

Roda o app em processo (ASGI) num banco TEMPORARIO, como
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


def test_filtro_de_responsavel_ignora_caixa_e_espaco(banco_temporario, monkeypatch):  # noqa: F811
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
                ids = {}
                for titulo, responsavel in [("da caio", "caio"), ("da Caio", "Caio"), ("da ana", "Ana")]:
                    r = await api.post(
                        "/tasks",
                        json={
                            "titulo": f"Task {titulo}",
                            "estimativa": "P",
                            "bloco": "backend",
                            "responsavel": responsavel,
                            "criterios": ["a task aparece no filtro do responsavel certo"],
                        },
                    )
                    assert r.status_code == 201, r.text
                    ids[titulo] = r.json()["id"]

                r = await api.get("/tasks", params={"responsavel": "CAIO"})
                assert r.status_code == 200, r.text
                assert sorted(t["id"] for t in r.json()) == sorted([ids["da caio"], ids["da Caio"]])

                r = await api.get("/tasks", params={"responsavel": "  ana "})
                assert [t["id"] for t in r.json()] == [ids["da ana"]]

                r = await api.get("/tasks", params={"responsavel": "ninguem"})
                assert r.json() == []
        finally:
            app.dependency_overrides.clear()
            await engine.dispose()

    asyncio.run(fluxo())
