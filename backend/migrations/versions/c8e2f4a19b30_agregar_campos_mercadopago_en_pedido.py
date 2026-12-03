"""agregar_campos_mercadopago_en_pedido

Crea el ENUM estado_pago y agrega las columnas de seguimiento de pago con Mercado Pago
en la tabla "Pedido".

Revision ID: c8e2f4a19b30
Revises: a7c4e1b9d205
Create Date: 2026-12-03 17:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = 'c8e2f4a19b30'
down_revision: Union[str, None] = 'a7c4e1b9d205'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

estado_pago_enum = postgresql.ENUM(
    'NO_APLICA',
    'PENDIENTE',
    'APROBADO',
    'RECHAZADO',
    'REEMBOLSADO',
    name='estado_pago',
    create_type=False,
)


def upgrade() -> None:
    bind = op.get_bind()
    postgresql.ENUM(
        'NO_APLICA',
        'PENDIENTE',
        'APROBADO',
        'RECHAZADO',
        'REEMBOLSADO',
        name='estado_pago',
    ).create(bind, checkfirst=True)

    op.add_column(
        'Pedido',
        sa.Column(
            'estado_pago',
            estado_pago_enum,
            nullable=False,
            server_default='NO_APLICA',
        ),
    )
    op.add_column(
        'Pedido',
        sa.Column('mp_preference_id', sa.String(length=120), nullable=True),
    )
    op.add_column(
        'Pedido',
        sa.Column('mp_payment_id', sa.String(length=120), nullable=True),
    )
    op.add_column(
        'Pedido',
        sa.Column('mp_payment_status', sa.String(length=50), nullable=True),
    )
    op.add_column(
        'Pedido',
        sa.Column('fecha_pago', sa.DateTime(), nullable=True),
    )
    op.create_index(
        'ix_Pedido_mp_payment_id',
        'Pedido',
        ['mp_payment_id'],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index('ix_Pedido_mp_payment_id', table_name='Pedido')
    op.drop_column('Pedido', 'fecha_pago')
    op.drop_column('Pedido', 'mp_payment_status')
    op.drop_column('Pedido', 'mp_payment_id')
    op.drop_column('Pedido', 'mp_preference_id')
    op.drop_column('Pedido', 'estado_pago')

    bind = op.get_bind()
    postgresql.ENUM(
        'NO_APLICA',
        'PENDIENTE',
        'APROBADO',
        'RECHAZADO',
        'REEMBOLSADO',
        name='estado_pago',
    ).drop(bind, checkfirst=True)
