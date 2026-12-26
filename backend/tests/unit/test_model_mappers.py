"""Regression tests for SQLAlchemy model relationship configuration."""

from sqlalchemy.orm import configure_mappers

import shackles.models  # noqa: F401 -- importing registers every model mapping


def test_all_model_mappers_configure() -> None:
    """Fail early when a relationship's back_populates target is missing."""
    configure_mappers()
