"""Instancia estavel do Falange: o backlog real, longe do desenvolvimento.

    python scripts/estavel.py atualizar <tag>
    python scripts/estavel.py backup
    python scripts/estavel.py restaurar <arquivo>
    python scripts/estavel.py status

A estavel e o MESMO docker-compose.yml, subido com outro nome de projeto
(`-p falange-estavel`) e outro env-file (`.env.estavel`): containers, rede,
volume e portas proprios. Derrubar a stack de desenvolvimento nao a toca.

Cada versao roda a partir de um worktree da tag em `.estavel/<tag>` (fora
do git): o codigo da estavel e o da tag, nunca o da copia de trabalho. E o
motivo de a estavel existir -- o backlog real nao pode rodar o que esta
sendo escrito agora.

## atualizar, e o que acontece quando falha

1. worktree da tag;
2. backup do banco (se a estavel ja estiver no ar);
3. build das imagens da tag nova -- a versao antiga segue no ar;
4. para backend, mcp e tela, e roda as migrations da tag nova;
5. sobe tudo e espera o /health e a tela responderem.

Se a migration falhar, o backup do passo 2 e restaurado e a tag ANTERIOR
volta a subir. O banco nunca fica no meio do caminho entre duas versoes.

Python puro e `subprocess` com lista de argumentos: roda no Windows sem
bash, e nada vindo da linha de comando passa por shell.
"""

import argparse
import json
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path
from typing import Optional

RAIZ = Path(__file__).resolve().parent.parent
PROJETO = "falange-estavel"
ENV_FILE = RAIZ / ".env.estavel"
PASTA_TAGS = RAIZ / ".estavel"
ESTADO = PASTA_TAGS / "estado.json"
BACKUPS = RAIZ / "backups"
MANTER_BACKUPS = 10

# Os servicos que falam com o banco. O `db` fica de fora: ele e o que se
# preserva.
APLICACAO = ("backend", "mcp", "frontend")

USUARIO_DB = "falange"
NOME_DB = "falange"

PORTAS_PADRAO = {
    "PORTA_DB": "5436",
    "PORTA_BACKEND": "8020",
    "PORTA_MCP": "8775",
    "PORTA_FRONTEND": "3020",
}

ESPERA_SEGUNDOS = 180


class Falha(Exception):
    """Erro que encerra o comando com mensagem, sem traceback."""


def dizer(texto: str) -> None:
    print(f"[estavel] {texto}", flush=True)


# ---------------------------------------------------------------------------
# configuracao e estado
# ---------------------------------------------------------------------------


def ler_env() -> dict[str, str]:
    if not ENV_FILE.exists():
        raise Falha(
            f"{ENV_FILE.name} nao existe: copie .env.estavel.example e "
            "preencha os segredos"
        )
    valores: dict[str, str] = {}
    for linha in ENV_FILE.read_text(encoding="utf-8").splitlines():
        linha = linha.strip()
        if not linha or linha.startswith("#") or "=" not in linha:
            continue
        chave, _, valor = linha.partition("=")
        valores[chave.strip()] = valor.strip()
    return valores


def portas() -> dict[str, str]:
    env = ler_env()
    return {chave: env.get(chave) or padrao for chave, padrao in PORTAS_PADRAO.items()}


def ler_estado() -> dict:
    if not ESTADO.exists():
        return {}
    return json.loads(ESTADO.read_text(encoding="utf-8"))


def gravar_estado(estado: dict) -> None:
    PASTA_TAGS.mkdir(exist_ok=True)
    ESTADO.write_text(json.dumps(estado, indent=2) + "\n", encoding="utf-8")


# ---------------------------------------------------------------------------
# git e docker
# ---------------------------------------------------------------------------


def rodar(
    comando: list[str], conferir: bool = True, **kw
) -> subprocess.CompletedProcess:
    resultado = subprocess.run(comando, cwd=kw.pop("cwd", RAIZ), **kw)
    if conferir and resultado.returncode != 0:
        raise Falha(f"falhou ({resultado.returncode}): {' '.join(comando[:6])} ...")
    return resultado


def validar_tag(tag: str) -> str:
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", tag or ""):
        raise Falha(f"tag '{tag}' com caracteres nao aceitos")
    saida = rodar(
        ["git", "rev-parse", "--verify", "--quiet", f"refs/tags/{tag}^{{commit}}"],
        conferir=False,
        capture_output=True,
        text=True,
    )
    if saida.returncode != 0:
        raise Falha(f"a tag '{tag}' nao existe neste repositorio")
    return saida.stdout.strip()


def pasta_da_tag(tag: str) -> Path:
    return PASTA_TAGS / tag


