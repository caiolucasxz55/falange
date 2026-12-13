"""GET /campanha contra Postgres: o marco filtra, o grafo do projeto conta.

A conta da campanha esta em `test_campanha.py`, pura. Este prova a juncao:
rota, repositorio e montagem -- que `?marco_id=` pega so as tasks do marco,
que uma dependencia de FORA do marco ainda faz fortaleza, que os cinco
estados saem do banco de verdade, e que marco de outro projeto e 404.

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


def test_campanha_do_marco_com_os_cinco_estados(banco_temporario, monkeypatch):  # noqa: F811
    import httpx
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from backend.config import settings
    from backend.db import get_session
    from backend.main import app

    monkeypatch.setattr(settings, "api_token", TOKEN)
    monkeypatch.setattr(settings, "jwt_segredo", "j" * 40)
    monkeypatch.setattr(settings, "limite_por_minuto", 0)
    # Sem login: o token compartilhado sem a porta do MCP e o humano admin,
    # que pode criar marco e concluir sem evidencia (o sem_prova).
    monkeypatch.setattr(settings, "exigir_login", False)

    async def fluxo():
        engine = create_async_engine(banco_temporario)
        fabrica = async_sessionmaker(engine, expire_on_commit=False)

        async def sessao_do_teste():
            async with fabrica() as session:
                yield session

        app.dependency_overrides[get_session] = sessao_do_teste
        humano = {"Authorization": f"Bearer {TOKEN}"}
        try:
            transporte = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(
                transport=transporte, base_url="http://t", headers=humano
            ) as api:
                r = await api.post("/marcos", json={"nome": "Entrega da campanha"})
                assert r.status_code == 201, r.text
                marco = r.json()["id"]

                async def nova(titulo, bloco, estimativa="P", no_marco=True):
                    corpo = {
                        "titulo": titulo,
                        "bloco": bloco,
                        "estimativa": estimativa,
                        "criterios": [f"o caso {titulo} aparece no mapa da campanha"],
                    }
                    if no_marco:
                        corpo["marco_id"] = marco
                    r = await api.post("/tasks", json=corpo)
                    assert r.status_code == 201, r.text
                    return r.json()

                async def status(tid, novo):
                    r = await api.patch(f"/tasks/{tid}/status", json={"status": novo})
                    assert r.status_code == 200, r.text

                livre = await nova("livre", "frontend")
                combate = await nova("combate", "backend", "M")
                fortaleza = await nova("fortaleza", "infra")
                conquistada = await nova("conquistada", "seguranca", "G")
                sem_prova = await nova("sem prova", "seguranca", "PP")
                # De fora do marco: trava a fortaleza, e nao entra no mapa.
                de_fora = await nova("de fora", "infra", no_marco=False)

                await status(combate["id"], "em_andamento")
                r = await api.post(
                    f"/tasks/{fortaleza['id']}/dependencias",
                    json={"depende_de": de_fora["id"]},
                )
                assert r.status_code == 201, r.text
                r = await api.post(
                    f"/tasks/{conquistada['id']}/evidencias",
                    json={
                        "tipo": "teste",
                        "referencia": "tests/test_campanha_rota.py",
                        "criterio_ids": [c["id"] for c in conquistada["criterios"]],
                    },
                )
                assert r.status_code == 201, r.text
                await status(conquistada["id"], "em_andamento")
                await status(conquistada["id"], "concluida")
                await status(sem_prova["id"], "em_andamento")
                await status(sem_prova["id"], "concluida")  # humano, sem prova

                r = await api.get("/campanha", params={"marco_id": marco})
                assert r.status_code == 200, r.text
                mapa = r.json()

                regioes = {g["bloco"]: g for g in mapa["regioes"]}
                assert list(regioes) == ["frontend", "backend", "infra", "seguranca"]
                estados = {h["estado"] for g in mapa["regioes"] for h in g["hexagonos"]}
                assert estados == {"livre", "em_combate", "fortaleza", "conquistado", "sem_prova"}

                ids = {t["id"] for t in mapa["tasks"]}
                assert de_fora["id"] not in ids and livre["id"] in ids
                assert regioes["infra"]["contagem"]["fortaleza"] == 2  # a P travada
                # seguranca: G conquistada (8) e PP sem prova (1), nominal.
                assert regioes["seguranca"]["contagem"] == {
                    "livre": 0, "em_combate": 0, "fortaleza": 0, "conquistado": 8, "sem_prova": 1
                }
                assert regioes["seguranca"]["pct_conquistado"] == round(100 * 8 / 9, 1)
                assert mapa["marco"]["id"] == marco and "previsao" in mapa["marco"]
                # A dependencia de fora aparece como quem mais trava? Nao: ela
                # nao e da campanha. Quem trava e listado so se esta no mapa.
                assert regioes["infra"]["mais_travam"] == []

                # Sem marco: o projeto inteiro, com a de fora entrando livre.
                r = await api.get("/campanha")
                assert r.status_code == 200
                projeto = r.json()
                assert de_fora["id"] in {t["id"] for t in projeto["tasks"]}
                infra = next(g for g in projeto["regioes"] if g["bloco"] == "infra")
                assert [t["task_id"] for t in infra["mais_travam"]] == [de_fora["id"]]
                assert projeto["marco"] is None

                # Marco que nao existe (ou de outro projeto) e 404.
                r = await api.get("/campanha", params={"marco_id": marco + 999})
                assert r.status_code == 404
        finally:
            app.dependency_overrides.clear()
            await engine.dispose()

    asyncio.run(fluxo())


def test_frente_parada_conta_da_ultima_ida_para_em_andamento(banco_temporario, monkeypatch):  # noqa: F811
    """Os eventos de status dizem a retomada; `iniciada_em` so o 1o inicio.

    Duas tasks comecaram ha 30 dias. A "retomada" voltou para aberta e foi
    retomada agora: nao e frente parada, nem alerta de parada. A "esquecida"
    nunca saiu de em_andamento: e as duas coisas, com 30 dias.
    """
    import httpx
    from datetime import datetime, timedelta, timezone
    from sqlalchemy import update
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from backend.config import settings
    from backend.db import get_session
    from backend.main import app
    from backend.models import Evento, Task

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

                async def nova(titulo):
                    r = await api.post(
                        "/tasks",
                        json={
                            "titulo": titulo,
                            "bloco": "backend",
                            "estimativa": "P",
                            "criterios": [f"o caso {titulo} aparece no mapa da campanha"],
                        },
                    )
                    assert r.status_code == 201, r.text
                    return r.json()["id"]

                async def status(tid, novo):
                    r = await api.patch(f"/tasks/{tid}/status", json={"status": novo})
                    assert r.status_code == 200, r.text

                retomada = await nova("retomada")
                esquecida = await nova("esquecida")
                await status(retomada, "em_andamento")
                await status(esquecida, "em_andamento")

                # O passado: as duas comecaram ha 30 dias (task e evento).
                ha_30 = datetime.now(timezone.utc) - timedelta(days=30)
                async with fabrica() as session:
                    ids = [retomada, esquecida]
                    await session.execute(update(Task).where(Task.id.in_(ids)).values(iniciada_em=ha_30))
                    await session.execute(update(Evento).where(Evento.task_id.in_(ids)).values(criado_em=ha_30))
                    await session.commit()

                # A retomada volta para aberta e e retomada agora.
                await status(retomada, "aberta")
                await status(retomada, "em_andamento")

                r = await api.get("/campanha")
                assert r.status_code == 200, r.text
                backend = next(g for g in r.json()["regioes"] if g["bloco"] == "backend")
                paradas = {f["task_id"]: f["dias"] for f in backend["frentes_paradas"]}
                assert retomada not in paradas
                assert paradas.get(esquecida) == 30

                r = await api.get("/priorizacao")
                assert r.status_code == 200, r.text
                alertadas = {a["task_id"] for a in r.json()["alertas"] if a["tipo"] == "parada"}
                assert esquecida in alertadas and retomada not in alertadas
        finally:
            app.dependency_overrides.clear()
            await engine.dispose()

    asyncio.run(fluxo())
