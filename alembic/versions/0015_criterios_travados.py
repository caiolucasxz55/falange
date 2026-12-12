"""criterios travados ao iniciar

Revision ID: 0015
Revises: 0014
Create Date: 2026-12-12

`task.criterios_travados_em` marca quando os criterios de aceite deixaram de
ser livres: a primeira ida para em_andamento. Dali em diante, criar, editar
ou remover criterio exige `editar_criterio_travado` e gera o evento novo
`criterio_alterado_apos_inicio`, com o antes e o depois.

O backfill trava as tasks que ja tem `iniciada_em`: elas ja comecaram, e o
combinado delas vale desde ali. As que nunca passaram por em_andamento
ficam livres -- inventar um inicio para elas seria pior que nao travar.

O downgrade apaga os eventos do tipo novo antes de recriar o enum sem ele:
o Postgres nao tira valor de enum, e uma linha com o valor impediria a
troca de tipo da coluna.
"""

import sqlalchemy as sa
from alembic import op

revision = "0015"
down_revision = "0014"
branch_labels = None
depends_on = None

NOVO = "criterio_alterado_apos_inicio"

ANTERIORES = (
    "task_criada",
    "task_editada",
    "task_mudou_status",
    "task_apagada",
    "dependencia_adicionada",
    "dependencia_removida",
    "evidencia_registrada",
    "evidencia_apagada",
    "nota_criada",
    "nota_resolvida",
    "nota_apagada",
)


def upgrade() -> None:
    op.add_column(
        "task",
        sa.Column("criterios_travados_em", sa.DateTime(timezone=True), nullable=True),
    )
    op.execute(
        "UPDATE task SET criterios_travados_em = iniciada_em "
        "WHERE iniciada_em IS NOT NULL"
    )
    # Fora de bloco de transacao nao e preciso: desde o Postgres 12, ADD
    # VALUE roda dentro dela. O valor so nao pode ser USADO na mesma
    # transacao, e esta migration nao usa.
    op.execute(f"ALTER TYPE tipo_evento ADD VALUE IF NOT EXISTS '{NOVO}'")


def downgrade() -> None:
    op.execute(f"DELETE FROM evento WHERE tipo = '{NOVO}'")
    op.execute("ALTER TYPE tipo_evento RENAME TO tipo_evento_v15")
    valores = ", ".join(f"'{v}'" for v in ANTERIORES)
    op.execute(f"CREATE TYPE tipo_evento AS ENUM ({valores})")
    op.execute(
        "ALTER TABLE evento ALTER COLUMN tipo TYPE tipo_evento "
        "USING tipo::text::tipo_evento"
    )
    op.execute("DROP TYPE tipo_evento_v15")
    op.drop_column("task", "criterios_travados_em")
