"""Product setup and opening-stock API behavior."""

from __future__ import annotations

import uuid


def _headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


async def _create_product(client, token: str, *, sku: str = "SKU-API-1") -> dict:
    response = await client.post(
        "/api/v1/products",
        headers=_headers(token),
        json={
            "sku": sku,
            "name": "API Product",
            "unit": "each",
            "sale_price": "25.50",
            "cost": "10.25",
            "reorder_point": "2",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


async def test_product_create_list_update_and_deactivate(client, register_user) -> None:
    registration = await register_user()
    headers = _headers(registration["access_token"])
    product = await _create_product(client, registration["access_token"])

    assert product["sku"] == "SKU-API-1"
    assert product["sale_price"] == "25.5000"
    assert product["stock_quantity"] == "0.0000"

    listing = await client.get("/api/v1/products", headers=headers)
    assert listing.status_code == 200
    assert listing.json()["total"] == 1
    assert listing.json()["items"][0]["id"] == product["id"]

    updated = await client.patch(
        f"/api/v1/products/{product['id']}",
        headers=headers,
        json={"sale_price": "29.99", "reorder_point": "3"},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["sale_price"] == "29.9900"
    assert updated.json()["reorder_point"] == "3.0000"

    deactivated = await client.patch(
        f"/api/v1/products/{product['id']}",
        headers=headers,
        json={"is_active": False},
    )
    assert deactivated.status_code == 200, deactivated.text
    assert deactivated.json()["is_active"] is False
    listing = await client.get("/api/v1/products", headers=headers)
    assert listing.json()["total"] == 0


async def test_products_are_organisation_scoped(client, register_user) -> None:
    first = await register_user()
    second = await register_user()
    product = await _create_product(client, first["access_token"], sku="ORG-A-1")

    second_list = await client.get(
        "/api/v1/products", headers=_headers(second["access_token"])
    )
    assert second_list.status_code == 200
    assert second_list.json()["total"] == 0

    foreign_update = await client.patch(
        f"/api/v1/products/{product['id']}",
        headers=_headers(second["access_token"]),
        json={"sale_price": "5"},
    )
    assert foreign_update.status_code == 404


async def test_opening_stock_is_posted_and_idempotent(client, register_user) -> None:
    registration = await register_user()
    product = await _create_product(client, registration["access_token"], sku="OPEN-1")
    headers = _headers(registration["access_token"])
    payload = {
        "idempotency_key": str(uuid.uuid4()),
        "quantity": "8.5",
        "unit_cost": "10.25",
        "effective_at": "2026-11-26T10:00:00+01:00",
        "memo": "Opening count",
    }

    first = await client.post(
        f"/api/v1/products/{product['id']}/opening-stock",
        headers=headers,
        json=payload,
    )
    assert first.status_code == 201, first.text
    assert first.json()["stock_quantity"] == "8.5000"
    assert len(first.json()["stock_movement_ids"]) == 1

    replay = await client.post(
        f"/api/v1/products/{product['id']}/opening-stock",
        headers=headers,
        json=payload,
    )
    assert replay.status_code == 201, replay.text
    assert replay.json()["journal_entry_id"] == first.json()["journal_entry_id"]
    assert replay.json()["stock_movement_ids"] == first.json()["stock_movement_ids"]

    levels = await client.get("/api/v1/products/stock-levels", headers=headers)
    assert levels.status_code == 200
    assert levels.json()["items"][0]["quantity_on_hand"] == "8.5000"


async def test_invalid_product_price_and_opening_quantity_are_rejected(
    client, register_user
) -> None:
    registration = await register_user()
    headers = _headers(registration["access_token"])
    invalid_product = await client.post(
        "/api/v1/products",
        headers=headers,
        json={"sku": "NEG-1", "name": "Bad", "sale_price": "-1"},
    )
    assert invalid_product.status_code == 422

    product = await _create_product(client, registration["access_token"], sku="VALID-1")
    invalid_stock = await client.post(
        f"/api/v1/products/{product['id']}/opening-stock",
        headers=headers,
        json={
            "idempotency_key": str(uuid.uuid4()),
            "quantity": "0",
            "unit_cost": "10",
            "effective_at": "2026-11-26T10:00:00Z",
        },
    )
    assert invalid_stock.status_code == 422

    zero_cost_stock = await client.post(
        f"/api/v1/products/{product['id']}/opening-stock",
        headers=headers,
        json={
            "idempotency_key": str(uuid.uuid4()),
            "quantity": "1",
            "unit_cost": "0",
            "effective_at": "2026-11-26T10:00:00Z",
        },
    )
    assert zero_cost_stock.status_code == 422
