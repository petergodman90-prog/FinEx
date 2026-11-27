// =========================================
// FINEX SIDEBAR TOGGLE
// =========================================

const dashboardLayout = document.querySelector(".dashboard-layout");
const sidebarToggle = document.getElementById("sidebar-toggle");
const compactSidebarToggle = document.getElementById("compact-sidebar-toggle");

if (dashboardLayout && sidebarToggle) {
    const savedState = localStorage.getItem("finex-sidebar-collapsed");

    // Restore the user's previous preference.
    if (savedState === "true") {
        dashboardLayout.classList.add("sidebar-collapsed");
    }

    function updateSidebarButton() {
        const isCollapsed =
            dashboardLayout.classList.contains("sidebar-collapsed");

        sidebarToggle.setAttribute(
            "aria-expanded",
            String(!isCollapsed)
        );

        sidebarToggle.setAttribute(
            "aria-label",
            isCollapsed ? "Expand sidebar" : "Collapse sidebar"
        );

        sidebarToggle.setAttribute(
            "title",
            isCollapsed ? "Expand sidebar" : "Collapse sidebar"
        );

        if (compactSidebarToggle) {
            compactSidebarToggle.checked = isCollapsed;
            compactSidebarToggle.setAttribute(
                "aria-checked",
                String(isCollapsed)
            );
        }

        document.querySelectorAll(".nav-link").forEach((link) => {
            const label = link.querySelector(".nav-label");

            if (!label) {
                return;
            }

            if (isCollapsed) {
                link.setAttribute("title", label.textContent.trim());
            } else {
                link.removeAttribute("title");
            }
        });
    }

    sidebarToggle.addEventListener("click", () => {
        dashboardLayout.classList.toggle("sidebar-collapsed");

        const isCollapsed =
            dashboardLayout.classList.contains("sidebar-collapsed");

        localStorage.setItem(
            "finex-sidebar-collapsed",
            String(isCollapsed)
        );

        sidebarToggle.classList.remove("is-toggling");
        void sidebarToggle.offsetWidth;
        sidebarToggle.classList.add("is-toggling");

        window.setTimeout(() => {
            sidebarToggle.classList.remove("is-toggling");
        }, 520);

        updateSidebarButton();
    });

    if (compactSidebarToggle) {
        compactSidebarToggle.addEventListener("change", function () {
            dashboardLayout.classList.toggle(
                "sidebar-collapsed",
                this.checked
            );
            localStorage.setItem(
                "finex-sidebar-collapsed",
                String(this.checked)
            );
            updateSidebarButton();
        });
    }

    updateSidebarButton();
}
// =========================================
// FINEX SIDEBAR ACTIVE NAVIGATION
// =========================================

const navLinks = document.querySelectorAll(
    ".sidebar-nav .nav-link, .sidebar-bottom .nav-link:not(.logout-link)"
);

navLinks.forEach((link) => {
    link.addEventListener("click", () => {
        // Remove the active effect from every navigation link
        navLinks.forEach((navLink) => {
            navLink.classList.remove("active");
        });

        // Apply the liquid-glass effect to the clicked link
        link.classList.add("active");
    });
});

// =========================================
// SETTINGS CATEGORY NAVIGATION
// =========================================

(function () {
    const tabList = document.querySelector("[data-settings-tabs]");
    if (!tabList) return;

    const tabs = Array.from(tabList.querySelectorAll('[role="tab"]'));
    if (!tabs.length) return;

    function updateTabOrientation() {
        const isHorizontal = window.matchMedia("(max-width: 900px)").matches;
        tabList.setAttribute("aria-orientation", isHorizontal ? "horizontal" : "vertical");
    }

    function activateTab(tab, updateLocation) {
        tabs.forEach(function (item) {
            const isSelected = item === tab;
            item.setAttribute("aria-selected", String(isSelected));
            item.tabIndex = isSelected ? 0 : -1;

            const panel = document.getElementById(item.getAttribute("aria-controls"));
            if (panel) panel.hidden = !isSelected;
        });

        if (updateLocation && tab.hash && window.location.hash !== tab.hash) {
            window.history.replaceState(null, "", tab.hash);
        }
    }

    const initialTab = tabs.find(function (tab) {
        return tab.hash === window.location.hash;
    }) || tabs[0];

    updateTabOrientation();
    activateTab(initialTab, false);

    tabList.addEventListener("click", function (event) {
        const tab = event.target.closest('[role="tab"]');
        if (!tab || !tabs.includes(tab)) return;

        event.preventDefault();
        activateTab(tab, true);
    });

    tabList.addEventListener("keydown", function (event) {
        const currentTab = event.target.closest('[role="tab"]');
        if (!currentTab) return;

        const currentIndex = tabs.indexOf(currentTab);
        const isHorizontal = tabList.getAttribute("aria-orientation") === "horizontal";
        let nextIndex = currentIndex;

        if (event.key === "Home") {
            nextIndex = 0;
        } else if (event.key === "End") {
            nextIndex = tabs.length - 1;
        } else if (isHorizontal && event.key === "ArrowRight") {
            nextIndex = (currentIndex + 1) % tabs.length;
        } else if (isHorizontal && event.key === "ArrowLeft") {
            nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
        } else if (!isHorizontal && event.key === "ArrowDown") {
            nextIndex = (currentIndex + 1) % tabs.length;
        } else if (!isHorizontal && event.key === "ArrowUp") {
            nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
        } else {
            return;
        }

        event.preventDefault();
        tabs[nextIndex].focus();
        activateTab(tabs[nextIndex], true);
    });

    window.addEventListener("resize", updateTabOrientation, { passive: true });
    window.addEventListener("hashchange", function () {
        const matchingTab = tabs.find(function (tab) {
            return tab.hash === window.location.hash;
        });
        if (matchingTab) activateTab(matchingTab, false);
    });
})();

// =========================================
// PRODUCTS & OPENING STOCK
// =========================================

