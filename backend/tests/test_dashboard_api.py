"""Dashboard aggregation API tests."""

from __future__ import annotations

import uuid
from decimal import Decimal

from sqlalchemy import update

from app.core.auth import create_access_token
from app.core.db import SessionLocal
from app.core.rls import bind_session_context
from app.models.organization import Organization
from app.services import posting_service


def _h(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


async def _post_expense(
    client, headers: dict[str, str], *, amount: str, effective_at: str
) -> None:
    currency = "USD"
    created = await client.post(
        "/api/v1/proposals",
        json={
            "proposal_type": "expense",
            "title": "Report test expense",
            "amount": amount,
            "currency": currency,
            "payload": {
                "amount": amount,
                "currency": currency,
                "effective_at": effective_at,
                "category": "other",
                "payment": {"method": "cash"},
            },
        },
        headers=headers,
    )
    assert created.status_code == 200, created.text
    proposal_id = created.json()["proposal"]["id"]
    approved = await client.post(
        f"/api/v1/proposals/{proposal_id}/approve", json={}, headers=headers
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "applied"


async def _post_sale_and_expense_on_last_day(client, reg: dict) -> None:
    headers = _h(reg["access_token"])
    org_id = uuid.UUID(reg["active_org_id"])
    user_id = uuid.UUID(reg["user"]["id"])

    customer_response = await client.post(
        "/api/v1/customers", json={"name": "Report Customer"}, headers=headers
    )
    assert customer_response.status_code == 201, customer_response.text
    customer_id = customer_response.json()["id"]

    async with SessionLocal() as session:
        async with session.begin():
            await bind_session_context(
                session, org_id=org_id, user_id=user_id, role="owner"
            )
            await session.execute(
                update(Organization)
                .where(Organization.id == org_id)
                .values(currency="EUR")
            )
            product_id = await posting_service.create_product(
                session,
                org_id,
                sku="REPORT-SALE-1",
                name="Report Sale Product",
                sale_price="20.00",
                cost="10.00",
                user_id=user_id,
            )
            await posting_service.post_opening_stock(
                session,
                org_id=org_id,
                idempotency_key=uuid.uuid4(),
                payload={
                    "effective_at": "2026-01-01T00:00:00Z",
                    "lines": [
                        {
                            "product_id": str(product_id),
                            "quantity": "10",
                            "unit_cost": "10.00",
                        }
                    ],
                },
                requested_by=user_id,
                role="owner",
            )

    effective_at = "2026-06-30T23:59:59.999999Z"
    sale_body = {
        "proposal_type": "sale",
        "title": "Report test sale",
        "amount": "40.00",
        "currency": "EUR",
        "payload": {
            "customer_id": customer_id,
            "currency": "EUR",
            "effective_at": effective_at,
            "lines": [
                {
                    "product_id": str(product_id),
                    "quantity": "2",
                    "unit_price": "20.00",
                    "unit_cost": "10.00",
                }
            ],
            "payment": {"method": "cash"},
        },
    }
    created = await client.post("/api/v1/proposals", json=sale_body, headers=headers)
    assert created.status_code == 200, created.text
    approved = await client.post(
        f"/api/v1/proposals/{created.json()['proposal']['id']}/approve",
        json={},
        headers=headers,
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "applied"

    expense_body = {
        "proposal_type": "expense",
        "title": "Report test expense",
        "amount": "5.00",
        "currency": "EUR",
        "payload": {
            "amount": "5.00",
            "currency": "EUR",
            "effective_at": effective_at,
            "category": "other",
            "payment": {"method": "cash"},
        },
    }
    created = await client.post("/api/v1/proposals", json=expense_body, headers=headers)
    assert created.status_code == 200, created.text
    approved = await client.post(
        f"/api/v1/proposals/{created.json()['proposal']['id']}/approve",
        json={},
        headers=headers,
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "applied"


async def test_dashboard_metrics(client, register_user) -> None:
    reg = await register_user()
    h = _h(reg["access_token"])

    customer = (
        await client.post("/api/v1/customers", json={"name": "Metric Co"}, headers=h)
    ).json()
    await client.post(
        f"/api/v1/customers/{customer['id']}/touchpoints",
        json={"kind": "note", "summary": "First contact"},
        headers=h,
    )
    await client.post(
        "/api/v1/proposals",
        json={"proposal_type": "expense", "title": "Something", "amount": "42.50"},
        headers=h,
    )

    response = await client.get("/api/v1/dashboard/metrics", headers=h)
    assert response.status_code == 200, response.text
    metrics = response.json()

    assert metrics["org_id"] == reg["active_org_id"]
    assert metrics["customers_total"] == 1
    assert metrics["customers_new_30d"] == 1
    assert metrics["touchpoints_30d"] == 1
    assert metrics["proposals_pending"] == 1
    assert metrics["proposals_pending_amount"] == "42.50"
    assert metrics["recent_touchpoints"][0]["customer_name"] == "Metric Co"
    assert "revenue_30d" in metrics["upstream_pending"]


async def test_financial_summary_uses_posted_ledger_totals_and_includes_end_day(
    client, register_user
) -> None:
    reg = await register_user()
    await _post_sale_and_expense_on_last_day(client, reg)

    response = await client.get(
        "/api/v1/dashboard/financial-summary",
        params={"start": "2026-06-01", "end": "2026-06-30"},
        headers=_h(reg["access_token"]),
    )
    assert response.status_code == 200, response.text
    summary = response.json()

    assert summary["start_date"] == "2026-06-01"
    assert summary["end_date"] == "2026-06-30"
    assert summary["revenue_total"] == "40.0000"
    assert summary["cogs_total"] == "20.0000"
    assert summary["operating_expense_total"] == "5.0000"
    assert summary["gross_profit"] == "20.0000"
    assert summary["net_profit"] == "15.0000"
    assert summary["total_expenses"] == "25.0000"
    assert summary["currency"] == "EUR"
    assert summary["has_activity"] is True


async def test_financial_summary_empty_period_returns_zero_totals(
    client, register_user
) -> None:
    reg = await register_user()
    response = await client.get(
        "/api/v1/dashboard/financial-summary",
        params={"start": "1999-01-01", "end": "1999-01-31"},
        headers=_h(reg["access_token"]),
    )
    assert response.status_code == 200, response.text
    summary = response.json()

    for field in (
        "revenue_total",
        "cogs_total",
        "operating_expense_total",
        "gross_profit",
        "net_profit",
        "total_expenses",
    ):
        assert Decimal(summary[field]) == Decimal("0")
    assert summary["has_activity"] is False


async def test_financial_summary_rejects_reversed_date_range(
    client, register_user
) -> None:
    reg = await register_user()
    response = await client.get(
        "/api/v1/dashboard/financial-summary",
        params={"start": "2026-07-01", "end": "2026-06-30"},
        headers=_h(reg["access_token"]),
    )
    assert response.status_code == 422
    assert "start date" in response.json()["detail"].lower()


async def test_financial_summary_is_organization_scoped(client, register_user) -> None:
    first_org = await register_user(org_name="First report org")
    await _post_expense(
        client,
        _h(first_org["access_token"]),
        amount="17.25",
        effective_at="2026-08-12T12:00:00Z",
    )
    second_org = await register_user(org_name="Second report org")

    response = await client.get(
        "/api/v1/dashboard/financial-summary",
        params={"start": "2026-08-01", "end": "2026-08-31"},
        headers=_h(second_org["access_token"]),
    )
    assert response.status_code == 200, response.text
    summary = response.json()
    assert Decimal(summary["operating_expense_total"]) == Decimal("0")
    assert Decimal(summary["net_profit"]) == Decimal("0")
    assert summary["has_activity"] is False


async def test_financial_summary_requires_authentication_and_dashboard_permission(
    client, register_user
) -> None:
    params = {"start": "2026-01-01", "end": "2026-01-31"}
    unauthenticated = await client.get(
        "/api/v1/dashboard/financial-summary", params=params
    )
    assert unauthenticated.status_code == 401

    reg = await register_user()
    unprivileged_token, _, _ = create_access_token(
        uuid.UUID(reg["user"]["id"]),
        uuid.UUID(reg["active_org_id"]),
        "unassigned",
    )
    forbidden = await client.get(
        "/api/v1/dashboard/financial-summary",
        params=params,
        headers=_h(unprivileged_token),
    )
    assert forbidden.status_code == 403

    permitted = await client.get(
        "/api/v1/dashboard/financial-summary",
        params=params,
        headers=_h(reg["access_token"]),
    )
    assert permitted.status_code == 200, permitted.text
