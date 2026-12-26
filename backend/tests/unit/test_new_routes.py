"""Unit tests for newly wired routes: accommodation, team papers, admin messages, admin on-spot, CORS."""

from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from shackles.api.deps import get_current_admin, get_current_user, get_session
from shackles.main import create_app
from shackles.models.enums import PaperSelectionStatus, Role


@pytest.fixture
def test_app():
    return create_app()


@pytest.fixture
def client(test_app, sample_user, sample_admin, mock_session):
    # Default dependency overrides
    test_app.dependency_overrides[get_current_user] = lambda: sample_user
    test_app.dependency_overrides[get_current_admin] = lambda: sample_admin
    test_app.dependency_overrides[get_session] = lambda: mock_session
    yield TestClient(test_app)
    test_app.dependency_overrides.clear()


# ============================================================
# CORS Tests
# ============================================================

def test_cors_dev_origins(test_app):
    """Verify that development CORS explicitly permits localhost:5173."""
    client = TestClient(test_app)
    resp = client.options(
        "/api/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert resp.headers.get("access-control-allow-origin") == "http://localhost:5173"
    assert resp.headers.get("access-control-allow-credentials") == "true"


# ============================================================
# Accommodation Tests
# ============================================================

def test_get_my_accommodation_none(client):
    with patch(
        "shackles.api.routes.accommodations.AccommodationRepository.get_by_user_id",
        new=AsyncMock(return_value=None),
    ):
        resp = client.get("/api/accommodation/me")
        assert resp.status_code == 200
        assert resp.json() is None


def test_get_my_accommodation_exists(client, sample_user):
    now = datetime.now(timezone.utc)
    mock_acc = SimpleNamespace(
        id=uuid4(),
        user_id=sample_user.id,
        days=["Day 1", "Day 2"],
        created_at=now,
    )
    with patch(
        "shackles.api.routes.accommodations.AccommodationRepository.get_by_user_id",
        new=AsyncMock(return_value=mock_acc),
    ):
        resp = client.get("/api/accommodation/me")
        assert resp.status_code == 200
        data = resp.json()
        assert data["id"] == str(mock_acc.id)
        assert data["days"] == ["Day 1", "Day 2"]
        assert data["status"] == "REQUESTED"


def test_post_accommodation_create(client, sample_user):
    now = datetime.now(timezone.utc)
    mock_acc = SimpleNamespace(
        id=uuid4(),
        user_id=sample_user.id,
        days=["Day 1", "Day 2"],
        created_at=now,
    )
    with patch(
        "shackles.api.routes.accommodations.AccommodationRepository.get_by_user_id",
        new=AsyncMock(return_value=None),
    ), patch(
        "shackles.api.routes.accommodations.AccommodationRepository.create",
        new=AsyncMock(return_value=mock_acc),
    ):
        resp = client.post("/api/accommodation", json={"days": ["Day 1", "Day 2"]})
        assert resp.status_code == 201
        data = resp.json()
        assert data["days"] == ["Day 1", "Day 2"]


def test_delete_accommodation(client, sample_user):
    mock_acc = SimpleNamespace(id=uuid4(), user_id=sample_user.id)
    with patch(
        "shackles.api.routes.accommodations.AccommodationRepository.get_by_user_id",
        new=AsyncMock(return_value=mock_acc),
    ), patch(
        "shackles.api.routes.accommodations.AccommodationRepository.delete",
        new=AsyncMock(return_value=True),
    ):
        resp = client.delete("/api/accommodation/me")
        assert resp.status_code == 200
        assert resp.json()["message"] == "Accommodation request cancelled."


def test_admin_list_accommodations(client, sample_user):
    now = datetime.now(timezone.utc)
    mock_acc = SimpleNamespace(
        id=uuid4(),
        user_id=sample_user.id,
        days=["Day 1"],
        created_at=now,
        user=sample_user,
    )
    with patch(
        "shackles.api.routes.admin.accommodations.AccommodationRepository.list_all",
        new=AsyncMock(return_value=[mock_acc]),
    ):
        resp = client.get("/api/admin/accommodations")
        assert resp.status_code == 200
        data = resp.json()
        assert len(data) == 1
        assert data[0]["user_email"] == sample_user.email


# ============================================================
# Admin Messages Tests
# ============================================================

def test_admin_list_messages(client):
    now = datetime.now(timezone.utc)
    mock_msg = SimpleNamespace(
        id=uuid4(),
        name="John Doe",
        email="john@example.com",
        mobile="9876543210",
        message="Hello, I have a query.",
        user_id=None,
        created_at=now,
    )
    with patch(
        "shackles.api.routes.admin.messages.ContactMessageRepository.list_recent",
        new=AsyncMock(return_value=[mock_msg]),
    ):
        resp = client.get("/api/admin/messages")
        assert resp.status_code == 200
        data = resp.json()
        assert len(data) == 1
        assert data[0]["email"] == "john@example.com"


def test_admin_get_message(client):
    msg_id = uuid4()
    now = datetime.now(timezone.utc)
    mock_msg = SimpleNamespace(
        id=msg_id,
        name="Jane",
        email="jane@example.com",
        mobile="9876543210",
        message="Query text",
        user_id=None,
        created_at=now,
    )
    with patch(
        "shackles.api.routes.admin.messages.ContactMessageRepository.get",
        new=AsyncMock(return_value=mock_msg),
    ):
        resp = client.get(f"/api/admin/messages/{msg_id}")
        assert resp.status_code == 200
        assert resp.json()["name"] == "Jane"


def test_admin_delete_message(client):
    msg_id = uuid4()
    with patch(
        "shackles.api.routes.admin.messages.ContactMessageRepository.delete",
        new=AsyncMock(return_value=True),
    ):
        resp = client.delete(f"/api/admin/messages/{msg_id}")
        assert resp.status_code == 200
        assert resp.json()["message"] == "Message deleted."


# ============================================================
# Admin On-Spot Profiles Tests
# ============================================================

def test_admin_list_on_spot_profiles(client):
    now = datetime.now(timezone.utc)
    mock_profile = SimpleNamespace(
        id=uuid4(),
        user_id=uuid4(),
        created_by_user_id=uuid4(),
        station_id="DESK-1",
        device_id="TAB-01",
        referral_source="Walk-in",
        notes="None",
        created_at=now,
        updated_at=now,
    )
    with patch(
        "shackles.api.routes.admin.on_spot.OnSpotProfileRepository.list",
        new=AsyncMock(return_value=[mock_profile]),
    ):
        resp = client.get("/api/admin/on-spot-profiles")
        assert resp.status_code == 200
        data = resp.json()
        assert len(data) == 1
        assert data[0]["station_id"] == "DESK-1"


# ============================================================
# Team Paper Submission Tests & Auth
# ============================================================

def test_get_team_paper_forbidden_non_member(test_app, sample_user, mock_session):
    test_app.dependency_overrides[get_current_user] = lambda: sample_user
    test_app.dependency_overrides[get_session] = lambda: mock_session
    client = TestClient(test_app)

    other_team_id = uuid4()
    mock_team = SimpleNamespace(
        id=other_team_id,
        leader_user_id=uuid4(),  # Someone else
        members=[],              # Not a member
    )

    with patch(
        "shackles.api.routes.teams.TeamRepository.get_with_members",
        new=AsyncMock(return_value=mock_team),
    ):
        resp = client.get(f"/api/teams/{other_team_id}/paper")
        assert resp.status_code == 403
        assert resp.json()["code"] == "FORBIDDEN"


def test_get_team_paper_allowed_member(client, sample_user, sample_team):
    sample_team.leader_user_id = sample_user.id
    now = datetime.now(timezone.utc)
    mock_submission = SimpleNamespace(
        id=uuid4(),
        team_id=sample_team.id,
        event_id=sample_team.event_id,
        abstract_url="https://example.com/doc.pdf",
        abstract_deadline=now,
        selection_note=None,
        presentation_url=None,
        presentation_deadline=None,
        abstract_submitted_at=now,
        selection_status=PaperSelectionStatus.PENDING,
        selected_at=None,
        selected_by=None,
        presentation_submitted_at=None,
        created_at=now,
        updated_at=now,
    )

    with patch(
        "shackles.api.routes.teams.TeamRepository.get_with_members",
        new=AsyncMock(return_value=sample_team),
    ), patch(
        "shackles.api.routes.teams.PaperSubmissionService.get_for_team",
        new=AsyncMock(return_value=mock_submission),
    ):
        resp = client.get(f"/api/teams/{sample_team.id}/paper")
        assert resp.status_code == 200
        assert resp.json()["abstract_url"] == "https://example.com/doc.pdf"


def test_upload_abstract_success(client, sample_user, sample_team):
    sample_team.leader_user_id = sample_user.id
    now = datetime.now(timezone.utc)
    mock_submission = SimpleNamespace(
        id=uuid4(),
        team_id=sample_team.id,
        event_id=sample_team.event_id,
        abstract_url="https://example.com/abstract.pdf",
        abstract_deadline=now,
        selection_note=None,
        presentation_url=None,
        presentation_deadline=None,
        abstract_submitted_at=now,
        selection_status=PaperSelectionStatus.PENDING,
        selected_at=None,
        selected_by=None,
        presentation_submitted_at=None,
        created_at=now,
        updated_at=now,
    )

    with patch(
        "shackles.api.routes.teams.TeamRepository.get",
        new=AsyncMock(return_value=sample_team),
    ), patch(
        "shackles.api.routes.teams.PaperSubmissionService.upload_abstract",
        new=AsyncMock(return_value=mock_submission),
    ):
        resp = client.post(
            f"/api/teams/{sample_team.id}/paper/abstract",
            json={"abstract_url": "https://example.com/abstract.pdf"},
        )
        assert resp.status_code == 200
        assert resp.json()["abstract_url"] == "https://example.com/abstract.pdf"