(function () {
    "use strict";

    if (!document.body.classList.contains("dashboard-page")) return;

    const API = window.FinexAPI;
    const productsBody = document.getElementById("products-body");
    const listMessage = document.getElementById("product-list-message");
    const productDialog = document.getElementById("product-dialog");
    const productForm = document.getElementById("product-form");
    const productError = document.getElementById("product-form-error");
    const productSave = document.getElementById("product-save-button");
    const productTitle = document.getElementById("product-dialog-title");
    const productDescription = document.getElementById("product-dialog-description");
    const productSku = document.getElementById("product-sku");
    const productName = document.getElementById("product-name");
    const productUnit = document.getElementById("product-unit");
    const productSalePrice = document.getElementById("product-sale-price");
    const productCost = document.getElementById("product-cost");
    const productReorderPoint = document.getElementById("product-reorder-point");
    const productActiveField = document.getElementById("product-active-field");
    const productActive = document.getElementById("product-is-active");
    const stockDialog = document.getElementById("opening-stock-dialog");
    const stockForm = document.getElementById("opening-stock-form");
    const stockError = document.getElementById("opening-stock-error");
    const stockSave = document.getElementById("opening-stock-save-button");
    const stockProductName = document.getElementById("opening-stock-product-name");
    const stockQuantity = document.getElementById("opening-stock-quantity");
    const stockUnitCost = document.getElementById("opening-stock-unit-cost");
    const stockDate = document.getElementById("opening-stock-date");
    const stockMemo = document.getElementById("opening-stock-memo");
    let products = [];
    let editedProduct = null;
    let openingProduct = null;
    let openingIdempotencyKey = null;

    function localDateValue(date) {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    }

    function setError(element, message) {
        element.textContent = message;
        element.hidden = false;
    }

    function clearError(element) {
        element.textContent = "";
        element.hidden = true;
    }

    function showProductMessage(message, isError) {
        if (!listMessage) return;
        listMessage.textContent = message;
        listMessage.classList.toggle("is-error", Boolean(isError));
    }

    function showDialog(dialog) {
        if (dialog && typeof dialog.showModal === "function") dialog.showModal();
    }

    function closeDialog(dialog) {
        if (dialog && dialog.open) dialog.close();
    }

    function formatAmount(value) {
        const amount = Number(value);
        return Number.isFinite(amount)
            ? amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })
            : "—";
    }

    function makeCell(text, className) {
        const cell = document.createElement("td");
        if (className) cell.className = className;
        cell.textContent = text;
        return cell;
    }

    function renderProducts() {
        productsBody.replaceChildren();
        if (!products.length) {
            const row = document.createElement("tr");
            const cell = makeCell("No active products yet. Add a product to get started.");
            cell.colSpan = 4;
            row.append(cell);
            productsBody.append(row);
            return;
        }

        products.forEach(function (product) {
            const row = document.createElement("tr");
            const nameCell = document.createElement("td");
            nameCell.className = "product-name-cell";
            const name = document.createElement("strong");
            name.textContent = product.name;
            const sku = document.createElement("small");
            sku.textContent = `${product.sku} · ${product.unit}`;
            nameCell.append(name, sku);
            row.append(nameCell);
            row.append(makeCell(formatAmount(product.sale_price)));

            const stockCell = document.createElement("td");
            const stock = Number(product.stock_quantity || 0);
            stockCell.textContent = `${formatAmount(stock)} ${product.unit}`;
            if (stock <= Number(product.reorder_point || 0)) {
                const low = document.createElement("small");
                low.className = "product-stock-low";
                low.textContent = "Low stock";
                stockCell.append(document.createElement("br"), low);
            }
            row.append(stockCell);

            const actions = document.createElement("td");
            const actionWrap = document.createElement("div");
            actionWrap.className = "product-actions";
            const editButton = document.createElement("button");
            editButton.type = "button";
            editButton.className = "setting-button";
            editButton.textContent = "Edit";
            editButton.addEventListener("click", function () { openProductEditor(product); });
            const stockButton = document.createElement("button");
            stockButton.type = "button";
            stockButton.className = "setting-button";
            stockButton.textContent = "Opening stock";
            stockButton.addEventListener("click", function () { openStockEditor(product); });
            actionWrap.append(editButton, stockButton);
            actions.append(actionWrap);
            row.append(actions);
            productsBody.append(row);
        });
    }

    async function loadProducts() {
        productsBody.replaceChildren();
        const loading = document.createElement("tr");
        const cell = makeCell("Loading products…");
        cell.colSpan = 4;
        loading.append(cell);
        productsBody.append(loading);
        showProductMessage("Loading products…", false);
        try {
            const page = await API.request("/products?limit=200");
            products = Array.isArray(page.items) ? page.items : [];
            renderProducts();
            showProductMessage(`${page.total} active product${page.total === 1 ? "" : "s"}.`, false);
        } catch (error) {
            const row = document.createElement("tr");
            const errorCell = makeCell("Products could not be loaded.");
            errorCell.colSpan = 4;
            row.append(errorCell);
            productsBody.replaceChildren(row);
            showProductMessage(error.message || "Products could not be loaded.", true);
        }
    }

    function openProductEditor(product) {
        editedProduct = product || null;
        clearError(productError);
        productForm.reset();
        productActive.checked = true;
        productSku.readOnly = Boolean(product);
        productName.readOnly = Boolean(product);
        productUnit.readOnly = Boolean(product);
        productActiveField.hidden = !product;
        if (product) {
            productTitle.textContent = "Edit product";
            productDescription.textContent = "Update the selling price, cost, stock alert or active status.";
            productSku.value = product.sku;
            productName.value = product.name;
            productUnit.value = product.unit;
            productSalePrice.value = product.sale_price;
            productCost.value = product.cost;
            productReorderPoint.value = product.reorder_point;
            productActive.checked = product.is_active;
            productSave.textContent = "Save changes";
        } else {
            productTitle.textContent = "Add a product";
            productDescription.textContent = "Create a product with a selling price and stock alert level.";
            productSku.value = "";
            productName.value = "";
            productUnit.value = "each";
            productSalePrice.value = "";
            productCost.value = "0";
            productReorderPoint.value = "0";
            productSave.textContent = "Create product";
        }
        showDialog(productDialog);
        (product ? productSalePrice : productSku).focus();
    }

    function openStockEditor(product) {
        openingProduct = product;
        openingIdempotencyKey = crypto.randomUUID();
        clearError(stockError);
        stockForm.reset();
        stockDate.value = localDateValue(new Date());
        stockProductName.textContent = `${product.name} (${product.sku}) — enter the initial quantity and its unit cost.`;
        showDialog(stockDialog);
        stockQuantity.focus();
    }

    document.getElementById("add-product-button")?.addEventListener("click", function () {
        openProductEditor(null);
    });
    document.getElementById("quick-add-product")?.addEventListener("click", function () {
        document.getElementById("products")?.scrollIntoView({ behavior: "smooth", block: "start" });
        openProductEditor(null);
    });
    document.querySelectorAll("[data-close-product-dialog]").forEach(function (button) {
        button.addEventListener("click", function () { closeDialog(productDialog); });
    });
    document.querySelectorAll("[data-close-stock-dialog]").forEach(function (button) {
        button.addEventListener("click", function () { closeDialog(stockDialog); });
    });

    productForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        clearError(productError);
        const amountFields = [productSalePrice, productCost, productReorderPoint];
        if (amountFields.some(function (field) { return !field.value || !Number.isFinite(Number(field.value)) || Number(field.value) < 0; })) {
            setError(productError, "Enter valid non-negative selling price, cost and stock alert values.");
            return;
        }
        const creating = !editedProduct;
        const body = creating
            ? {
                sku: productSku.value.trim(),
                name: productName.value.trim(),
                unit: productUnit.value.trim(),
                sale_price: productSalePrice.value,
                cost: productCost.value,
                reorder_point: productReorderPoint.value
            }
            : {
                sale_price: productSalePrice.value,
                cost: productCost.value,
                reorder_point: productReorderPoint.value,
                is_active: productActive.checked
            };
        if (creating && (!body.sku || !body.name || !body.unit)) {
            setError(productError, "SKU, product name and unit are required.");
            return;
        }
        productSave.disabled = true;
        productSave.textContent = creating ? "Creating…" : "Saving…";
        try {
            await API.request(
                creating ? "/products" : `/products/${editedProduct.id}`,
                { method: creating ? "POST" : "PATCH", body: JSON.stringify(body) }
            );
            closeDialog(productDialog);
            await loadProducts();
            showProductMessage(creating ? "Product created." : "Product updated.", false);
        } catch (error) {
            setError(productError, error.message || "Could not save this product.");
        } finally {
            productSave.disabled = false;
            productSave.textContent = creating ? "Create product" : "Save changes";
        }
    });

    stockForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        clearError(stockError);
        const quantity = Number(stockQuantity.value);
        const unitCost = Number(stockUnitCost.value);
        if (!openingProduct || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitCost) || unitCost <= 0) {
            setError(stockError, "Enter a positive quantity and a positive unit cost.");
            return;
        }
        if (!stockDate.value) {
            setError(stockError, "Choose an effective date.");
            return;
        }
        stockSave.disabled = true;
        stockSave.textContent = "Recording…";
        const [year, month, day] = stockDate.value.split("-").map(Number);
        const effectiveAt = new Date(year, month - 1, day).toISOString();
        const body = {
            idempotency_key: openingIdempotencyKey,
            quantity: stockQuantity.value,
            unit_cost: stockUnitCost.value,
            effective_at: effectiveAt,
            memo: stockMemo.value.trim() || null
        };
        try {
            const result = await API.request(`/products/${openingProduct.id}/opening-stock`, {
                method: "POST",
                body: JSON.stringify(body)
            });
            openingIdempotencyKey = null;
            closeDialog(stockDialog);
            await loadProducts();
            showProductMessage(`Opening stock recorded. Available quantity: ${formatAmount(result.stock_quantity)} ${openingProduct.unit}.`, false);
        } catch (error) {
            setError(stockError, error.message || "Could not record opening stock. You can retry safely.");
        } finally {
            stockSave.disabled = false;
            stockSave.textContent = "Record opening stock";
        }
    });

    if (API && productsBody) loadProducts();
})();

// =========================================
// FINEX MOVING GLASS SELECTOR - SUMMARY CARDS
// =========================================

const summaryGrid = document.querySelector(".summary-grid");