def garantir_worktree(tag: str, commit: str) -> Path:
    """O worktree da tag, criado na primeira vez e conferido nas outras."""
    pasta = pasta_da_tag(tag)
    if pasta.exists():
        atual = rodar(
            ["git", "-C", str(pasta), "rev-parse", "HEAD"],
            capture_output=True,
            text=True,
        ).stdout.strip()
        if atual != commit:
            raise Falha(
                f"{pasta} existe mas esta em {atual[:8]}, e a tag aponta para "
                f"{commit[:8]}: remova com `git worktree remove {pasta}`"
            )
        return pasta
    PASTA_TAGS.mkdir(exist_ok=True)
    dizer(f"worktree da tag {tag} em {pasta.relative_to(RAIZ)}")
    rodar(["git", "worktree", "add", "--detach", str(pasta), tag])
    return pasta


def compose(tag: str, *argumentos: str) -> list[str]:
    """O comando do compose da estavel, com o arquivo da TAG.

    O diretorio do projeto e o do arquivo, entao o build usa o codigo da
    tag. O `--env-file` e absoluto: o da raiz, com os segredos.
    """
    arquivo = pasta_da_tag(tag) / "docker-compose.yml"
    if not arquivo.exists():
        raise Falha(f"sem docker-compose.yml no worktree da tag {tag}")
    return [
        "docker", "compose",
        "-p", PROJETO,
        "--env-file", str(ENV_FILE),
        "-f", str(arquivo),
        "--profile", "tela",
        *argumentos,
    ]


def banco_no_ar(tag: str) -> bool:
    saida = rodar(
        compose(tag, "ps", "--status", "running", "-q", "db"),
        conferir=False,
        capture_output=True,
        text=True,
    )
    return saida.returncode == 0 and bool(saida.stdout.strip())


def esperar_no_ar() -> None:
    """Espera o /health do backend e a tela responderem."""
    p = portas()
    alvos = {
        "backend": f"http://127.0.0.1:{p['PORTA_BACKEND']}/health",
        "tela": f"http://127.0.0.1:{p['PORTA_FRONTEND']}/",
    }
    limite = time.monotonic() + ESPERA_SEGUNDOS
    pendentes = dict(alvos)
    while pendentes and time.monotonic() < limite:
        for nome, url in list(pendentes.items()):
            try:
                with urllib.request.urlopen(url, timeout=3) as resposta:
                    if resposta.status < 500:
                        dizer(f"{nome} respondeu em {url}")
                        del pendentes[nome]
            except (urllib.error.URLError, OSError):
                pass
        if pendentes:
            time.sleep(2)
    if pendentes:
        raise Falha(f"nao responderam em {ESPERA_SEGUNDOS}s: {', '.join(pendentes)}")


# ---------------------------------------------------------------------------
# comandos
# ---------------------------------------------------------------------------


def backup(tag: Optional[str] = None) -> Path:
    """pg_dump -Fc do banco da estavel em backups/, mantendo os 10 ultimos."""
    tag = tag or ler_estado().get("tag")
    if not tag:
        raise Falha("nenhuma tag em uso: rode `atualizar <tag>` primeiro")
    if not banco_no_ar(tag):
        raise Falha("o banco da estavel nao esta no ar")

    BACKUPS.mkdir(exist_ok=True)
    carimbo = datetime.now().strftime("%Y%m%d-%H%M%S")
    destino = BACKUPS / f"{PROJETO}_{carimbo}_{tag}.dump"
    with destino.open("wb") as arquivo:
        resultado = rodar(
            compose(
                tag, "exec", "-T", "db",
                "pg_dump", "-U", USUARIO_DB, "-d", NOME_DB, "-Fc",
            ),
            conferir=False,
            stdout=arquivo,
        )
    if resultado.returncode != 0 or destino.stat().st_size == 0:
        destino.unlink(missing_ok=True)
        raise Falha("pg_dump falhou: nenhum backup foi gravado")
    dizer(f"backup: {destino.relative_to(RAIZ)} ({destino.stat().st_size} bytes)")

    antigos = sorted(BACKUPS.glob(f"{PROJETO}_*.dump"))[:-MANTER_BACKUPS]
    for velho in antigos:
        velho.unlink()
        dizer(f"backup antigo removido: {velho.name}")
    return destino


