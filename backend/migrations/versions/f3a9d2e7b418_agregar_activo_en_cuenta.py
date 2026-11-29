"""agregar_activo_en_cuenta

Revision ID: f3a9d2e7b418
Revises: 2b0175fafb56
Create Date: 2026-11-28 21:05:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'f3a9d2e7b418'
down_revision: Union[str, None] = '2b0175fafb56'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        'ALTER TABLE "Cuenta" ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT TRUE'
    )
    # Restaurar restricción original en Pedido.cuenta_id si fue modificada previamente
    op.execute('ALTER TABLE "Pedido" DROP CONSTRAINT IF EXISTS "Pedido_cuenta_id_fkey"')
    op.create_foreign_key(
        'Pedido_cuenta_id_fkey',
        'Pedido',
        'Cuenta',
        ['cuenta_id'],
        ['cuenta_id'],
    )
    op.execute(
        """
        DO $$
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM "Pedido" WHERE cuenta_id IS NULL) THEN
                ALTER TABLE "Pedido" ALTER COLUMN cuenta_id SET NOT NULL;
            END IF;
        END $$;
        """
    )


def downgrade() -> None:
    op.execute('ALTER TABLE "Cuenta" DROP COLUMN IF EXISTS activo')