if (summaryGrid) {
    const summaryCards = summaryGrid.querySelectorAll(".summary-card");

    if (summaryCards.length > 0) {
        // Create the moving glass element (hidden until a card is clicked).
        const glassSelector = document.createElement("div");
        glassSelector.className = "summary-selector";
        glassSelector.setAttribute("aria-hidden", "true");
        glassSelector.style.opacity = "0";

        summaryGrid.prepend(glassSelector);

        function moveGlassSelector(card) {
            const gridRect = summaryGrid.getBoundingClientRect();
            const cardRect = card.getBoundingClientRect();

            glassSelector.style.width = `${cardRect.width}px`;
            glassSelector.style.height = `${cardRect.height}px`;

            glassSelector.style.transform =
                `translate(${cardRect.left - gridRect.left}px, ` +
                `${cardRect.top - gridRect.top}px)`;

            glassSelector.style.opacity = "1";

            summaryCards.forEach((item) => {
                item.classList.toggle("is-selected", item === card);
            });
        }

        // Make the cards keyboard accessible.
        summaryCards.forEach((card) => {
            card.setAttribute("tabindex", "0");
            card.setAttribute("role", "button");

            card.addEventListener("click", () => {
                moveGlassSelector(card);
            });

            card.addEventListener("keydown", (event) => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    moveGlassSelector(card);
                }
            });
        });

        // Keep the selector aligned when the layout changes.
        window.addEventListener("resize", () => {
            const selectedCard =
                summaryGrid.querySelector(".summary-card.is-selected");

            if (selectedCard) {
                moveGlassSelector(selectedCard);
            }
        });
    }
}
// =========================================
// SOCIAL MEDIA DROPDOWN
// =========================================

const socialMediaToggle = document.getElementById("social-media-toggle");
const socialMediaSubmenu = document.getElementById("social-media-submenu");

if (socialMediaToggle && socialMediaSubmenu) {
    socialMediaToggle.addEventListener("click", () => {
        const isExpanded =
            socialMediaToggle.getAttribute("aria-expanded") === "true";

        socialMediaToggle.setAttribute("aria-expanded", String(!isExpanded));
        socialMediaSubmenu.hidden = isExpanded;
    });
}
const productsStockToggle = document.getElementById("products-stock-toggle");
const productsStockSubmenu = document.getElementById("products-stock-submenu");

if (productsStockToggle && productsStockSubmenu) {
    productsStockToggle.addEventListener("click", () => {
        const isExpanded =
            productsStockToggle.getAttribute("aria-expanded") === "true";

        productsStockToggle.setAttribute(
            "aria-expanded",
            String(!isExpanded)
        );

        productsStockSubmenu.hidden = isExpanded;
    });
}
// =========================================
// FINEX LIGHT MODE SETTING
// =========================================

const themeToggle = document.getElementById("light-mode-toggle");

function applyTheme(theme, persist) {
    const root = document.documentElement;
    const isLight = theme === "light";

    root.dataset.theme = isLight ? "light" : "dark";

    if (themeToggle) {
        themeToggle.checked = isLight;
        themeToggle.setAttribute("aria-checked", String(isLight));
    }

    if (persist) {
        try {
            localStorage.setItem("finex-theme", root.dataset.theme);
        } catch (error) {
            // Storage may be unavailable in private browsing.
        }
    }
}

if (themeToggle) {
    applyTheme(document.documentElement.dataset.theme, false);

    themeToggle.addEventListener("change", function () {
        applyTheme(this.checked ? "light" : "dark", true);
    });
}

// =========================================
// LIVE API DATA (auth guard, metrics, CRM, proposals)
// =========================================

