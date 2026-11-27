"""Persist proposal posting results and retry state.

Revision ID: 005_proposal_posting_outcomes
Revises: 004_posting_hardening
Create Date: 2026-11-27
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "005_proposal_posting_outcomes"
down_revision: Union[str, Sequence[str], None] = "004_posting_hardening"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "proposals",
        sa.Column("journal_entry_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.create_unique_constraint(
        "uq_proposals_journal_entry_id", "proposals", ["journal_entry_id"]
    )
    op.add_column(
        "proposals", sa.Column("posting_error_code", sa.String(80), nullable=True)
    )
    op.add_column(
        "proposals", sa.Column("posting_error_message", sa.Text(), nullable=True)
    )
    op.add_column(
        "proposals", sa.Column("posting_retryable", sa.Boolean(), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("proposals", "posting_retryable")
    op.drop_column("proposals", "posting_error_message")
    op.drop_column("proposals", "posting_error_code")
    op.drop_constraint("uq_proposals_journal_entry_id", "proposals", type_="unique")
    op.drop_column("proposals", "journal_entry_id")
