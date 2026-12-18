"""GET /primeiros-passos para um LEITOR de verdade, no projeto vazio.

Arquivo proprio de proposito: `banco_temporario` e por modulo, e este caso
precisa do projeto sem task nenhuma. O leitor nao recebe "crie uma task".
Sem `FALANGE_TESTE_DATABASE_URL`, pula.
"""

import asyncio

import pytest

from tests.test_fluxo_criterio_travado import URL_SERVIDOR, banco_temporario  # noqa: F401

pytestmark = pytest.mark.skipif(
    not URL_SERVIDOR,
    reason="defina FALANGE_TESTE_DATABASE_URL (perfil teste, porta 5435)",
)

TOKEN = "token-compartilhado-do-teste"

def test_leitor_recebe_o_time_ainda_nao_criou_tasks(banco_temporario, monkeypatch):  # noqa: F811
    """Um leitor de verdade (sessao aberta, JWT assinado) no projeto vazio."""
    import httpx
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from backend.config import settings
    from backend.db import get_session
    from backend.main import app
    from backend.models import Papel
    from backend.repositorio import usuarios as repo_usuarios
    from backend.seguranca import sessao as mod_sessao

    segredo = "s" * 40
    monkeypatch.setattr(settings, "api_token", TOKEN)
    monkeypatch.setattr(settings, "jwt_segredo", segredo)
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
            async with fabrica() as session:
                leitor = await repo_usuarios.criar(
                    session, {"email": "leitor@teste.dev", "nome": "Leitor Teste", "papel": Papel.leitor}
                )
                _bruto, hash_refresh = mod_sessao.gerar_refresh()
                aberta = await repo_usuarios.abrir_sessao(session, leitor.id, hash_refresh, mod_sessao.expira_em(1))
            jwt = mod_sessao.criar_access(leitor.id, aberta.id, "leitor", segredo, 15)

            transporte = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(transport=transporte, base_url="http://t") as api:
                r = await api.get("/primeiros-passos", headers={"Authorization": f"Bearer {jwt}"})
                assert r.status_code == 200, r.text
                passos = {p["id"]: p for p in r.json()["passos"]}

                criar = passos["criar_task"]
                assert criar["feito"] is False
                assert criar["texto"].startswith("O time ainda nao criou tasks")
                assert "Crie" not in criar["texto"]
                assert criar["acao"] is None
                # Leitor tem conta: o token e dele de gerar; o resto nao alcanca.
                assert passos["conectar_ia"]["acao"] == {"rotulo": "Conectar sua IA", "destino": "/time"}
                assert passos["convidar_time"]["acao"] is None
                assert passos["definir_marco"]["acao"] is None
        finally:
            app.dependency_overrides.clear()
            await engine.dispose()

    asyncio.run(fluxo())