(function () {
    "use strict";

    const API = window.FinexAPI;
    if (!API) {
        return;
    }

    const messageBox = document.getElementById("dashboard-message");
    const proposalFilterButtons = Array.from(
        document.querySelectorAll("[data-proposal-status]")
    );
    const proposalResultsCount = document.getElementById("proposals-results-count");
    const proposalPageStatus = document.getElementById("proposals-page-status");
    const proposalPreviousPage = document.getElementById("proposals-previous-page");
    const proposalNextPage = document.getElementById("proposals-next-page");
    const proposalDecisionDialog = document.getElementById("proposal-decision-dialog");
    const proposalDecisionTitle = document.getElementById("proposal-decision-title");
    const proposalDecisionDescription = document.getElementById("proposal-decision-description");
    const proposalDecisionVendor = document.getElementById("proposal-decision-vendor");
    const proposalDecisionAmount = document.getElementById("proposal-decision-amount");
    const proposalDecisionCurrency = document.getElementById("proposal-decision-currency");
    const proposalDecisionStatus = document.getElementById("proposal-decision-status");
    const proposalDecisionNote = document.getElementById("proposal-decision-note");
    const proposalDecisionNoteRequirement = document.getElementById("proposal-decision-note-requirement");
    const proposalDecisionNoteHelp = document.getElementById("proposal-decision-note-help");
    const proposalDecisionError = document.getElementById("proposal-decision-error");
    const proposalDecisionCloseButton = document.getElementById("proposal-decision-close");
    const proposalDecisionCancel = document.getElementById("proposal-decision-cancel");
    const proposalDecisionConfirm = document.getElementById("proposal-decision-confirm");
    const proposalApproverRoles = new Set(["owner", "admin", "manager"]);
    const EXPENSE_CATEGORY_LABELS = {
        rent: "Rent",
        utilities: "Utilities",
        salaries: "Salaries / payroll",
        marketing: "Marketing / advertising",
        bad_debt: "Bad debt",
        bank_charges: "Bank charges",
        inventory_variance: "Inventory variance",
        other: "Other / operating"
    };
    const EXPENSE_CATEGORY_ALIASES = {
        payroll: "salaries",
        wages: "salaries",
        advertising: "marketing",
        operating: "other"
    };
    const PROPOSAL_PAGE_SIZE = 20;
    const PROPOSAL_STATUS_VALUES = new Set([
        "pending",
        "approved",
        "rejected",
        "expired",
        "all"
    ]);
    let messageTimer = null;
    let canApproveProposals = false;
    let currentUserId = "";
    let proposalSubmitInProgress = false;
    let proposalDecisionInProgress = false;
    let proposalDecisionTarget = null;
    let proposalDecisionAction = "";
    let proposalStatusFilter = "pending";
    let proposalOffset = 0;
    let proposalPageLimit = PROPOSAL_PAGE_SIZE;
    let proposalTotal = 0;
    let proposalLoadState = "loading";
    let proposalRequestSequence = 0;
    let proposalActiveRequest = null;

    function showMessage(text, kind) {
        if (!messageBox) {
            return;
        }
        messageBox.textContent = text;
        messageBox.classList.toggle("is-error", kind === "error");
        messageBox.hidden = false;
        window.clearTimeout(messageTimer);
        messageTimer = window.setTimeout(function () {
            messageBox.hidden = true;
        }, kind === "error" ? 7000 : 3500);
    }

    function setText(id, value) {
        const element = document.getElementById(id);
        if (element) {
            element.textContent = value;
        }
    }

    function formatAmount(amount, currency) {
        if (amount === null || amount === undefined || amount === "") {
            return "—";
        }
        const value = Number(amount);
        if (Number.isNaN(value)) {
            return "—";
        }
        const code = currency ? String(currency).toUpperCase() : "";
        return `${value.toLocaleString(undefined, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        })}${code ? ` ${code}` : ""}`;
    }

    function formatDate(value) {
        if (!value) {
            return "—";
        }
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
    }

    function localDateValue(date) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
    }

    function formatReportDate(value) {
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
        if (!match) {
            return "—";
        }
        const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
        return date.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric"
        });
    }

    function formatReportPeriod(start, end) {
        return `${formatReportDate(start)} – ${formatReportDate(end)}`;
    }

    function formatDateTime(value) {
        if (!value) {
            return "—";
        }
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) {
            return "—";
        }
        return date.toLocaleString(undefined, {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    function emptyRow(body, columns, textText) {
        body.replaceChildren();
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = columns;
        cell.className = "live-empty";
        cell.textContent = textText;
        row.appendChild(cell);
        body.appendChild(row);
    }

    // A proposal is only posted after the backend supplies its journal entry.
    // Until then, approval is an authorisation step rather than a financial event.
    function describeProposalStatus(proposal) {
        const status = String(proposal.status || "").toLowerCase();

        if (proposal.posting_error || status === "posting_failed") {
            return {
                label: proposal.posting_retryable === true
                    ? "Posting failed — retry"
                    : "Posting failed",
                tone: "posting-failed"
            };
        }
        if (status === "applied" && proposal.journal_entry_id) {
            return { label: "Posted", tone: "applied" };
        }
        if (
            status === "approved" &&
            String(proposal.proposal_type || "").toLowerCase() === "manual"
        ) {
            return { label: "Approved — informational", tone: "approved" };
        }
        if (status === "approved" || status === "applied") {
            return { label: "Approved — posting pending", tone: "approved" };
        }
        if (status === "pending") {
            return { label: "Pending", tone: "pending" };
        }
        if (status === "rejected") {
            return { label: "Rejected", tone: "rejected" };
        }
        if (status === "expired") {
            return { label: "Expired", tone: "expired" };
        }
        return { label: "Status unavailable", tone: "unknown" };
    }

    function createProposalStatusPill(proposal) {
        const status = describeProposalStatus(proposal);
        const pill = document.createElement("span");
        pill.className = `status-pill status-${status.tone}`;
        pill.textContent = status.label;
        return pill;
    }

    function formatProposalType(value) {
        const text = String(value || "").trim();
        if (!text) {
            return "—";
        }
        return text.charAt(0).toUpperCase() + text.slice(1).replace(/_/g, " ");
    }

    function expenseCategoryLabel(value) {
        const key = String(value || "").trim().toLowerCase();
        const canonical = EXPENSE_CATEGORY_ALIASES[key] || key;
        return EXPENSE_CATEGORY_LABELS[canonical] || value || "—";
    }

    function formatUserId(value) {
        if (!value) {
            return "—";
        }
        if (currentUserId && String(value).toLowerCase() === currentUserId.toLowerCase()) {
            return "You";
        }
        return String(value);
    }

    function proposalPayload(proposal) {
        return proposal && proposal.payload && typeof proposal.payload === "object"
            ? proposal.payload
            : {};
    }

    function proposalAmount(proposal) {
        if (proposal.amount !== null && proposal.amount !== undefined && proposal.amount !== "") {
            return proposal.amount;
        }
        return proposalPayload(proposal).amount;
    }

    function proposalCurrency(proposal) {
        return proposal.currency || proposalPayload(proposal).currency || "";
    }

    function formatExpensePayment(payment) {
        if (!payment || typeof payment !== "object") {
            return "—";
        }
        const method = String(payment.method || "").toLowerCase();
        if (method === "cash") {
            return payment.cash_account_code
                ? `Cash (account ${payment.cash_account_code})`
                : "Cash";
        }
        if (method === "payable") {
            return payment.supplier_id
                ? `Payable (supplier ${payment.supplier_id})`
                : "Payable";
        }
        return method || "—";
    }

    function proposalCaption(proposal) {
        if (String(proposal.proposal_type || "").toLowerCase() !== "expense") {
            return formatProposalType(proposal.proposal_type);
        }
        const payload = proposalPayload(proposal);
        const parts = ["Expense"];
        if (payload.category) {
            parts.push(expenseCategoryLabel(payload.category));
        }
        if (payload.effective_at) {
            parts.push(formatDate(payload.effective_at));
        }
        return parts.join(" · ");
    }

    function appendProposalDetail(grid, label, value, options) {
        const item = document.createElement("div");
        item.className = "proposal-detail" + (options && options.wide ? " proposal-detail-wide" : "");

        const term = document.createElement("dt");
        term.textContent = label;

        const description = document.createElement("dd");
        if (value instanceof Node) {
            description.appendChild(value);
        } else if (value === null || value === undefined || value === "") {
            description.textContent = "—";
        } else {
            description.textContent = String(value);
        }

        item.append(term, description);
        grid.appendChild(item);
    }

    function renderProposalDetails(proposal) {
        const payload = proposalPayload(proposal);
        const isExpense = String(proposal.proposal_type || "").toLowerCase() === "expense";
        const grid = document.createElement("dl");
        grid.className = "proposal-details-grid";

        if (isExpense) {
            appendProposalDetail(grid, "Vendor / payee", payload.vendor || "—");
            appendProposalDetail(
                grid,
                "Amount",
                formatAmount(proposalAmount(proposal), proposalCurrency(proposal))
            );
            appendProposalDetail(grid, "Expense date", formatDate(payload.effective_at));
            appendProposalDetail(grid, "Category", expenseCategoryLabel(payload.category));
            appendProposalDetail(grid, "Payment", formatExpensePayment(payload.payment));
            appendProposalDetail(grid, "Description", payload.description || "—", { wide: true });
        } else {
            appendProposalDetail(grid, "Proposal type", formatProposalType(proposal.proposal_type));
            appendProposalDetail(
                grid,
                "Amount",
                formatAmount(proposalAmount(proposal), proposalCurrency(proposal))
            );
        }

        appendProposalDetail(grid, "Status", createProposalStatusPill(proposal));
        appendProposalDetail(grid, "Created", formatDateTime(proposal.created_at));
        appendProposalDetail(grid, "Created by", formatUserId(proposal.created_by_id));
        appendProposalDetail(grid, "Decided", formatDateTime(proposal.decided_at));
        appendProposalDetail(grid, "Decided by", formatUserId(proposal.decided_by_id));
        appendProposalDetail(
            grid,
            "Decision note",
            proposal.decision_note || "—",
            { wide: true }
        );
        if (proposal.posting_error_code || proposal.posting_error_message) {
            appendProposalDetail(grid, "Posting error code", proposal.posting_error_code || "—");
            appendProposalDetail(
                grid,
                "Posting error",
                proposal.posting_error_message || "—",
                { wide: true }
            );
            appendProposalDetail(
                grid,
                "Retryable",
                proposal.posting_retryable === true ? "Yes" : "No"
            );
        }

        return grid;
    }

    function handleAuthError(error) {
        if (error && (error.status === 401 || error.status === 403)) {
            window.location.replace("../index.html");
            return true;
        }
        return false;
    }

    let activeWorkspaceId = "";

    async function loadMe() {
        const me = await API.request("/auth/me");
        const fullName = me.user.full_name || "Business Owner";
        const email = me.user.email || "No email on file";
        const role = (me.role || "member").toLowerCase();
        const roleLabel = role.charAt(0).toUpperCase() + role.slice(1);
        canApproveProposals = proposalApproverRoles.has(role);
        currentUserId = me.user.id || "";

        setText("profile-name", fullName);
        setText("profile-avatar", fullName.charAt(0).toUpperCase());
        setText("profile-role", roleLabel);

        const membership = (me.memberships || []).find(function (item) {
            return item.org_id === me.active_org_id;
        });
        const orgName = membership ? membership.org_name : "Workspace";
        activeWorkspaceId = me.active_org_id || "";

        setText("workspace-name", orgName);
        setText("settings-identity", `${fullName} · ${email}`);
        setText("settings-role", roleLabel);
        setText("settings-workspace", orgName);
        setText("settings-workspace-id", activeWorkspaceId);
        setText(
            "settings-member-since",
            formatDate(membership ? membership.joined_at : me.user.created_at)
        );
        setText("logout-dialog-identity", email);

        const description = document.querySelector(".welcome-description");
        if (description) {
            description.textContent = `Here's what's happening at ${orgName} today.`;
        }
    }

    async function loadMetrics() {
        const metrics = await API.request("/dashboard/metrics");
        setText("live-customers", metrics.customers_total);
        setText("live-new-customers", metrics.customers_new_30d);
        setText("live-touchpoints", metrics.touchpoints_30d);
        setText("live-pending-proposals", metrics.proposals_pending);
        setText(
            "live-pending-amount",
            metrics.proposals_pending_amount
                ? `${formatAmount(metrics.proposals_pending_amount)} awaiting approval`
                : "Awaiting approval"
        );

        ["total-orders", "chart-total"].forEach(function (id) {
            setText(id, "—");
        });

        await loadFinancialSummary();
    }

    async function loadFinancialSummary() {
        const now = new Date();
        const start = localDateValue(new Date(now.getFullYear(), now.getMonth(), 1));
        const end = localDateValue(now);
        const valueIds = [
            "total-revenue",
            "total-expenses",
            "net-profit",
            "snapshot-revenue",
            "snapshot-expenses",
            "snapshot-profit"
        ];

        valueIds.forEach(function (id) {
            setText(id, "—");
        });
        setText("financial-summary-period", "Loading financial summary…");

        try {
            const summary = await API.request(
                `/dashboard/financial-summary?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`
            );
            const period = formatReportPeriod(summary.start_date, summary.end_date);
            const revenue = formatAmount(summary.revenue_total, summary.currency);
            const expenses = formatAmount(summary.total_expenses, summary.currency);
            const profit = formatAmount(summary.net_profit, summary.currency);

            setText("total-revenue", revenue);
            setText("total-expenses", expenses);
            setText("net-profit", profit);
            setText("snapshot-revenue", revenue);
            setText("snapshot-expenses", expenses);
            setText("snapshot-profit", profit);
            setText(
                "financial-summary-period",
                summary.has_activity
                    ? `Month to date · ${period}`
                    : `No posted financial activity · ${period}`
            );
        } catch (error) {
            valueIds.forEach(function (id) {
                setText(id, "—");
            });
            setText(
                "financial-summary-period",
                "Financial summary is unavailable. Refresh to try again."
            );
            if (!handleAuthError(error)) {
                showMessage("Financial summary could not be loaded.", "error");
            }
        }
    }

    function setProposalDecisionBusy(isBusy) {
        proposalDecisionInProgress = isBusy;
        if (proposalDecisionDialog) {
            proposalDecisionDialog.setAttribute("aria-busy", String(isBusy));
        }
        [proposalDecisionCloseButton, proposalDecisionCancel, proposalDecisionConfirm].forEach(
            function (button) {
                if (button) {
                    button.disabled = isBusy;
                }
            }
        );
        if (proposalDecisionNote) {
            proposalDecisionNote.disabled = isBusy;
        }
        if (proposalDecisionConfirm && proposalDecisionAction) {
            if (isBusy) {
                proposalDecisionConfirm.textContent =
                    proposalDecisionAction === "approve" ? "Approving…" : "Rejecting…";
            } else {
                proposalDecisionConfirm.textContent =
                    proposalDecisionAction === "approve"
                        ? "Approve proposal"
                        : "Reject proposal";
            }
        }
    }

    function clearProposalDecisionError() {
        if (proposalDecisionError) {
            proposalDecisionError.textContent = "";
            proposalDecisionError.hidden = true;
        }
        if (proposalDecisionNote) {
            proposalDecisionNote.removeAttribute("aria-invalid");
        }
    }

    function showProposalDecisionError(message, markNote) {
        if (markNote && proposalDecisionNote) {
            proposalDecisionNote.setAttribute("aria-invalid", "true");
            proposalDecisionNote.focus();
        }
        if (proposalDecisionError) {
            proposalDecisionError.textContent = message;
            proposalDecisionError.hidden = false;
        }
    }

    function setProposalDecisionNoteMode(decision) {
        const isReject = decision === "reject";
        if (proposalDecisionNote) {
            proposalDecisionNote.required = isReject;
            proposalDecisionNote.setAttribute("aria-required", String(isReject));
            proposalDecisionNote.placeholder = isReject
                ? "Explain why this proposal is being rejected"
                : "Add context for the audit trail (optional)";
        }
        if (proposalDecisionNoteRequirement) {
            proposalDecisionNoteRequirement.textContent = isReject
                ? "Required for rejection"
                : "Optional";
            proposalDecisionNoteRequirement.classList.toggle("is-required", isReject);
        }
        if (proposalDecisionNoteHelp) {
            proposalDecisionNoteHelp.textContent = isReject
                ? "A note is required when rejecting so the decision is auditable. Maximum 2,000 characters."
                : "Optional context for the audit trail. Maximum 2,000 characters.";
        }
    }

    function resetProposalDecisionDialog() {
        proposalDecisionTarget = null;
        proposalDecisionAction = "";
        if (proposalDecisionNote) {
            proposalDecisionNote.value = "";
            proposalDecisionNote.disabled = false;
            proposalDecisionNote.required = false;
            proposalDecisionNote.setAttribute("aria-required", "false");
            proposalDecisionNote.removeAttribute("aria-invalid");
        }
        if (proposalDecisionNoteRequirement) {
            proposalDecisionNoteRequirement.textContent = "Optional";
            proposalDecisionNoteRequirement.classList.remove("is-required");
        }
        if (proposalDecisionNoteHelp) {
            proposalDecisionNoteHelp.textContent =
                "Optional context for the audit trail. Maximum 2,000 characters.";
        }
        if (proposalDecisionError) {
            proposalDecisionError.textContent = "";
            proposalDecisionError.hidden = true;
        }
        if (proposalDecisionDialog) {
            proposalDecisionDialog.removeAttribute("aria-busy");
        }
        [proposalDecisionCloseButton, proposalDecisionCancel, proposalDecisionConfirm].forEach(
            function (button) {
                if (button) {
                    button.disabled = false;
                }
            }
        );
        if (proposalDecisionConfirm) {
            proposalDecisionConfirm.textContent = "Confirm decision";
            proposalDecisionConfirm.classList.remove("setting-button--danger");
        }
    }

    function closeProposalDecisionDialog(force) {
        if (!proposalDecisionDialog) {
            return;
        }
        if (proposalDecisionInProgress && !force) {
            return;
        }
        if (typeof proposalDecisionDialog.close === "function") {
            proposalDecisionDialog.close();
        } else {
            proposalDecisionDialog.removeAttribute("open");
            resetProposalDecisionDialog();
        }
    }

    function openProposalDecision(proposal, decision) {
        if (
            !proposalDecisionDialog ||
            proposalDecisionInProgress ||
            proposalDecisionDialog.open ||
            proposalDecisionDialog.hasAttribute("open")
        ) {
            return;
        }

        proposalDecisionTarget = proposal;
        proposalDecisionAction = decision;

        const payload = proposalPayload(proposal);
        const isExpense =
            String(proposal.proposal_type || "").toLowerCase() === "expense";
        const noun = isExpense ? "expense proposal" : "proposal";
        const actionLabel = decision === "approve" ? "Approve" : "Reject";

        if (proposalDecisionTitle) {
            proposalDecisionTitle.textContent = `${actionLabel} this ${noun}?`;
        }
        if (proposalDecisionDescription) {
            proposalDecisionDescription.textContent =
                decision === "approve"
                    ? `Approving authorises this ${noun} for posting. It does not automatically post it to the ledger.`
                    : "Rejecting closes this proposal. A reviewer note is required so the team can understand the decision.";
        }
        if (proposalDecisionVendor) {
            proposalDecisionVendor.textContent = payload.vendor || "—";
        }
        if (proposalDecisionAmount) {
            proposalDecisionAmount.textContent = formatAmount(
                proposalAmount(proposal)
            );
        }
        if (proposalDecisionCurrency) {
            const currency = proposalCurrency(proposal);
            proposalDecisionCurrency.textContent = currency
                ? String(currency).toUpperCase()
                : "—";
        }
        if (proposalDecisionStatus) {
            proposalDecisionStatus.replaceChildren(
                createProposalStatusPill(proposal)
            );
        }
        if (proposalDecisionNote) {
            proposalDecisionNote.value = "";
        }
        clearProposalDecisionError();
        setProposalDecisionNoteMode(decision);
        if (proposalDecisionConfirm) {
            proposalDecisionConfirm.textContent =
                decision === "approve" ? "Approve proposal" : "Reject proposal";
            proposalDecisionConfirm.classList.toggle(
                "setting-button--danger",
                decision === "reject"
            );
        }
        setProposalDecisionBusy(false);

        if (typeof proposalDecisionDialog.showModal === "function") {
            try {
                proposalDecisionDialog.showModal();
            } catch (error) {
                proposalDecisionDialog.setAttribute("open", "");
            }
        } else {
            proposalDecisionDialog.setAttribute("open", "");
        }
        if (proposalDecisionNote) {
            proposalDecisionNote.focus();
        }
    }

    async function submitProposalDecision() {
        if (
            proposalDecisionInProgress ||
            !proposalDecisionTarget ||
            !proposalDecisionAction
        ) {
            return;
        }

        clearProposalDecisionError();
        const note = proposalDecisionNote
            ? proposalDecisionNote.value.trim()
            : "";

        if (note.length > 2000) {
            showProposalDecisionError(
                "Reviewer note must be 2,000 characters or fewer.",
                true
            );
            return;
        }
        if (proposalDecisionAction === "reject" && !note) {
            showProposalDecisionError(
                "A reviewer note is required when rejecting a proposal.",
                true
            );
            return;
        }

        const proposal = proposalDecisionTarget;
        const decision = proposalDecisionAction;
        setProposalDecisionBusy(true);

        try {
            const decisionResult = await API.request(`/proposals/${proposal.id}/${decision}`, {
                method: "POST",
                body: JSON.stringify({ note: note })
            });

            closeProposalDecisionDialog(true);
            if (decision !== "approve") {
                showMessage("Proposal rejected.");
            } else if (
                decisionResult.status === "applied" &&
                decisionResult.journal_entry_id
            ) {
                showMessage("Proposal approved and posted.");
            } else if (
                String(decisionResult.proposal_type || "").toLowerCase() === "manual" &&
                decisionResult.status === "approved"
            ) {
                showMessage("Informational proposal approved; no ledger posting was needed.");
            } else if (
                decisionResult.status === "approved" &&
                decisionResult.posting_error_message
            ) {
                showMessage(
                    `Proposal approved, but posting failed: ${decisionResult.posting_error_message}`,
                    "error"
                );
            } else if (decisionResult.status === "approved") {
                showMessage("Proposal approved, but no journal entry was created.", "error");
            } else {
                showMessage("Proposal decision saved.");
            }

            try {
                await Promise.all([loadProposals(), loadMetrics()]);
            } catch (refreshError) {
                if (!handleAuthError(refreshError)) {
                    showMessage(
                        "Decision saved, but the dashboard could not be refreshed.",
                        "error"
                    );
                }
            }
        } catch (error) {
            if (!handleAuthError(error)) {
                showProposalDecisionError(
                    error.message || "Could not save the decision.",
                    false
                );
            }
        } finally {
            setProposalDecisionBusy(false);
        }
    }

    async function retryProposalPosting(proposal, button) {
        if (!proposal || !proposal.id || button.disabled) {
            return;
        }
        const originalText = button.textContent;
        button.disabled = true;
        button.textContent = "Retrying…";

        try {
            const result = await API.request(
                `/proposals/${proposal.id}/retry-posting`,
                { method: "POST" }
            );
            if (result.status === "applied" && result.journal_entry_id) {
                showMessage("Proposal posted to the ledger.");
            } else {
                showMessage(
                    result.posting_error_message || "Posting is still unavailable.",
                    "error"
                );
            }
            await Promise.all([loadProposals(), loadMetrics()]);
        } catch (error) {
            if (!handleAuthError(error)) {
                showMessage(error.message || "Could not retry ledger posting.", "error");
            }
        } finally {
            button.disabled = false;
            button.textContent = originalText;
        }
    }

    if (proposalDecisionDialog) {
        proposalDecisionCloseButton?.addEventListener("click", function () {
            closeProposalDecisionDialog();
        });
        proposalDecisionCancel?.addEventListener("click", function () {
            closeProposalDecisionDialog();
        });
        proposalDecisionConfirm?.addEventListener(
            "click",
            submitProposalDecision
        );
        proposalDecisionNote?.addEventListener(
            "input",
            clearProposalDecisionError
        );
        proposalDecisionDialog.addEventListener("cancel", function (event) {
            if (proposalDecisionInProgress) {
                event.preventDefault();
            }
        });
        proposalDecisionDialog.addEventListener("click", function (event) {
            if (
                event.target === proposalDecisionDialog &&
                !proposalDecisionInProgress
            ) {
                closeProposalDecisionDialog();
            }
        });
        proposalDecisionDialog.addEventListener(
            "close",
            resetProposalDecisionDialog
        );
    }

    function proposalEmptyMessage() {
        switch (proposalStatusFilter) {
            case "pending":
                return "No pending proposals to review.";
            case "approved":
                return "No approved proposals yet.";
            case "rejected":
                return "No rejected proposals yet.";
            case "expired":
                return "No expired proposals yet.";
            default:
                return "No proposals yet. Create one above.";
        }
    }

    function updateProposalFilterButtons() {
        proposalFilterButtons.forEach(function (button) {
            button.setAttribute(
                "aria-pressed",
                String(button.dataset.proposalStatus === proposalStatusFilter)
            );
        });
    }

    function updateProposalControls() {
        const totalPages = Math.max(1, Math.ceil(proposalTotal / proposalPageLimit));
        const currentPage = Math.min(
            totalPages,
            Math.floor(proposalOffset / proposalPageLimit) + 1
        );
        if (proposalPageStatus) {
            proposalPageStatus.textContent = proposalLoadState === "error"
                ? "Unavailable"
                : `Page ${currentPage} of ${totalPages}`;
        }
        if (proposalResultsCount) {
            if (proposalLoadState === "loading") {
                proposalResultsCount.textContent = "Loading proposals…";
            } else if (proposalLoadState === "error") {
                proposalResultsCount.textContent = "Unable to load proposals";
            } else if (proposalTotal === 0) {
                proposalResultsCount.textContent = "Showing 0 of 0";
            } else {
                const first = proposalOffset + 1;
                const last = Math.min(
                    proposalOffset + proposalPageLimit,
                    proposalTotal
                );
                proposalResultsCount.textContent = `Showing ${first}–${last} of ${proposalTotal}`;
            }
        }

        const unavailable = proposalLoadState !== "loaded";
        if (proposalPreviousPage) {
            proposalPreviousPage.disabled = unavailable || proposalOffset <= 0;
        }
        if (proposalNextPage) {
            proposalNextPage.disabled =
                unavailable || proposalOffset + proposalPageLimit >= proposalTotal;
        }
    }

    function renderProposalRows(body, proposals) {
        body.replaceChildren();
        proposals.forEach(function (proposal, index) {
            const row = document.createElement("tr");
            row.className = "proposal-row";

            const detailId = `proposal-detail-${proposal.id || index}`;

            const titleCell = document.createElement("td");
            titleCell.className = "proposal-title-cell";
            const title = document.createElement("strong");
            title.textContent = proposal.title;
            titleCell.appendChild(title);
            const type = document.createElement("div");
            type.className = "card-caption proposal-caption";
            type.textContent = proposalCaption(proposal);
            titleCell.appendChild(type);

            const amountCell = document.createElement("td");
            amountCell.className = "proposal-amount-cell";
            amountCell.textContent = formatAmount(
                proposalAmount(proposal),
                proposalCurrency(proposal)
            );

            const statusCell = document.createElement("td");
            statusCell.className = "proposal-status-cell";
            statusCell.appendChild(createProposalStatusPill(proposal));

            const actionCell = document.createElement("td");
            actionCell.className = "proposal-action-cell";
            const actions = document.createElement("div");
            actions.className = "live-table-actions";

            const detailButton = document.createElement("button");
            detailButton.type = "button";
            detailButton.className = "proposal-detail-toggle";
            detailButton.textContent = "Details";
            detailButton.setAttribute("aria-expanded", "false");
            detailButton.setAttribute("aria-controls", detailId);
            detailButton.setAttribute(
                "aria-label",
                `Show details for ${proposal.title || "proposal"}`
            );
            actions.appendChild(detailButton);

            if (proposal.status === "pending" && canApproveProposals) {
                const approveButton = document.createElement("button");
                approveButton.type = "button";
                approveButton.textContent = "Approve";
                approveButton.addEventListener("click", function () {
                    openProposalDecision(proposal, "approve");
                });

                const rejectButton = document.createElement("button");
                rejectButton.type = "button";
                rejectButton.textContent = "Reject";
                rejectButton.addEventListener("click", function () {
                    openProposalDecision(proposal, "reject");
                });

                actions.append(approveButton, rejectButton);
            } else if (proposal.status === "pending") {
                const reviewNote = document.createElement("span");
                reviewNote.className = "proposal-action-note";
                reviewNote.textContent = "Authorised review required";
                actions.appendChild(reviewNote);
            } else if (
                proposal.status === "approved" &&
                !proposal.journal_entry_id &&
                String(proposal.proposal_type || "").toLowerCase() !== "manual" &&
                proposal.posting_retryable !== false &&
                canApproveProposals
            ) {
                const retryButton = document.createElement("button");
                retryButton.type = "button";
                retryButton.textContent = "Retry posting";
                retryButton.addEventListener("click", function () {
                    retryProposalPosting(proposal, retryButton);
                });
                actions.appendChild(retryButton);
            }

            actionCell.appendChild(actions);

            const detailRow = document.createElement("tr");
            detailRow.className = "proposal-detail-row";
            detailRow.id = detailId;
            detailRow.hidden = true;

            const detailCell = document.createElement("td");
            detailCell.className = "proposal-detail-cell";
            detailCell.colSpan = 4;
            detailCell.appendChild(renderProposalDetails(proposal));
            detailRow.appendChild(detailCell);

            detailButton.addEventListener("click", function () {
                const isExpanded = detailButton.getAttribute("aria-expanded") === "true";
                detailButton.setAttribute("aria-expanded", String(!isExpanded));
                detailButton.textContent = isExpanded ? "Details" : "Hide details";
                detailButton.setAttribute(
                    "aria-label",
                    `${isExpanded ? "Show" : "Hide"} details for ${proposal.title || "proposal"}`
                );
                detailRow.hidden = isExpanded;
            });

            row.append(titleCell, amountCell, statusCell, actionCell);
            body.append(row, detailRow);
        });
    }

    async function loadProposals() {
        const body = document.getElementById("proposals-body");
        if (!body) {
            return;
        }

        const params = new URLSearchParams();
        if (proposalStatusFilter !== "all") {
            params.set("status", proposalStatusFilter);
        }
        params.set("limit", String(proposalPageLimit));
        params.set("offset", String(proposalOffset));
        const requestKey = params.toString();

        if (proposalActiveRequest && proposalActiveRequest.key === requestKey) {
            return proposalActiveRequest.promise;
        }

        const sequence = ++proposalRequestSequence;
        proposalLoadState = "loading";
        updateProposalControls();
        emptyRow(body, 4, "Loading proposals…");

        const promise = (async function () {
            try {
                const page = await API.request(`/proposals?${requestKey}`);
                if (sequence !== proposalRequestSequence) {
                    return;
                }

                const total = Number(page && page.total);
                const limit = Number(page && page.limit);
                const offset = Number(page && page.offset);
                const safeTotal = Number.isFinite(total) && total >= 0 ? total : 0;
                const safeLimit = Number.isFinite(limit) && limit > 0
                    ? limit
                    : PROPOSAL_PAGE_SIZE;
                const safeOffset = Number.isFinite(offset) && offset >= 0
                    ? offset
                    : 0;
                const lastOffset = Math.max(
                    0,
                    (Math.ceil(safeTotal / safeLimit) - 1) * safeLimit
                );

                if (safeOffset > lastOffset) {
                    proposalTotal = safeTotal;
                    proposalPageLimit = safeLimit;
                    proposalOffset = lastOffset;
                    return loadProposals();
                }

                proposalTotal = safeTotal;
                proposalPageLimit = safeLimit;
                proposalOffset = safeOffset;
                proposalLoadState = "loaded";
                updateProposalControls();

                if (!page || !Array.isArray(page.items) || page.items.length === 0) {
                    emptyRow(body, 4, proposalEmptyMessage());
                    return;
                }

                renderProposalRows(body, page.items);
            } catch (error) {
                if (sequence !== proposalRequestSequence) {
                    return;
                }
                proposalLoadState = "error";
                updateProposalControls();
                emptyRow(
                    body,
                    4,
                    error && error.message
                        ? `Could not load proposals: ${error.message}`
                        : "Could not load proposals. Try again."
                );
                throw error;
            } finally {
                if (
                    proposalActiveRequest &&
                    proposalActiveRequest.promise === promise
                ) {
                    proposalActiveRequest = null;
                }
            }
        })();

        proposalActiveRequest = { key: requestKey, promise };
        return promise;
    }

    proposalFilterButtons.forEach(function (button) {
        button.addEventListener("click", function () {
            const status = button.dataset.proposalStatus;
            if (
                !PROPOSAL_STATUS_VALUES.has(status) ||
                status === proposalStatusFilter
            ) {
                return;
            }
            proposalStatusFilter = status;
            proposalOffset = 0;
            updateProposalFilterButtons();
            refreshPanel(loadProposals);
        });
    });

    if (proposalPreviousPage) {
        proposalPreviousPage.addEventListener("click", function () {
            if (proposalLoadState !== "loaded" || proposalOffset <= 0) {
                return;
            }
            proposalOffset = Math.max(0, proposalOffset - proposalPageLimit);
            refreshPanel(loadProposals);
        });
    }

    if (proposalNextPage) {
        proposalNextPage.addEventListener("click", function () {
            if (
                proposalLoadState !== "loaded" ||
                proposalOffset + proposalPageLimit >= proposalTotal
            ) {
                return;
            }
            proposalOffset += proposalPageLimit;
            refreshPanel(loadProposals);
        });
    }

    updateProposalFilterButtons();
    updateProposalControls();

    async function loadAll() {
        try {
            await loadMe();
            await Promise.all([loadMetrics(), loadProposals()]);
        } catch (error) {
            if (!handleAuthError(error)) {
                showMessage(error.message || "Could not load workspace data.", "error");
            }
        }
    }

    const expenseForm = document.getElementById("expense-proposal-form");
    if (expenseForm) {
        const vendorInput = document.getElementById("expense-vendor");
        const amountInput = document.getElementById("expense-amount");
        const currencyInput = document.getElementById("expense-currency");
        const dateInput = document.getElementById("expense-date");
        const categoryInput = document.getElementById("expense-category");
        const descriptionInput = document.getElementById("expense-description");
        const paymentInput = document.getElementById("expense-payment-method");
        const errorBox = document.getElementById("expense-form-error");
        const submitButton = expenseForm.querySelector('button[type="submit"]');
        const defaultSubmitText = submitButton
            ? submitButton.textContent
            : "Create expense proposal";

        function localDateValue(date) {
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, "0");
            const day = String(date.getDate()).padStart(2, "0");
            return `${year}-${month}-${day}`;
        }

        function localIsoDateTime(date) {
            const offsetMinutes = -date.getTimezoneOffset();
            const sign = offsetMinutes >= 0 ? "+" : "-";
            const absoluteOffset = Math.abs(offsetMinutes);
            const offset = `${sign}${String(Math.floor(absoluteOffset / 60)).padStart(2, "0")}:${String(absoluteOffset % 60).padStart(2, "0")}`;
            return `${localDateValue(date)}T12:00:00${offset}`;
        }

        function setDefaultExpenseDate() {
            if (dateInput && !dateInput.value) {
                dateInput.value = localDateValue(new Date());
            }
        }

        function clearExpenseFieldErrors() {
            expenseForm.querySelectorAll('[aria-invalid="true"]').forEach(function (field) {
                field.removeAttribute("aria-invalid");
            });
        }

        function clearExpenseError() {
            clearExpenseFieldErrors();
            if (errorBox) {
                errorBox.textContent = "";
                errorBox.hidden = true;
            }
        }

        function showExpenseError(message, field) {
            clearExpenseFieldErrors();
            if (field) {
                field.setAttribute("aria-invalid", "true");
                field.focus();
            }
            if (errorBox) {
                errorBox.textContent = message;
                errorBox.hidden = false;
            }
        }

        function parseExpenseDate(value) {
            const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
            if (!match) {
                return null;
            }
            const year = Number(match[1]);
            const month = Number(match[2]);
            const day = Number(match[3]);
            const date = new Date(year, month - 1, day, 12, 0, 0, 0);
            if (
                date.getFullYear() !== year ||
                date.getMonth() !== month - 1 ||
                date.getDate() !== day
            ) {
                return null;
            }
            return date;
        }

        function readExpenseProposal() {
            const vendor = vendorInput ? vendorInput.value.trim() : "";
            const amountText = amountInput ? amountInput.value.trim() : "";
            const currency = currencyInput ? currencyInput.value.trim().toUpperCase() : "";
            const category = categoryInput ? categoryInput.value : "";
            const description = descriptionInput ? descriptionInput.value.trim() : "";
            const paymentMethod = paymentInput ? paymentInput.value : "cash";
            const dateValue = dateInput ? dateInput.value : "";

            if (!vendor) {
                showExpenseError("Enter the vendor or payee.", vendorInput);
                return null;
            }
            if (vendor.length > 200) {
                showExpenseError("Vendor/payee must be 200 characters or fewer.", vendorInput);
                return null;
            }
            if (!/^\d+(?:\.\d{1,2})?$/.test(amountText)) {
                showExpenseError(
                    "Enter a positive amount with up to two decimal places.",
                    amountInput
                );
                return null;
            }
            const amount = Number(amountText);
            if (!Number.isFinite(amount) || amount <= 0) {
                showExpenseError("Enter a positive amount.", amountInput);
                return null;
            }
            if (amount > 999999999999.99) {
                showExpenseError("Amount exceeds the supported proposal limit.", amountInput);
                return null;
            }
            if (!/^[A-Z]{3}$/.test(currency)) {
                showExpenseError(
                    "Enter a three-letter currency code, such as NGN.",
                    currencyInput
                );
                return null;
            }
            if (!Object.prototype.hasOwnProperty.call(EXPENSE_CATEGORY_LABELS, category)) {
                showExpenseError("Choose an expense category.", categoryInput);
                return null;
            }
            if (paymentMethod !== "cash") {
                showExpenseError(
                    "Only cash payment is supported in this stage.",
                    paymentInput
                );
                return null;
            }
            const effectiveAt = parseExpenseDate(dateValue);
            if (!effectiveAt) {
                showExpenseError("Choose a valid expense date.", dateInput);
                return null;
            }

            const amountValue = amount.toFixed(2);
            const payload = {
                amount: amountValue,
                currency: currency,
                effective_at: localIsoDateTime(effectiveAt),
                category: category,
                vendor: vendor,
                payment: {
                    method: "cash",
                    cash_account_code: "1000"
                }
            };
            if (description) {
                payload.description = description;
            }

            const titleBase = `Expense — ${vendor}`;
            const title = titleBase.length > 200
                ? `${titleBase.slice(0, 197)}...`
                : titleBase;

            return {
                proposal_type: "expense",
                title: title,
                amount: amountValue,
                currency: currency,
                source: "manual",
                payload: payload
            };
        }

        setDefaultExpenseDate();

        expenseForm.addEventListener("input", clearExpenseError);
        expenseForm.addEventListener("change", clearExpenseError);

        if (currencyInput) {
            currencyInput.addEventListener("input", function () {
                this.value = this.value.toUpperCase();
            });
        }

        expenseForm.addEventListener("submit", async function (event) {
            event.preventDefault();
            if (proposalSubmitInProgress) {
                return;
            }

            clearExpenseError();
            const requestBody = readExpenseProposal();
            if (!requestBody) {
                return;
            }

            proposalSubmitInProgress = true;
            expenseForm.setAttribute("aria-busy", "true");
            if (submitButton) {
                submitButton.disabled = true;
                submitButton.textContent = "Creating…";
            }

            try {
                await API.request("/proposals", {
                    method: "POST",
                    body: JSON.stringify(requestBody)
                });

                expenseForm.reset();
                setDefaultExpenseDate();
                clearExpenseError();
                showMessage("Expense proposal created.");

                try {
                    await Promise.all([loadProposals(), loadMetrics()]);
                } catch (refreshError) {
                    if (!handleAuthError(refreshError)) {
                        showMessage(
                            "Expense proposal created, but the dashboard could not be refreshed.",
                            "error"
                        );
                    }
                }
            } catch (error) {
                if (!handleAuthError(error)) {
                    const message = error.message || "Could not create the expense proposal.";
                    showExpenseError(message);
                    showMessage(message, "error");
                }
            } finally {
                proposalSubmitInProgress = false;
                expenseForm.removeAttribute("aria-busy");
                if (submitButton) {
                    submitButton.disabled = false;
                    submitButton.textContent = defaultSubmitText;
                }
            }
        });
    }

    async function refreshPanel(loader) {
        try {
            await loader();
        } catch (error) {
            if (!handleAuthError(error)) {
                showMessage(error.message || "Could not refresh data.", "error");
            }
        }
    }

    const refreshProposals = document.getElementById("refresh-proposals");
    if (refreshProposals) {
        refreshProposals.addEventListener("click", function () {
            refreshPanel(loadProposals);
        });
    }

    const logoutDialog = document.getElementById("logout-dialog");
    const logoutConfirm = document.getElementById("logout-confirm");
    const logoutError = document.getElementById("logout-dialog-error");
    let logoutBusy = false;

    function openLogoutDialog(event) {
        if (event) {
            event.preventDefault();
        }
        if (!logoutDialog) {
            return;
        }
        if (logoutError) {
            logoutError.hidden = true;
            logoutError.textContent = "";
        }
        if (typeof logoutDialog.showModal === "function") {
            logoutDialog.showModal();
        } else {
            logoutDialog.setAttribute("open", "");
        }
        document.getElementById("logout-cancel")?.focus();
    }

    function closeLogoutDialog() {
        if (!logoutDialog) {
            return;
        }
        if (typeof logoutDialog.close === "function") {
            logoutDialog.close();
        } else {
            logoutDialog.removeAttribute("open");
        }
    }

    document.querySelectorAll("#logout-link, [data-logout-trigger]").forEach(
        function (trigger) {
            trigger.addEventListener("click", openLogoutDialog);
        }
    );

    document.getElementById("logout-cancel")?.addEventListener(
        "click",
        closeLogoutDialog
    );
    document.getElementById("logout-dialog-close")?.addEventListener(
        "click",
        closeLogoutDialog
    );

    if (logoutDialog) {
        logoutDialog.addEventListener("click", function (event) {
            if (event.target === logoutDialog) {
                closeLogoutDialog();
            }
        });
        logoutDialog.addEventListener("close", function () {
            if (logoutError) {
                logoutError.hidden = true;
                logoutError.textContent = "";
            }
            if (logoutConfirm && !logoutBusy) {
                logoutConfirm.disabled = false;
                logoutConfirm.textContent = "Sign out";
            }
        });
    }

    if (logoutConfirm) {
        logoutConfirm.addEventListener("click", async function () {
            if (logoutBusy) {
                return;
            }
            logoutBusy = true;
            logoutConfirm.disabled = true;
            logoutConfirm.textContent = "Signing out...";
            if (logoutError) {
                logoutError.hidden = true;
            }

            try {
                await API.request("/auth/logout", { method: "POST" });
                window.location.assign("../index.html");
            } catch (error) {
                // An expired session still needs to leave the dashboard.
                if (error.status === 401) {
                    window.location.assign("../index.html");
                    return;
                }
                logoutBusy = false;
                logoutConfirm.disabled = false;
                logoutConfirm.textContent = "Sign out";
                if (logoutError) {
                    logoutError.textContent =
                        error.message || "Could not sign out. Please try again.";
                    logoutError.hidden = false;
                }
            }
        });
    }

    const copyWorkspaceButton = document.getElementById("copy-workspace-id");
    if (copyWorkspaceButton) {
        copyWorkspaceButton.addEventListener("click", async function () {
            if (!activeWorkspaceId) {
                showMessage("Workspace ID is still loading.", "error");
                return;
            }
            try {
                await navigator.clipboard.writeText(activeWorkspaceId);
                showMessage("Workspace ID copied.");
            } catch (error) {
                showMessage("Could not copy the workspace ID.", "error");
            }
        });
    }

    const profileSummary = document.getElementById("profile-summary");
    const administratorMenu = document.getElementById("administrator-menu");
    if (profileSummary && administratorMenu) {
        function closeAdministratorMenu(restoreFocus) {
            administratorMenu.hidden = true;
            profileSummary.setAttribute("aria-expanded", "false");
            if (restoreFocus) profileSummary.focus();
        }

        profileSummary.addEventListener("click", function () {
            const willOpen = administratorMenu.hidden;
            administratorMenu.hidden = !willOpen;
            profileSummary.setAttribute("aria-expanded", String(willOpen));
        });

        profileSummary.addEventListener("keydown", function (event) {
            if (event.key === "ArrowDown" && administratorMenu.hidden) {
                event.preventDefault();
                administratorMenu.hidden = false;
                profileSummary.setAttribute("aria-expanded", "true");
                administratorMenu.querySelector("a, button")?.focus();
            }
        });

        administratorMenu.addEventListener("click", function (event) {
            if (event.target.closest("a, button")) closeAdministratorMenu(false);
        });

        function closeMenuWhenFocusLeaves(event) {
            if (!event.relatedTarget || !event.relatedTarget.closest(".administrator-menu-wrap")) {
                closeAdministratorMenu(false);
            }
        }

        profileSummary.addEventListener("focusout", closeMenuWhenFocusLeaves);
        administratorMenu.addEventListener("focusout", closeMenuWhenFocusLeaves);

        document.addEventListener("click", function (event) {
            if (!event.target.closest(".administrator-menu-wrap")) {
                closeAdministratorMenu(false);
            }
        });

        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape" && !administratorMenu.hidden) {
                closeAdministratorMenu(true);
            }
        });
    }

    document.getElementById("notification-button")?.addEventListener(
        "click",
        function () {
            showMessage("You have no new notifications.");
        }
    );

    const dateElement = document.getElementById("current-date");
    if (dateElement) {
        dateElement.textContent = new Date().toLocaleDateString(undefined, {
            weekday: "short",
            day: "numeric",
            month: "short",
            year: "numeric"
        });
    }

    if (document.body.classList.contains("dashboard-page")) {
        loadAll();
    } else if (document.body.classList.contains("settings-page")) {
        loadMe().catch(function (error) {
            if (!handleAuthError(error)) {
                showMessage(error.message || "Could not load account settings.", "error");
                setText("settings-identity", "Account details are unavailable.");
                setText("settings-workspace", "Workspace details are unavailable.");
                setText("settings-workspace-id", "Workspace ID is unavailable.");
            }
        });
    }
})();
