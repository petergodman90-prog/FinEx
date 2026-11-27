"""Organisation-scoped product and stock setup API."""

from __future__ import annotations

import uuid
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import TokenPayload
from app.core.dependencies import get_current_user, get_rls_session, require_permission
from app.schemas.common import Page
from app.schemas.product import (
    OpeningStockCreate,
    OpeningStockOut,
    ProductCreate,
    ProductOut,
    ProductUpdate,
    StockLevelOut,
)
from app.services import ledger_service, posting_service
from app.services.errors import ConflictError, DomainValidationError, NotFoundError
from app.services.posting_service import PostingError

router = APIRouter(prefix="/products", tags=["products"])


async def _product_out(session: AsyncSession, org_id: uuid.UUID, product) -> ProductOut:
    return ProductOut(
        id=product.id,
        sku=product.sku,
        name=product.name,
        unit=product.unit,
        sale_price=product.current_sale_price,
        cost=product.current_cost,
        reorder_point=product.reorder_point,
        is_active=product.is_active,
        stock_quantity=_stock_quantity(
            await ledger_service.stock_quantity(session, org_id, product.id)
        ),
    )


def _raise_posting_error(exc: PostingError) -> None:
    if exc.retryable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    if exc.code in {"cross_org", "product_not_found"}:
        raise NotFoundError("Product not found") from exc
    raise DomainValidationError(
        str(exc), details={"code": exc.code, **exc.details}
    ) from exc


def _stock_quantity(value: Decimal | int) -> Decimal:
    return Decimal(value).quantize(Decimal("0.0001"))


@router.get(
    "",
    response_model=Page[ProductOut],
    dependencies=[Depends(require_permission("products:read"))],
)
async def list_products(
    q: str | None = Query(None, max_length=200),
    limit: int = Query(100, ge=1, le=200),
    offset: int = Query(0, ge=0),
    user: TokenPayload = Depends(get_current_user),
    session: AsyncSession = Depends(get_rls_session),
) -> Page[ProductOut]:
    products, total = await ledger_service.list_products(
        session, user.org_id, search=q, limit=limit, offset=offset
    )
    stock_levels = await ledger_service.list_stock_levels(session, user.org_id)
    quantities = {level.product_id: level.quantity_on_hand for level in stock_levels}
    return Page[ProductOut](
        items=[
            ProductOut(
                id=product.id,
                sku=product.sku,
                name=product.name,
                unit=product.unit,
                sale_price=product.current_sale_price,
                cost=product.current_cost,
                reorder_point=product.reorder_point,
                is_active=product.is_active,
                stock_quantity=_stock_quantity(quantities.get(product.id, 0)),
            )
            for product in products
        ],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post(
    "",
    response_model=ProductOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_permission("products:write"))],
)
async def create_product(
    data: ProductCreate,
    user: TokenPayload = Depends(get_current_user),
    session: AsyncSession = Depends(get_rls_session),
) -> ProductOut:
    try:
        product_id = await posting_service.create_product(
            session,
            user.org_id,
            sku=data.sku.strip(),
            name=data.name.strip(),
            unit=data.unit.strip(),
            sale_price=data.sale_price,
            cost=data.cost,
            reorder_point=data.reorder_point,
            user_id=uuid.UUID(user.sub),
        )
    except PostingError as exc:
        if exc.code == "duplicate_posting":
            raise ConflictError("A product with this SKU already exists") from exc
        _raise_posting_error(exc)
    product = await ledger_service.get_product(session, user.org_id, product_id)
    assert product is not None
    return await _product_out(session, user.org_id, product)


@router.patch(
    "/{product_id}",
    response_model=ProductOut,
    dependencies=[Depends(require_permission("products:write"))],
)
async def update_product(
    product_id: uuid.UUID,
    data: ProductUpdate,
    user: TokenPayload = Depends(get_current_user),
    session: AsyncSession = Depends(get_rls_session),
) -> ProductOut:
    current = await ledger_service.get_product(session, user.org_id, product_id)
    if current is None:
        raise NotFoundError("Product not found")
    changes = data.model_dump(exclude_unset=True)
    if not changes:
        raise DomainValidationError("Provide at least one product field to update")
    try:
        await posting_service.update_product(
            session,
            user.org_id,
            product_id,
            sale_price=changes.get("sale_price"),
            cost=changes.get("cost"),
            reorder_point=changes.get("reorder_point"),
            is_active=changes.get("is_active"),
            user_id=uuid.UUID(user.sub),
        )
    except PostingError as exc:
        _raise_posting_error(exc)
    product = await ledger_service.get_product(session, user.org_id, product_id)
    assert product is not None
    return await _product_out(session, user.org_id, product)


@router.get(
    "/stock-levels",
    response_model=Page[StockLevelOut],
    dependencies=[Depends(require_permission("products:read"))],
)
async def get_stock_levels(
    limit: int = Query(100, ge=1, le=200),
    offset: int = Query(0, ge=0),
    user: TokenPayload = Depends(get_current_user),
    session: AsyncSession = Depends(get_rls_session),
) -> Page[StockLevelOut]:
    products, total = await ledger_service.list_products(
        session, user.org_id, limit=limit, offset=offset
    )
    existing_levels = {
        level.product_id: level
        for level in await ledger_service.list_stock_levels(session, user.org_id)
    }
    levels = []
    for product in products:
        level = existing_levels.get(product.id)
        levels.append(
            StockLevelOut(
                product_id=product.id,
                sku=product.sku,
                name=product.name,
                quantity_on_hand=level.quantity_on_hand if level else 0,
                reorder_point=product.reorder_point,
                needs_reorder=(
                    level.needs_reorder if level else product.reorder_point >= 0
                ),
            )
        )
    return Page[StockLevelOut](items=levels, total=total, limit=limit, offset=offset)


@router.post(
    "/{product_id}/opening-stock",
    response_model=OpeningStockOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_permission("stock:write"))],
)
async def record_opening_stock(
    product_id: uuid.UUID,
    data: OpeningStockCreate,
    user: TokenPayload = Depends(get_current_user),
    session: AsyncSession = Depends(get_rls_session),
) -> OpeningStockOut:
    product = await ledger_service.get_product(session, user.org_id, product_id)
    if product is None or not product.is_active:
        raise NotFoundError("Active product not found")
    try:
        result = await posting_service.post_opening_stock(
            session,
            org_id=user.org_id,
            idempotency_key=data.idempotency_key,
            payload={
                "effective_at": data.effective_at,
                "memo": data.memo,
                "lines": [
                    {
                        "product_id": str(product_id),
                        "quantity": str(data.quantity),
                        "unit_cost": str(data.unit_cost),
                    }
                ],
            },
            requested_by=uuid.UUID(user.sub),
            role=user.role,
        )
    except PostingError as exc:
        _raise_posting_error(exc)
    movement_ids = list(result.stock_movement_ids)
    if not movement_ids:
        movement_ids = await ledger_service.stock_movement_ids_for_source(
            session,
            user.org_id,
            product_id,
            source_type="opening_stock",
            source_id=data.idempotency_key,
        )
    return OpeningStockOut(
        journal_entry_id=result.journal_entry_id,
        stock_movement_ids=movement_ids,
        product_id=product_id,
        stock_quantity=await ledger_service.stock_quantity(
            session, user.org_id, product_id
        ),
    )
