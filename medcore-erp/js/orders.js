import { db, KEYS } from './storage.js';
import { generateId, formatCurrency, formatDate, escapeHtml, exportToCsv } from './utils.js';
import { UI } from './ui.js';

const ORDER_STATUSES = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
const COMMITTED_STATUSES = new Set(['Confirmed', 'Processing', 'Shipped', 'Delivered']);
const PAYMENT_STATUSES = ['Unpaid', 'Partially Paid', 'Paid'];

let state = {
  search: '',
  status: 'ALL',
  payment: 'ALL',
  dateFrom: '',
  dateTo: '',
};

export function renderOrders(container, options = {}) {
  const settings = db.getSettings();
  const orders = db.getAll(KEYS.ORDERS);

  const filtered = orders
    .filter((o) => {
      const q = state.search.toLowerCase();
      const matchSearch =
        !q ||
        o.id.toLowerCase().includes(q) ||
        (o.customerName || '').toLowerCase().includes(q);
      const matchStatus = state.status === 'ALL' || o.orderStatus === state.status;
      const matchPay = state.payment === 'ALL' || o.paymentStatus === state.payment;
      const d = (o.orderDate || '').slice(0, 10);
      const matchFrom = !state.dateFrom || d >= state.dateFrom;
      const matchTo = !state.dateTo || d <= state.dateTo;
      return matchSearch && matchStatus && matchPay && matchFrom && matchTo;
    })
    .sort((a, b) => new Date(b.orderDate) - new Date(a.orderDate));

  container.innerHTML = `
    <div class="module-toolbar">
      <div class="filter-group">
        <input type="search" id="ord-search" class="form-control" style="min-width:210px;" placeholder="Search Order ID or Customer..." value="${escapeHtml(state.search)}" />
        <select id="ord-status-filter" class="form-select">
          <option value="ALL">All Order Statuses</option>
          ${ORDER_STATUSES.map((s) => `<option value="${s}" ${state.status === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
        <select id="ord-pay-filter" class="form-select">
          <option value="ALL">All Payments</option>
          ${PAYMENT_STATUSES.map((p) => `<option value="${p}" ${state.payment === p ? 'selected' : ''}>${p}</option>`).join('')}
        </select>
        <input type="date" id="ord-date-from" class="form-control" title="From Date" value="${state.dateFrom}" />
        <input type="date" id="ord-date-to" class="form-control" title="To Date" value="${state.dateTo}" />
      </div>
      <div style="display:flex; gap:8px;">
        <button class="btn btn-secondary" id="ord-export-csv"><i data-lucide="download"></i> CSV</button>
        <button class="btn btn-accent" id="ord-add-btn"><i data-lucide="plus"></i> Create Order</button>
      </div>
    </div>

    <div class="card">
      <div class="table-responsive">
        ${
          filtered.length === 0
            ? `<div class="empty-state">
                <div class="empty-state-icon"><i data-lucide="shopping-cart"></i></div>
                <h3>No orders found</h3>
                <p style="color:var(--text-muted);">Create a new customer order to start tracking fulfillment and revenue.</p>
                <button class="btn btn-primary btn-sm" id="empty-add-ord">Create Order</button>
              </div>`
            : `<table class="data-table">
                <thead>
                  <tr>
                    <th>Order ID</th>
                    <th>Customer</th>
                    <th>Date</th>
                    <th>Items</th>
                    <th>Grand Total</th>
                    <th>Order Status</th>
                    <th>Payment</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${filtered
                    .map(
                      (o) => `
                    <tr>
                      <td class="mono" style="font-weight:600; color:var(--navy-900);">${escapeHtml(o.id)}</td>
                      <td><strong>${escapeHtml(o.customerName)}</strong></td>
                      <td>${formatDate(o.orderDate)}</td>
                      <td class="num">${(o.items || []).length} line(s)</td>
                      <td class="num" style="font-weight:700;">${formatCurrency(o.grandTotal, settings.currency)}</td>
                      <td>
                        <select class="form-select quick-status-select" data-order-id="${o.id}" style="height:30px; font-size:12px; padding:0 8px;">
                          ${ORDER_STATUSES.map((s) => `<option value="${s}" ${o.orderStatus === s ? 'selected' : ''}>${s}</option>`).join('')}
                        </select>
                      </td>
                      <td>${UI.paymentStatusBadge(o.paymentStatus)}</td>
                      <td>
                        <div class="row-actions">
                          <button class="icon-btn" title="View Order" data-view="${o.id}"><i data-lucide="eye"></i></button>
                          <button class="icon-btn" title="Edit Order" data-edit="${o.id}"><i data-lucide="pencil"></i></button>
                          <button class="icon-btn" title="Print Invoice" data-print="${o.id}"><i data-lucide="printer"></i></button>
                        </div>
                      </td>
                    </tr>`
                    )
                    .join('')}
                </tbody>
              </table>`
        }
      </div>
    </div>
  `;

  document.getElementById('ord-search').addEventListener('input', (e) => {
    state.search = e.target.value;
    renderOrders(container);
  });
  document.getElementById('ord-status-filter').addEventListener('change', (e) => {
    state.status = e.target.value;
    renderOrders(container);
  });
  document.getElementById('ord-pay-filter').addEventListener('change', (e) => {
    state.payment = e.target.value;
    renderOrders(container);
  });
  document.getElementById('ord-date-from').addEventListener('change', (e) => {
    state.dateFrom = e.target.value;
    renderOrders(container);
  });
  document.getElementById('ord-date-to').addEventListener('change', (e) => {
    state.dateTo = e.target.value;
    renderOrders(container);
  });

  document.getElementById('ord-add-btn').addEventListener('click', () => openOrderModal());
  const emptyBtn = document.getElementById('empty-add-ord');
  if (emptyBtn) emptyBtn.addEventListener('click', () => openOrderModal());

  document.getElementById('ord-export-csv').addEventListener('click', () => {
    exportToCsv(
      'medical_orders.csv',
      ['Order ID', 'Customer', 'Date', 'Items Count', 'Discount', 'Shipping', 'Grand Total', 'Order Status', 'Payment Status'],
      filtered.map((o) => [o.id, o.customerName, o.orderDate, o.items.length, o.discount, o.shippingCost, o.grandTotal, o.orderStatus, o.paymentStatus])
    );
    UI.toast('Orders exported to CSV.');
  });

  // Inline status transitions with inventory validation
  container.querySelectorAll('.quick-status-select').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      const order = db.getById(KEYS.ORDERS, sel.dataset.orderId);
      if (!order) return;
      try {
        applyOrderPersistence({ ...order, orderStatus: e.target.value }, order);
        UI.toast(`Order ${order.id} updated to ${e.target.value}.`);
      } catch (err) {
        UI.toast(err.message, 'error');
        renderOrders(container);
      }
    });
  });

  container.querySelectorAll('[data-view]').forEach((b) =>
    b.addEventListener('click', () => openOrderDetails(b.dataset.view))
  );
  container.querySelectorAll('[data-edit]').forEach((b) =>
    b.addEventListener('click', () => openOrderModal(db.getById(KEYS.ORDERS, b.dataset.edit)))
  );
  container.querySelectorAll('[data-print]').forEach((b) =>
    b.addEventListener('click', () => printOrderInvoice(b.dataset.print))
  );

  if (options.openNewOrder) {
    openOrderModal();
  }
}

/**
 * Core Order + Inventory Transaction Handler
 * Enforces stock validation, single deduction on confirmation, delta adjustment on edit, and single restoration on cancellation.
 */
function applyOrderPersistence(nextOrder, prevOrder = null) {
  const wasCommitted = Boolean(prevOrder?.stockDeducted);
  const willBeCommitted = COMMITTED_STATUSES.has(nextOrder.orderStatus);

  // Build map of previously deducted quantities per productId
  const prevDeductedMap = new Map();
  if (wasCommitted && prevOrder) {
    prevOrder.items.forEach((item) => {
      prevDeductedMap.set(item.productId, (prevDeductedMap.get(item.productId) || 0) + item.quantity);
    });
  }

  // Build map of newly required quantities per productId
  const nextRequiredMap = new Map();
  if (willBeCommitted) {
    nextOrder.items.forEach((item) => {
      nextRequiredMap.set(item.productId, (nextRequiredMap.get(item.productId) || 0) + item.quantity);
    });
  }

  // Step 1: Validate net stock deltas across all affected products BEFORE mutating anything
  const allProductIds = new Set([...prevDeductedMap.keys(), ...nextRequiredMap.keys()]);
  const deltas = [];

  for (const productId of allProductIds) {
    const alreadyDeducted = prevDeductedMap.get(productId) || 0;
    const neededNow = nextRequiredMap.get(productId) || 0;
    const netChange = neededNow - alreadyDeducted; // positive = deduct more, negative = restore stock

    if (netChange === 0) continue;

    const product = db.getById(KEYS.PRODUCTS, productId);
    if (!product && netChange > 0) {
      throw new Error(`Product (${productId}) no longer exists in catalog and cannot be confirmed.`);
    }
    if (product && netChange > 0 && product.currentStock < netChange) {
      throw new Error(
        `Insufficient stock for "${product.name}" (${product.sku}). Available: ${product.currentStock}, Additional Needed: ${netChange}.`
      );
    }
    if (product) {
      deltas.push({ product, netChange });
    }
  }

  // Step 2: Apply stock mutations and record mandatory stock movements
  for (const { product, netChange } of deltas) {
    const previousStock = Number(product.currentStock);
    const newStock = previousStock - netChange;
    db.update(KEYS.PRODUCTS, product.id, { currentStock: newStock });

    db.recordStockMovement({
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      type: netChange > 0 ? 'OUT' : 'IN',
      quantity: Math.abs(netChange),
      previousStock,
      newStock,
      reason:
        nextOrder.orderStatus === 'Cancelled'
          ? `Order ${nextOrder.id} Cancelled (Stock Restored)`
          : `Order ${nextOrder.id} (${nextOrder.orderStatus})`,
    });
  }

  // Step 3: Save Order
  const finalOrder = {
    ...nextOrder,
    stockDeducted: willBeCommitted,
  };

  if (prevOrder) {
    db.update(KEYS.ORDERS, prevOrder.id, finalOrder);
  } else {
    db.insert(KEYS.ORDERS, finalOrder);
  }
}

export function openOrderModal(existing = null) {
  const isEdit = Boolean(existing);
  const customers = db.getAll(KEYS.CUSTOMERS);
  const products = db.getAll(KEYS.PRODUCTS);
  const settings = db.getSettings();

  if (customers.length === 0 || products.length === 0) {
    UI.toast('Please add at least one customer and one product before creating an order.', 'warning');
    return;
  }

  let draftItems = existing
    ? existing.items.map((i) => ({ ...i }))
    : [
        {
          productId: products[0].id,
          productName: products[0].name,
          sku: products[0].sku,
          unitPrice: Number(products[0].sellingPrice),
          quantity: 1,
          subtotal: Number(products[0].sellingPrice),
        },
      ];

  UI.openModal({
    title: isEdit ? `Edit Order — ${existing.id}` : 'Create New Customer Order',
    size: 'lg',
    bodyHtml: `
      <form id="order-form" novalidate>
        <div class="form-grid" style="margin-bottom:16px;">
          <div class="form-group">
            <label class="form-label">Customer <span class="req">*</span></label>
            <select name="customerId" class="form-select" required>
              ${customers
                .map(
                  (c) =>
                    `<option value="${c.id}" ${existing?.customerId === c.id ? 'selected' : ''}>${escapeHtml(c.fullName)} (${escapeHtml(c.customerType)})</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Order Date <span class="req">*</span></label>
            <input type="date" name="orderDate" class="form-control" value="${(existing?.orderDate || new Date().toISOString()).slice(0, 10)}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Order Status</label>
            <select name="orderStatus" class="form-select">
              ${ORDER_STATUSES.map((s) => `<option value="${s}" ${(existing?.orderStatus || 'Pending') === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Payment Status</label>
            <select name="paymentStatus" class="form-select">
              ${PAYMENT_STATUSES.map((p) => `<option value="${p}" ${(existing?.paymentStatus || 'Unpaid') === p ? 'selected' : ''}>${p}</option>`).join('')}
            </select>
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <strong style="font-size:13.5px;">Order Line Items</strong>
          <button type="button" class="btn btn-secondary btn-sm" id="add-order-line-btn"><i data-lucide="plus"></i> Add Product Line</button>
        </div>

        <div class="table-responsive" style="border:1px solid var(--border-color); border-radius:8px; margin-bottom:16px;">
          <table class="data-table">
            <thead>
              <tr>
                <th>Product</th>
                <th style="width:120px;">Unit Price</th>
                <th style="width:95px;">Qty</th>
                <th style="width:130px;">Subtotal</th>
                <th style="width:46px;"></th>
              </tr>
            </thead>
            <tbody id="order-items-tbody"></tbody>
          </table>
        </div>

        <div class="form-grid">
          <div class="form-group">
            <label class="form-label">Order Notes</label>
            <textarea name="notes" rows="3" class="form-control" placeholder="Delivery instructions, PO reference...">${escapeHtml(existing?.notes || '')}</textarea>
          </div>
          <div style="background:var(--bg-subtle); padding:14px; border-radius:10px; display:flex; flex-direction:column; gap:10px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span>Items Subtotal:</span>
              <strong class="num" id="ord-subtotal-display">0.00</strong>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
              <label>Discount (${settings.currency}):</label>
              <input type="number" step="0.01" min="0" name="discount" id="ord-discount-input" class="form-control num" style="width:120px; height:32px;" value="${existing?.discount ?? 0}" />
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
              <label>Shipping (${settings.currency}):</label>
              <input type="number" step="0.01" min="0" name="shippingCost" id="ord-shipping-input" class="form-control num" style="width:120px; height:32px;" value="${existing?.shippingCost ?? 0}" />
            </div>
            <div style="border-top:1px solid var(--border-color); padding-top:8px; display:flex; justify-content:space-between; font-size:15px;">
              <strong>Grand Total:</strong>
              <strong class="num" style="color:var(--medical-blue);" id="ord-grandtotal-display">0.00</strong>
            </div>
          </div>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="ord-cancel-modal">Cancel</button>
      <button type="submit" form="order-form" class="btn btn-primary">${isEdit ? 'Update Order' : 'Save Order'}</button>
    `,
    onMount(dialog) {
      const tbody = dialog.querySelector('#order-items-tbody');
      const discountInput = dialog.querySelector('#ord-discount-input');
      const shippingInput = dialog.querySelector('#ord-shipping-input');

      const recalcTotals = () => {
        const itemsSub = draftItems.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
        const discount = Math.max(0, Number(discountInput.value) || 0);
        const shipping = Math.max(0, Number(shippingInput.value) || 0);
        const grand = Math.max(0, itemsSub - discount + shipping);
        dialog.querySelector('#ord-subtotal-display').textContent = formatCurrency(itemsSub, settings.currency);
        dialog.querySelector('#ord-grandtotal-display').textContent = formatCurrency(grand, settings.currency);
      };

      const renderLines = () => {
        tbody.innerHTML = draftItems
          .map((item, idx) => {
            const sub = item.unitPrice * item.quantity;
            return `
              <tr>
                <td>
                  <select class="form-select line-prod-select" data-idx="${idx}" style="height:34px;">
                    ${products
                      .map(
                        (p) =>
                          `<option value="${p.id}" ${p.id === item.productId ? 'selected' : ''}>${escapeHtml(p.name)} (${escapeHtml(p.sku)}) — Stock: ${p.currentStock}</option>`
                      )
                      .join('')}
                  </select>
                </td>
                <td><input type="number" step="0.01" min="0" class="form-control num line-price-input" data-idx="${idx}" style="height:34px;" value="${item.unitPrice}" /></td>
                <td><input type="number" step="1" min="1" class="form-control num line-qty-input" data-idx="${idx}" style="height:34px;" value="${item.quantity}" /></td>
                <td class="num" style="font-weight:600;">${formatCurrency(sub, settings.currency)}</td>
                <td>
                  <button type="button" class="icon-btn line-del-btn" data-idx="${idx}" ${draftItems.length === 1 ? 'disabled' : ''} style="color:var(--danger);">
                    <i data-lucide="trash-2"></i>
                  </button>
                </td>
              </tr>`;
          })
          .join('');
        if (window.lucide) window.lucide.createIcons({ root: tbody });

        tbody.querySelectorAll('.line-prod-select').forEach((sel) => {
          sel.onchange = () => {
            const idx = Number(sel.dataset.idx);
            const p = db.getById(KEYS.PRODUCTS, sel.value);
            if (!p) return;
            draftItems[idx] = {
              productId: p.id,
              productName: p.name,
              sku: p.sku,
              unitPrice: Number(p.sellingPrice),
              quantity: draftItems[idx].quantity,
              subtotal: Number(p.sellingPrice) * draftItems[idx].quantity,
            };
            renderLines();
          };
        });

        tbody.querySelectorAll('.line-price-input').forEach((inp) => {
          inp.oninput = () => {
            const idx = Number(inp.dataset.idx);
            draftItems[idx].unitPrice = Math.max(0, Number(inp.value) || 0);
            recalcTotals();
          };
        });

        tbody.querySelectorAll('.line-qty-input').forEach((inp) => {
          inp.oninput = () => {
            const idx = Number(inp.dataset.idx);
            draftItems[idx].quantity = Math.max(1, Math.floor(Number(inp.value) || 1));
            recalcTotals();
          };
        });

        tbody.querySelectorAll('.line-del-btn').forEach((btn) => {
          btn.onclick = () => {
            draftItems.splice(Number(btn.dataset.idx), 1);
            renderLines();
          };
        });

        recalcTotals();
      };

      renderLines();

      dialog.querySelector('#add-order-line-btn').onclick = () => {
        const p = products[0];
        draftItems.push({
          productId: p.id,
          productName: p.name,
          sku: p.sku,
          unitPrice: Number(p.sellingPrice),
          quantity: 1,
          subtotal: Number(p.sellingPrice),
        });
        renderLines();
      };

      discountInput.oninput = recalcTotals;
      shippingInput.oninput = recalcTotals;
      dialog.querySelector('#ord-cancel-modal').onclick = () => UI.closeModal();

      dialog.querySelector('#order-form').onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const customer = db.getById(KEYS.CUSTOMERS, fd.get('customerId'));
        if (!customer) {
          UI.toast('Please select a valid customer.', 'error');
          return;
        }

        // Freeze item snapshots
        const finalizedItems = draftItems.map((it) => ({
          productId: it.productId,
          productName: it.productName,
          sku: it.sku,
          unitPrice: Number(it.unitPrice),
          quantity: Number(it.quantity),
          subtotal: Number((it.unitPrice * it.quantity).toFixed(2)),
        }));

        const itemsSubtotal = finalizedItems.reduce((s, i) => s + i.subtotal, 0);
        const discount = Math.max(0, Number(fd.get('discount')) || 0);
        const shippingCost = Math.max(0, Number(fd.get('shippingCost')) || 0);
        const grandTotal = Math.max(0, Number((itemsSubtotal - discount + shippingCost).toFixed(2)));

        const orderPayload = {
          id: existing ? existing.id : generateId('ORD'),
          customerId: customer.id,
          customerName: customer.fullName,
          customerPhone: customer.phone,
          customerAddress: customer.address,
          orderDate: new Date(fd.get('orderDate')).toISOString(),
          items: finalizedItems,
          itemsSubtotal,
          discount,
          shippingCost,
          grandTotal,
          paymentStatus: fd.get('paymentStatus'),
          orderStatus: fd.get('orderStatus'),
          notes: fd.get('notes').trim(),
          stockDeducted: existing ? existing.stockDeducted : false,
          createdAt: existing ? existing.createdAt : new Date().toISOString(),
        };

        try {
          applyOrderPersistence(orderPayload, existing);
          UI.toast(isEdit ? `Order ${orderPayload.id} updated.` : `Order ${orderPayload.id} created.`);
          UI.closeModal();
        } catch (err) {
          UI.toast(err.message, 'error');
        }
      };
    },
  });
}

function openOrderDetails(orderId) {
  const o = db.getById(KEYS.ORDERS, orderId);
  if (!o) return;
  const settings = db.getSettings();

  UI.openModal({
    title: `Order Details — ${o.id}`,
    size: 'lg',
    bodyHtml: `
      <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:12px; margin-bottom:16px; padding:14px; background:var(--bg-subtle); border-radius:10px;">
        <div>
          <small style="color:var(--text-muted);">Customer</small>
          <div><strong>${escapeHtml(o.customerName)}</strong></div>
          <small class="mono">${escapeHtml(o.customerPhone || '')} • ${escapeHtml(o.customerAddress || '')}</small>
        </div>
        <div>
          <small style="color:var(--text-muted);">Order Date</small>
          <div>${formatDate(o.orderDate)}</div>
          <div style="margin-top:4px;">${UI.orderStatusBadge(o.orderStatus)} ${UI.paymentStatusBadge(o.paymentStatus)}</div>
        </div>
      </div>

      <table class="data-table" style="margin-bottom:16px;">
        <thead><tr><th>SKU</th><th>Product</th><th>Unit Price</th><th>Qty</th><th>Subtotal</th></tr></thead>
        <tbody>
          ${o.items
            .map(
              (it) => `
            <tr>
              <td class="mono">${escapeHtml(it.sku)}</td>
              <td>${escapeHtml(it.productName)}</td>
              <td class="num">${formatCurrency(it.unitPrice, settings.currency)}</td>
              <td class="num">${it.quantity}</td>
              <td class="num"><strong>${formatCurrency(it.subtotal, settings.currency)}</strong></td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>

      <div style="display:flex; justify-content:space-between; align-items:flex-start;">
        <div style="max-width:55%;"><small style="color:var(--text-muted);">Notes:</small><p>${escapeHtml(o.notes || 'None')}</p></div>
        <div style="min-width:220px; display:flex; flex-direction:column; gap:6px; text-align:right;">
          <div>Subtotal: <strong class="num">${formatCurrency(o.itemsSubtotal, settings.currency)}</strong></div>
          <div>Discount: <span class="num">-${formatCurrency(o.discount, settings.currency)}</span></div>
          <div>Shipping: <span class="num">+${formatCurrency(o.shippingCost, settings.currency)}</span></div>
          <div style="font-size:16px; border-top:1px solid var(--border-color); padding-top:6px;">
            Grand Total: <strong class="num" style="color:var(--navy-900);">${formatCurrency(o.grandTotal, settings.currency)}</strong>
          </div>
        </div>
      </div>
    `,
    footerHtml: `
      <button class="btn btn-secondary" id="print-from-detail"><i data-lucide="printer"></i> Print Invoice</button>
      <button class="btn btn-primary" id="close-ord-detail">Close</button>
    `,
    onMount(d) {
      d.querySelector('#close-ord-detail').onclick = () => UI.closeModal();
      d.querySelector('#print-from-detail').onclick = () => printOrderInvoice(o.id);
    },
  });
}

export function printOrderInvoice(orderId) {
  const o = db.getById(KEYS.ORDERS, orderId);
  if (!o) return;
  const s = db.getSettings();
  const printArea = document.getElementById('print-invoice-container');

  printArea.innerHTML = `
    <div style="font-family:Inter, sans-serif; color:#0F172A; max-width:780px; margin:0 auto;">
      <div style="display:flex; justify-content:space-between; border-bottom:2px solid #0F2942; padding-bottom:18px; margin-bottom:22px;">
        <div>
          <h1 style="font-size:22px; color:#0F2942; margin-bottom:4px;">${escapeHtml(s.brandName)}</h1>
          <div style="font-size:13px; color:#475569;">${escapeHtml(s.address)}</div>
          <div style="font-size:13px; color:#475569;">Tel: ${escapeHtml(s.phone)}</div>
        </div>
        <div style="text-align:right;">
          <h2 style="font-size:20px; color:#0284C7; letter-spacing:0.04em;">INVOICE</h2>
          <div style="font-family:'JetBrains Mono', monospace; font-weight:700;">#${escapeHtml(o.id)}</div>
          <div style="font-size:13px; color:#475569;">Date: ${formatDate(o.orderDate)}</div>
          <div style="font-size:13px;">Status: <strong>${escapeHtml(o.paymentStatus)}</strong></div>
        </div>
      </div>

      <div style="margin-bottom:22px; background:#F8FAFC; padding:14px; border-radius:8px;">
        <div style="font-size:11px; text-transform:uppercase; color:#64748B; font-weight:700;">Bill To</div>
        <div style="font-size:15px; font-weight:700;">${escapeHtml(o.customerName)}</div>
        <div style="font-size:13px; color:#475569;">${escapeHtml(o.customerPhone || '')} — ${escapeHtml(o.customerAddress || '')}</div>
      </div>

      <table style="width:100%; border-collapse:collapse; margin-bottom:20px; font-size:13px;">
        <thead>
          <tr style="background:#0F2942; color:#FFFFFF;">
            <th style="padding:10px; text-align:left;">SKU</th>
            <th style="padding:10px; text-align:left;">Description</th>
            <th style="padding:10px; text-align:right;">Unit Price</th>
            <th style="padding:10px; text-align:right;">Qty</th>
            <th style="padding:10px; text-align:right;">Total</th>
          </tr>
        </thead>
        <tbody>
          ${o.items
            .map(
              (it) => `
            <tr style="border-bottom:1px solid #E2E8F0;">
              <td style="padding:10px; font-family:monospace;">${escapeHtml(it.sku)}</td>
              <td style="padding:10px;">${escapeHtml(it.productName)}</td>
              <td style="padding:10px; text-align:right;">${formatCurrency(it.unitPrice, s.currency)}</td>
              <td style="padding:10px; text-align:right;">${it.quantity}</td>
              <td style="padding:10px; text-align:right; font-weight:600;">${formatCurrency(it.subtotal, s.currency)}</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>

      <div style="display:flex; justify-content:flex-end; margin-bottom:30px;">
        <div style="width:260px; font-size:13.5px;">
          <div style="display:flex; justify-content:space-between; padding:4px 0;"><span>Subtotal:</span><span>${formatCurrency(o.itemsSubtotal, s.currency)}</span></div>
          <div style="display:flex; justify-content:space-between; padding:4px 0;"><span>Discount:</span><span>-${formatCurrency(o.discount, s.currency)}</span></div>
          <div style="display:flex; justify-content:space-between; padding:4px 0;"><span>Shipping:</span><span>+${formatCurrency(o.shippingCost, s.currency)}</span></div>
          <div style="display:flex; justify-content:space-between; padding:8px 0; border-top:2px solid #0F2942; font-size:16px; font-weight:700;">
            <span>Grand Total:</span><span>${formatCurrency(o.grandTotal, s.currency)}</span>
          </div>
        </div>
      </div>

      <div style="border-top:1px solid #CBD5E1; padding-top:12px; font-size:12px; color:#64748B; text-align:center;">
        ${escapeHtml(s.invoiceFooter)}
      </div>
    </div>
  `;

  window.print();
}