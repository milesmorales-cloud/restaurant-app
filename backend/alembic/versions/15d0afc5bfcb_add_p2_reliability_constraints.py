"""add_p2_reliability_constraints

Revision ID: 15d0afc5bfcb
Revises: c4e1a7b9d2f0
Create Date: 2027-01-01 17:56:52.279416

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '15d0afc5bfcb'
down_revision: Union[str, Sequence[str], None] = 'c4e1a7b9d2f0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # receipts.order_id FK: CASCADE -> RESTRICT
    op.drop_constraint('receipts_order_id_fkey', 'receipts', type_='foreignkey')
    op.create_foreign_key(
        'receipts_order_id_fkey', 'receipts', 'orders',
        ['order_id'], ['id'], ondelete='RESTRICT',
    )

    # Check constraints
    op.create_check_constraint('ck_currency_length', 'orders', "length(currency) = 3")
    op.create_check_constraint('ck_reservation_status_valid', 'reservations', "status IN ('pending', 'confirmed', 'cancelled', 'declined')")
    op.create_check_constraint('ck_user_role_valid', 'users', "role IN ('admin', 'counterman')")

    # Indexes
    op.create_index('ix_order_items_order', 'order_items', ['order_id'])
    op.create_index('ix_reservations_table_start', 'reservations', ['table_id', 'reservation_start'])
    op.create_index('ix_daily_expenses_date', 'daily_expenses', ['expense_date'])
    op.create_index('ix_receipts_issued_at', 'receipts', ['issued_at'])


def downgrade() -> None:
    op.drop_index('ix_receipts_issued_at', table_name='receipts')
    op.drop_index('ix_daily_expenses_date', table_name='daily_expenses')
    op.drop_index('ix_reservations_table_start', table_name='reservations')
    op.drop_index('ix_order_items_order', table_name='order_items')

    op.drop_constraint('ck_user_role_valid', 'users', type_='check')
    op.drop_constraint('ck_reservation_status_valid', 'reservations', type_='check')
    op.drop_constraint('ck_currency_length', 'orders', type_='check')

    op.drop_constraint('receipts_order_id_fkey', 'receipts', type_='foreignkey')
    op.create_foreign_key(
        'receipts_order_id_fkey', 'receipts', 'orders',
        ['order_id'], ['id'], ondelete='CASCADE',
    )
