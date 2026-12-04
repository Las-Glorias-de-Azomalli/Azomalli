"""agregar_token_version_en_cuenta

Agrega la columna token_version a la tabla "Cuenta" para soportar revocación inmediata
de tokens JWT al cerrar sesión, desactivar cuentas o cambiar contraseñas (SEC-08).

Revision ID: d4b7e9a21f04
Revises: c8e2f4a19b30
Create Date: 2026-12-04 02:45:00.000000

"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = 'd4b7e9a21f04'
down_revision: Union[str, None] = 'c8e2f4a19b30'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        'ALTER TABLE "Cuenta" ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1'
    )


def downgrade() -> None:
    op.execute('ALTER TABLE "Cuenta" DROP COLUMN IF EXISTS token_version')
