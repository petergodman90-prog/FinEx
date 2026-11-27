"""Product and opening-stock API schemas."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints, field_validator

Sku = Annotated[str, StringConstraints(min_length=1, max_length=100)]
ProductName = Annotated[str, StringConstraints(min_length=1, max_length=200)]
UnitName = Annotated[str, StringConstraints(min_length=1, max_length=40)]
PositiveQuantity = Annotated[Decimal, Field(gt=0, max_digits=19, decimal_places=4)]
NonNegativeAmount = Annotated[Decimal, Field(ge=0, max_digits=19, decimal_places=4)]


class ProductCreate(BaseModel):
    sku: Sku
    name: ProductName
    unit: UnitName = "each"
    sale_price: NonNegativeAmount
    cost: NonNegativeAmount = Decimal("0")
    reorder_point: NonNegativeAmount = Decimal("0")

    @field_validator("sku", "name", "unit")
    @classmethod
    def trim_required_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("must not be blank")
        return value


class ProductUpdate(BaseModel):
    """Fields supported by the existing ledger product update function."""

    sale_price: NonNegativeAmount | None = None
    cost: NonNegativeAmount | None = None
    reorder_point: NonNegativeAmount | None = None
    is_active: bool | None = None


class ProductOut(BaseModel):
    id: uuid.UUID
    sku: str
    name: str
    unit: str
    sale_price: Decimal
    cost: Decimal
    reorder_point: Decimal
    is_active: bool
    stock_quantity: Decimal


class StockLevelOut(BaseModel):
    product_id: uuid.UUID
    sku: str
    name: str
    quantity_on_hand: Decimal
    reorder_point: Decimal
    needs_reorder: bool


class OpeningStockCreate(BaseModel):
    idempotency_key: uuid.UUID
    quantity: PositiveQuantity
    unit_cost: PositiveQuantity
    effective_at: datetime
    memo: Annotated[str, StringConstraints(max_length=2_000)] | None = None

    @field_validator("effective_at")
    @classmethod
    def require_timezone(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("effective_at must include a timezone")
        return value


class OpeningStockOut(BaseModel):
    journal_entry_id: uuid.UUID
    stock_movement_ids: list[uuid.UUID]
    product_id: uuid.UUID
    stock_quantity: Decimal
