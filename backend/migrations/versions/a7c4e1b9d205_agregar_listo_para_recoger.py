"""agregar_listo_para_recoger

Agrega el valor LISTO_PARA_RECOGER al ENUM estado_pedido, entre PENDIENTE y ENTREGADO.

Notas sobre el downgrade:
    PostgreSQL no permite eliminar valores de un ENUM (no existe ALTER TYPE ... DROP VALUE),
    por lo que el downgrade recrea el tipo completo:
      1. Los pedidos en LISTO_PARA_RECOGER regresan a PENDIENTE (pérdida de información aceptada).
      2. Se renombra el tipo actual, se crea el tipo original y se convierte la columna.
      3. Se elimina el tipo anterior.
    La conversión de columna bloquea la tabla "Pedido" mientras se ejecuta; en una base de datos
    compartida (Neon) conviene correrlo en una ventana sin tráfico.

Revision ID: a7c4e1b9d205
Revises: f3a9d2e7b418
Create Date: 2026-11-30 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = 'a7c4e1b9d205'
down_revision: Union[str, None] = 'f3a9d2e7b418'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ADD VALUE se ejecuta fuera de la transacción de la migración: el nuevo valor
    # no puede usarse dentro de la misma transacción en que se agrega.
    with op.get_context().autocommit_block():
        op.execute(
            "ALTER TYPE estado_pedido ADD VALUE IF NOT EXISTS 'LISTO_PARA_RECOGER' BEFORE 'ENTREGADO'"
        )


def downgrade() -> None:
    op.execute(
        """UPDATE "Pedido" SET estado = 'PENDIENTE' WHERE estado = 'LISTO_PARA_RECOGER'"""
    )
    op.execute('ALTER TABLE "Pedido" ALTER COLUMN estado DROP DEFAULT')
    op.execute("ALTER TYPE estado_pedido RENAME TO estado_pedido_old")
    op.execute("CREATE TYPE estado_pedido AS ENUM ('PENDIENTE', 'ENTREGADO', 'CANCELADO')")
    op.execute(
        'ALTER TABLE "Pedido" ALTER COLUMN estado TYPE estado_pedido '
        'USING estado::text::estado_pedido'
    )
    op.execute("""ALTER TABLE "Pedido" ALTER COLUMN estado SET DEFAULT 'PENDIENTE'""")
    op.execute("DROP TYPE estado_pedido_old")
