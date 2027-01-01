"""add_record_access_tokens

Revision ID: a7c3e91d5b24
Revises: 535f3dd192e3
Create Date: 2027-01-01 14:40:00.000000

"""
import secrets
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a7c3e91d5b24'
down_revision: Union[str, Sequence[str], None] = '535f3dd192e3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TABLES = ("orders", "reservations")


def upgrade() -> None:
    """Add per-record access_token: nullable -> backfill -> NOT NULL."""
    bind = op.get_bind()
    for table in TABLES:
        op.add_column(table, sa.Column('access_token', sa.String(length=64), nullable=True))

        ids = [row[0] for row in bind.execute(sa.text(f"SELECT id FROM {table}"))]
        for row_id in ids:
            bind.execute(
                sa.text(f"UPDATE {table} SET access_token = :t WHERE id = :i"),
                {"t": secrets.token_urlsafe(32), "i": row_id},
            )

        op.alter_column(table, 'access_token', existing_type=sa.String(length=64), nullable=False)


def downgrade() -> None:
    """Downgrade schema."""
    for table in reversed(TABLES):
        op.drop_column(table, 'access_token')
