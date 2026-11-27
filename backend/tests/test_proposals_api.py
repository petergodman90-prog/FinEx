"""Proposal API tests — idempotency, spend caps, expiry."""

from __future__ import annotations

import asyncio
import uuid
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import text, update

from app.core.db import SessionLocal
from app.core.rls import bind_session_context
from app.models.proposal import Proposal
from app.services import posting_service, proposal_service


def _expense_proposal(*, effective_at: str = "2026-01-15T10:30:00Z") -> dict:
    return {
        "proposal_type": "expense",
        "title": "Office rent",
        "payload": {
            "amount": "1200.00",
            "currency": "NGN",
            "effective_at": effective_at,
            "category": "rent",
            "payment": {"method": "cash"},
        },
        "amount": "1200.00",
        "currency": "NGN",
    }


async def _ledger_post_counts(org_id: str, user_id: str) -> tuple[int, int]:
    async with SessionLocal() as session:
        async with session.begin():
            await bind_session_context(
                session,
                org_id=org_id,
                user_id=user_id,
                role="owner",
            )
            entries = await session.scalar(
                text("SELECT count(*) FROM ledger.journal_entries WHERE org_id = :org"),
                {"org": org_id},
            )
            events = await session.scalar(
                text("SELECT count(*) FROM ledger.posting_events WHERE org_id = :org"),
                {"org": org_id},
            )
            return int(entries or 0), int(events or 0)


