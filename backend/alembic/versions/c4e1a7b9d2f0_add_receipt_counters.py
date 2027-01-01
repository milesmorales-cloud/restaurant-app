"""add_receipt_counters

Revision ID: c4e1a7b9d2f0
Revises: a7c3e91d5b24
Create Date: 2027-01-01 13:10:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c4e1a7b9d2f0'
down_revision: Union[str, Sequence[str], None] = 'a7c3e91d5b24'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'receipt_counters',
        sa.Column('day_key', sa.Date(), nullable=False),
        sa.Column('last_seq', sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint('day_key', name='pk_receipt_counters'),
    )

    # Backfill the daily counter from already-issued receipts so an existing
    # database never reuses a number that has already been handed out.
    op.execute(
        """
        INSERT INTO receipt_counters (day_key, last_seq)
        SELECT
            to_date(substring(receipt_number from 5 for 8), 'YYYYMMDD') AS day_key,
            MAX(CAST(substring(receipt_number from 14 for 4) AS INTEGER)) AS last_seq
        FROM receipts
        WHERE receipt_number ~ '^RCP-[0-9]{8}-[0-9]{4}$'
        GROUP BY day_key
        ON CONFLICT (day_key) DO UPDATE
        SET last_seq = GREATEST(receipt_counters.last_seq, EXCLUDED.last_seq)
        """
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table('receipt_counters')