def restaurar(arquivo: Path, tag: Optional[str] = None, subir: bool = True) -> None:
    """Troca o banco inteiro pelo do backup.

    Recria o banco em vez de `pg_restore --clean`: com enum e FK, limpar
    objeto por objeto falha na ordem errada. Banco novo, restore nele, e nao
    sobra nada da versao que falhou.
    """
    tag = tag or ler_estado().get("tag")
    if not tag:
        raise Falha("nenhuma tag em uso para restaurar")
    arquivo = Path(arquivo).resolve()
    if not arquivo.is_file():
        raise Falha(f"backup nao encontrado: {arquivo}")

    dizer(f"restaurando {arquivo.name} na tag {tag}")
    rodar(compose(tag, "up", "-d", "--wait", "db"))
    rodar(compose(tag, "stop", *APLICACAO), conferir=False)
    rodar(
        compose(
            tag, "exec", "-T", "db",
            "psql", "-U", USUARIO_DB, "-d", "postgres", "-v", "ON_ERROR_STOP=1",
            "-c", f"DROP DATABASE IF EXISTS {NOME_DB} WITH (FORCE)",
            "-c", f"CREATE DATABASE {NOME_DB} OWNER {USUARIO_DB}",
        )
    )
    with arquivo.open("rb") as entrada:
        rodar(
            compose(
                tag, "exec", "-T", "db",
                "pg_restore", "-U", USUARIO_DB, "-d", NOME_DB,
                "--no-owner", "--exit-on-error",
            ),
            stdin=entrada,
        )
    dizer("banco restaurado")
    if subir:
        rodar(compose(tag, "up", "-d", "--build", "--remove-orphans"))
        esperar_no_ar()


def atualizar(tag: str) -> None:
    ler_env()  # falha cedo se o .env.estavel nao existe
    commit = validar_tag(tag)
    estado = ler_estado()
    anterior = estado.get("tag")

    garantir_worktree(tag, commit)
    if anterior and anterior != tag:
        # O worktree da anterior e o caminho de volta: tem de existir.
        garantir_worktree(anterior, validar_tag(anterior))

    feito = backup(anterior) if anterior and banco_no_ar(anterior) else None
    if feito is None:
        dizer("sem estavel no ar: primeira subida, sem backup")

    dizer(f"build da tag {tag} (a versao em uso segue no ar)")
    rodar(compose(tag, "build"))

    rodar(compose(tag, "up", "-d", "--wait", "db"))
    if anterior:
        # Sem conferir: uma tag antiga pode nao ter um dos servicos.
        rodar(compose(anterior, "stop", *APLICACAO), conferir=False)

    dizer(f"migrations da tag {tag}")
    migrou = rodar(compose(tag, "run", "--rm", "migrate"), conferir=False)
    if migrou.returncode != 0:
        if feito is None or not anterior:
            raise Falha(
                "a migration falhou na primeira subida: nao ha backup nem "
                "versao anterior para voltar. O banco ficou como a migration "
                "deixou; corrija a tag e rode de novo"
            )
        dizer("a migration FALHOU: restaurando o backup e voltando para a tag anterior")
        restaurar(feito, tag=anterior, subir=True)
        raise Falha(
            f"migration da tag {tag} falhou. Restaurado {feito.name}; a estavel "
            f"voltou para {anterior}"
        )

    rodar(compose(tag, "up", "-d", "--remove-orphans"))
    esperar_no_ar()
    gravar_estado(
        {
            "tag": tag,
            "commit": commit,
            "anterior": anterior,
            "atualizado_em": datetime.now().isoformat(timespec="seconds"),
        }
    )
    dizer(f"estavel em {tag}")


def status() -> None:
    estado = ler_estado()
    tag = estado.get("tag")
    print(f"tag em uso : {tag or '(nenhuma)'}")
    if tag:
        print(f"commit     : {estado.get('commit', '')[:12]}")
        print(f"anterior   : {estado.get('anterior') or '-'}")
        print(f"atualizada : {estado.get('atualizado_em', '-')}")
    p = portas()
    print(
        "portas     : db {PORTA_DB}, backend {PORTA_BACKEND}, mcp {PORTA_MCP}, "
        "tela {PORTA_FRONTEND}".format(**p)
    )
    backups = sorted(BACKUPS.glob(f"{PROJETO}_*.dump")) if BACKUPS.exists() else []
    if backups:
        ultimo = backups[-1]
        print(f"ultimo bkp : {ultimo.relative_to(RAIZ)} ({ultimo.stat().st_size} bytes)")
    else:
        print("ultimo bkp : (nenhum)")
    if tag and pasta_da_tag(tag).exists():
        # flush antes: o `ps` escreve direto no terminal e passaria na frente.
        print(flush=True)
        rodar(compose(tag, "ps"), conferir=False)


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(prog="estavel.py", description=__doc__.splitlines()[0])
    sub = parser.add_subparsers(dest="comando", required=True)
    p_atualizar = sub.add_parser("atualizar", help="sobe a tag, com backup e volta se falhar")
    p_atualizar.add_argument("tag")
    sub.add_parser("backup", help="pg_dump -Fc em backups/, mantendo os 10 ultimos")
    p_restaurar = sub.add_parser("restaurar", help="troca o banco pelo do backup")
    p_restaurar.add_argument("arquivo")
    sub.add_parser("status", help="tag em uso, portas e ultimo backup")
    args = parser.parse_args(argv)

    try:
        if args.comando == "atualizar":
            atualizar(args.tag)
        elif args.comando == "backup":
            backup()
        elif args.comando == "restaurar":
            restaurar(Path(args.arquivo))
        else:
            status()
    except Falha as erro:
        dizer(f"ERRO: {erro}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