def _h(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


async def test_proposal_idempotency_and_decisions(client, register_user) -> None:
    reg = await register_user()
    h = _h(reg["access_token"])
    body = {
        "proposal_type": "expense",
        "title": "Buy a printer",
        "payload": {"item": "printer", "qty": 1},
        "amount": "500.00",
    }

    first = await client.post("/api/v1/proposals", json=body, headers=h)
    assert first.status_code == 200, first.text
    assert first.json()["created"] is True
    proposal_id = first.json()["proposal"]["id"]

    # Identical replay → same row, created=False.
    replay = await client.post("/api/v1/proposals", json=body, headers=h)
    assert replay.status_code == 200
    assert replay.json()["created"] is False
    assert replay.json()["proposal"]["id"] == proposal_id

    # Different content → a genuinely new proposal.
    other = await client.post(
        "/api/v1/proposals", json={**body, "amount": "501.00"}, headers=h
    )
    assert other.json()["created"] is True
    assert other.json()["proposal"]["id"] != proposal_id

    # Approve, then a second decision is a conflict.
    approved = await client.post(
        f"/api/v1/proposals/{proposal_id}/approve", json={"note": "ok"}, headers=h
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "approved"
    assert approved.json()["decided_by_id"] == reg["user"]["id"]

    again = await client.post(
        f"/api/v1/proposals/{proposal_id}/approve", json={}, headers=h
    )
    assert again.status_code == 409

    # Reject the other one.
    rejected = await client.post(
        f"/api/v1/proposals/{other.json()['proposal']['id']}/reject",
        json={"note": "too expensive"},
        headers=h,
    )
    assert rejected.status_code == 200
    assert rejected.json()["status"] == "rejected"

    listed = await client.get(
        "/api/v1/proposals", params={"status": "approved"}, headers=h
    )
    assert listed.status_code == 200
    assert listed.json()["total"] == 1


async def test_proposal_spend_caps_and_permissions(
    client, register_user, make_member
) -> None:
    reg = await register_user()
    owner_h = _h(reg["access_token"])

    staff = await make_member(reg["active_org_id"], "staff")
    manager = await make_member(reg["active_org_id"], "manager")
    viewer = await make_member(reg["active_org_id"], "viewer")

    # Staff can create proposals but not approve them.
    created = await client.post(
        "/api/v1/proposals",
        json={"proposal_type": "expense", "title": "Laptop", "amount": "2500.00"},
        headers=_h(staff["token"]),
    )
    assert created.status_code == 200, created.text
    proposal_id = created.json()["proposal"]["id"]

    staff_approve = await client.post(
        f"/api/v1/proposals/{proposal_id}/approve",
        json={},
        headers=_h(staff["token"]),
    )
    assert staff_approve.status_code == 403

    # Viewer can neither read nor create.
    assert (
        await client.get("/api/v1/proposals", headers=_h(viewer["token"]))
    ).status_code == 200  # read allowed
    assert (
        await client.post(
            "/api/v1/proposals",
            json={"proposal_type": "expense", "title": "x"},
            headers=_h(viewer["token"]),
        )
    ).status_code == 403

    # Manager approves within cap.
    ok = await client.post(
        f"/api/v1/proposals/{proposal_id}/approve",
        json={},
        headers=_h(manager["token"]),
    )
    assert ok.status_code == 200, ok.text

    # Manager over their spend cap → 403 with details.
    big = await client.post(
        "/api/v1/proposals",
        json={"proposal_type": "expense", "title": "Factory", "amount": "500000.00"},
        headers=owner_h,
    )
    big_id = big.json()["proposal"]["id"]
    over_cap = await client.post(
        f"/api/v1/proposals/{big_id}/approve", json={}, headers=_h(manager["token"])
    )
    assert over_cap.status_code == 403
    assert over_cap.json()["details"]["spend_cap"] == "100000"

    # Owner has no cap.
    owner_ok = await client.post(
        f"/api/v1/proposals/{big_id}/approve", json={}, headers=owner_h
    )
    assert owner_ok.status_code == 200


async def test_proposal_expiry_flow(client, register_user) -> None:
    reg = await register_user()
    h = _h(reg["access_token"])

    created = await client.post(
        "/api/v1/proposals",
        json={"proposal_type": "expense", "title": "Expiring", "amount": "10.00"},
        headers=h,
    )
    proposal_id = uuid.UUID(created.json()["proposal"]["id"])

    # Force-expire directly in the DB.
    async with SessionLocal() as session:
        await bind_session_context(
            session,
            org_id=reg["active_org_id"],
            user_id=reg["user"]["id"],
            role="owner",
        )
        await session.execute(
            update(Proposal)
            .where(Proposal.id == proposal_id)
            .values(expires_at=datetime.now(timezone.utc) - timedelta(hours=1))
        )
        await session.commit()

    # Approval is refused once expired.
    approve = await client.post(
        f"/api/v1/proposals/{proposal_id}/approve", json={}, headers=h
    )
    assert approve.status_code == 409
    assert "expired" in approve.json()["detail"].lower()

    # Sweep marks it expired.
    sweep = await client.post("/api/v1/proposals/expire", headers=h)
    assert sweep.status_code == 200, sweep.text
    assert str(proposal_id) in sweep.json()["expired"]

    detail = await client.get(f"/api/v1/proposals/{proposal_id}", headers=h)
    assert detail.json()["status"] == "expired"


async def test_approval_posts_expense_and_sequential_replay_is_safe(
    client, register_user
) -> None:
    reg = await register_user()
    headers = _h(reg["access_token"])
    before = await _ledger_post_counts(reg["active_org_id"], reg["user"]["id"])

    created = await client.post(
        "/api/v1/proposals", json=_expense_proposal(), headers=headers
    )
    assert created.status_code == 200, created.text
    proposal_id = created.json()["proposal"]["id"]

    approved = await client.post(
        f"/api/v1/proposals/{proposal_id}/approve",
        json={"note": "Approved for payment"},
        headers=headers,
    )
    assert approved.status_code == 200, approved.text
    result = approved.json()
    assert result["status"] == "applied"
    assert result["journal_entry_id"]
    assert result["decided_by_id"] == reg["user"]["id"]
    assert result["decided_at"]
    assert result["decision_note"] == "Approved for payment"
    assert result["posting_error"] is None
    assert result["posting_retryable"] is None
    assert await _ledger_post_counts(reg["active_org_id"], reg["user"]["id"]) == (
        before[0] + 1,
        before[1] + 1,
    )

    duplicate = await client.post(
        f"/api/v1/proposals/{proposal_id}/approve", json={}, headers=headers
    )
    assert duplicate.status_code == 409
    assert await _ledger_post_counts(reg["active_org_id"], reg["user"]["id"]) == (
        before[0] + 1,
        before[1] + 1,
    )


async def test_posting_failure_is_saved_and_retry_posts_once(
    client, register_user
) -> None:
    reg = await register_user()
    headers = _h(reg["access_token"])
    org_id = uuid.UUID(reg["active_org_id"])
    user_id = uuid.UUID(reg["user"]["id"])
    period_start = date(2026, 1, 1)
    period_end = date(2026, 1, 31)

    async with SessionLocal() as session:
        async with session.begin():
            await bind_session_context(
                session, org_id=org_id, user_id=user_id, role="owner"
            )
            await posting_service.create_accounting_period(
                session, org_id, start=period_start, end=period_end, user_id=user_id
            )
            await posting_service.close_accounting_period(
                session, org_id, start=period_start, end=period_end, user_id=user_id
            )

    before = await _ledger_post_counts(str(org_id), str(user_id))
    created = await client.post(
        "/api/v1/proposals", json=_expense_proposal(), headers=headers
    )
    proposal_id = created.json()["proposal"]["id"]

    failed = await client.post(
        f"/api/v1/proposals/{proposal_id}/approve",
        json={"note": "Approved for payment"},
        headers=headers,
    )
    assert failed.status_code == 200, failed.text
    failure = failed.json()
    assert failure["status"] == "approved"
    assert failure["journal_entry_id"] is None
    assert failure["posting_error_code"] == "closed_period"
    assert "closed accounting period" in failure["posting_error_message"].lower()
    assert failure["posting_retryable"] is True
    assert failure["decided_by_id"] == str(user_id)
    assert failure["decision_note"] == "Approved for payment"
    # Posting failed inside its savepoint: the journal has no partial entry.
    assert await _ledger_post_counts(str(org_id), str(user_id)) == before

    async with SessionLocal() as session:
        async with session.begin():
            await bind_session_context(
                session, org_id=org_id, user_id=user_id, role="owner"
            )
            await posting_service.reopen_accounting_period(
                session, org_id, start=period_start, end=period_end, user_id=user_id
            )

    retried = await client.post(
        f"/api/v1/proposals/{proposal_id}/retry-posting", headers=headers
    )
    assert retried.status_code == 200, retried.text
    posted = retried.json()
    assert posted["status"] == "applied"
    assert posted["journal_entry_id"]
    assert posted["posting_error"] is None
    assert posted["posting_error_code"] is None
    assert posted["posting_retryable"] is None
    assert posted["decided_at"] == failure["decided_at"]
    assert posted["decision_note"] == failure["decision_note"]
    assert await _ledger_post_counts(str(org_id), str(user_id)) == (
        before[0] + 1,
        before[1] + 1,
    )

    replay = await client.post(
        f"/api/v1/proposals/{proposal_id}/retry-posting", headers=headers
    )
    assert replay.status_code == 409
    assert await _ledger_post_counts(str(org_id), str(user_id)) == (
        before[0] + 1,
        before[1] + 1,
    )


async def test_concurrent_approvals_post_once(
    client, register_user, monkeypatch
) -> None:
    reg = await register_user()
    headers = _h(reg["access_token"])
    org_id = reg["active_org_id"]
    user_id = reg["user"]["id"]
    before = await _ledger_post_counts(org_id, user_id)
    created = await client.post(
        "/api/v1/proposals", json=_expense_proposal(), headers=headers
    )
    assert created.status_code == 200, created.text
    proposal_id = created.json()["proposal"]["id"]

    first_posting_started = asyncio.Event()
    release_first_posting = asyncio.Event()
    second_lock_attempted = asyncio.Event()
    lock_attempts = 0
    original_get_for_update = proposal_service._get_proposal_for_update
    original_post_proposal = posting_service.post_proposal

    async def track_proposal_lock(session, actor, requested_id):
        nonlocal lock_attempts
        lock_attempts += 1
        if lock_attempts == 2:
            # The second approval has reached the row-locking lookup while the
            # first request is held inside posting with that row locked.
            second_lock_attempted.set()
        return await original_get_for_update(session, actor, requested_id)

    async def pause_first_posting(*args, **kwargs):
        first_posting_started.set()
        await release_first_posting.wait()
        return await original_post_proposal(*args, **kwargs)

    monkeypatch.setattr(
        proposal_service, "_get_proposal_for_update", track_proposal_lock
    )
    monkeypatch.setattr(posting_service, "post_proposal", pause_first_posting)

    approval_url = f"/api/v1/proposals/{proposal_id}/approve"
    first_task = asyncio.create_task(
        client.post(approval_url, json={}, headers=headers)
    )
    second_task = None
    try:
        await asyncio.wait_for(first_posting_started.wait(), timeout=10)
        second_task = asyncio.create_task(
            client.post(approval_url, json={}, headers=headers)
        )
        await asyncio.wait_for(second_lock_attempted.wait(), timeout=10)
    finally:
        # Always release the first transaction so a failed assertion cannot
        # leave the requests blocked while the test fixture is being cleaned up.
        release_first_posting.set()

    first, second = await asyncio.gather(first_task, second_task)
    assert sorted((first.status_code, second.status_code)) == [200, 409]
    applied = first if first.status_code == 200 else second
    assert applied.json()["status"] == "applied"
    assert applied.json()["journal_entry_id"]

    final = await client.get(f"/api/v1/proposals/{proposal_id}", headers=headers)
    assert final.status_code == 200, final.text
    assert final.json()["status"] == "applied"
    assert final.json()["journal_entry_id"] == applied.json()["journal_entry_id"]
    assert await _ledger_post_counts(org_id, user_id) == (
        before[0] + 1,
        before[1] + 1,
    )


async def test_manual_proposal_is_approved_without_ledger_post(
    client, register_user
) -> None:
    reg = await register_user()
    headers = _h(reg["access_token"])
    before = await _ledger_post_counts(reg["active_org_id"], reg["user"]["id"])
    created = await client.post(
        "/api/v1/proposals",
        json={"proposal_type": "manual", "title": "Informational note"},
        headers=headers,
    )
    proposal_id = created.json()["proposal"]["id"]

    approved = await client.post(
        f"/api/v1/proposals/{proposal_id}/approve", json={}, headers=headers
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "approved"
    assert approved.json()["journal_entry_id"] is None
    assert approved.json()["posting_error"] is None
    assert await _ledger_post_counts(reg["active_org_id"], reg["user"]["id"]) == before


async def test_retry_can_recover_legacy_approved_proposal(
    client, register_user
) -> None:
    reg = await register_user()
    headers = _h(reg["access_token"])
    org_id = uuid.UUID(reg["active_org_id"])
    user_id = uuid.UUID(reg["user"]["id"])
    before = await _ledger_post_counts(str(org_id), str(user_id))
    created = await client.post(
        "/api/v1/proposals", json=_expense_proposal(), headers=headers
    )
    proposal_id = uuid.UUID(created.json()["proposal"]["id"])

    # Simulate a proposal approved by the old code before outcome fields existed.
    async with SessionLocal() as session:
        async with session.begin():
            await bind_session_context(
                session, org_id=org_id, user_id=user_id, role="owner"
            )
            await session.execute(
                update(Proposal)
                .where(Proposal.id == proposal_id, Proposal.org_id == org_id)
                .values(
                    status="approved",
                    decided_by_id=user_id,
                    decided_at=datetime.now(timezone.utc),
                    decision_note="Approved before posting was connected",
                )
            )

    retried = await client.post(
        f"/api/v1/proposals/{proposal_id}/retry-posting", headers=headers
    )
    assert retried.status_code == 200, retried.text
    assert retried.json()["status"] == "applied"
    assert retried.json()["journal_entry_id"]
    assert retried.json()["decision_note"] == "Approved before posting was connected"
    assert await _ledger_post_counts(str(org_id), str(user_id)) == (
        before[0] + 1,
        before[1] + 1,
    )
