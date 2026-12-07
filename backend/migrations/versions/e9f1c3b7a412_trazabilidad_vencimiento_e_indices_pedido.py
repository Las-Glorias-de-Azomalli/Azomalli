"""trazabilidad_vencimiento_e_indices_pedido

Agrega columnas de trazabilidad de reprogramación y resolución en la tabla "Pedido",
además de índices de rendimiento para consultas de Dashboard y listados operativos.

Revision ID: e9f1c3b7a412
Revises: d4b7e9a21f04
Create Date: 2026-12-06 00:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'e9f1c3b7a412'
down_revision: Union[str, None] = 'd4b7e9a21f04'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'Pedido',
        sa.Column('fecha_entrega_original', sa.Date(), nullable=True),
    )
    op.add_column(
        'Pedido',
        sa.Column('reprogramado_veces', sa.Integer(), nullable=False, server_default='0'),
    )
    op.add_column(
        'Pedido',
        sa.Column('motivo_resolucion', sa.String(length=500), nullable=True),
    )
    op.add_column(
        'Pedido',
        sa.Column('fecha_resolucion', sa.DateTime(), nullable=True),
    )

    op.create_index('ix_pedido_fecha_pedido', 'Pedido', ['fecha_pedido'], unique=False)
    op.create_index(
        'ix_pedido_estado_fecha_entrega',
        'Pedido',
        ['estado', 'fecha_entrega'],
        unique=False,
    )
    op.create_index('ix_pedido_cuenta_id', 'Pedido', ['cuenta_id'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_pedido_cuenta_id', table_name='Pedido')
    op.drop_index('ix_pedido_estado_fecha_entrega', table_name='Pedido')
    op.drop_index('ix_pedido_fecha_pedido', table_name='Pedido')

    op.drop_column('Pedido', 'fecha_resolucion')
    op.drop_column('Pedido', 'motivo_resolucion')
    op.drop_column('Pedido', 'reprogramado_veces')
    op.drop_column('Pedido', 'fecha_entrega_original')
