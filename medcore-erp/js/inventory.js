import { db, KEYS } from './storage.js';
import { formatCurrency, formatDateTime, formatDate, escapeHtml, daysUntil, exportToCsv } from './utils.js';
import { UI } from './ui.js';

export function renderInventory(container) {
  const settings = db.getSettings();
  const products = db.getAll(KEYS.PRODUCTS);
  const movements = db.getAll(KEYS.MOVEMENTS);

  const totalStockValue = products.reduce(
    (sum, p) => sum + Number(p.purchasePrice) * Number(p.currentStock),
    0
  );
  const totalUnits = products.reduce((sum, p) => sum + Number(p.currentStock), 0);
  const lowStockCount = products.filter((p) => p.currentStock > 0 && p.currentStock <= p.minStock).length;
  const outOfStockCount = products.filter((p) => p.currentStock <= 0).length;
  const expiringProducts = products.filter((p) => {
    const d = daysUntil(p.expiryDate);
    return d !== null && d <= 60;
  });

  container.innerHTML = `
    <section class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Total Stock Valuation</span>
          <div class="kpi-icon teal"><i data-lucide="wallet"></i></div>
        </div>
        <div class="kpi-value num">${formatCurrency(totalStockValue, settings.currency)}</div>
        <div class="kpi-sub">Calculated at purchase cost</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Available Units</span>
          <div class="kpi-icon blue"><i data-lucide="boxes"></i></div>
        </div>
        <div class="kpi-value num">${totalUnits.toLocaleString()}</div>
        <div class="kpi-sub">Across ${products.length} SKUs</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Low / Out of Stock</span>
          <div class="kpi-icon amber"><i data-lucide="alert-circle"></i></div>
        </div>
        <div class="kpi-value num">${lowStockCount} / ${outOfStockCount}</div>
        <div class="kpi-sub">${lowStockCount} low, ${outOfStockCount} depleted</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Expiring Within 60 Days</span>
          <div class="kpi-icon ${expiringProducts.length > 0 ? 'red' : 'navy'}"><i data-lucide="calendar-clock"></i></div>
        </div>
        <div class="kpi-value num">${expiringProducts.length}</div>
        <div class="kpi-sub">Requires batch rotation</div>
      </div>
    </section>

    <div class="module-toolbar">
      <h2 class="card-title">Current Stock Levels & Quick Adjustments</h2>
      <div style="display:flex; gap:8px;">
        <button class="btn btn-secondary" id="inv-export-movements"><i data-lucide="download"></i> Export Movements CSV</button>
        <button class="btn btn-accent" id="inv-adjust-btn"><i data-lucide="sliders-horizontal"></i> Record Stock Movement</button>
      </div>
    </div>

    <div class="card" style="margin-bottom:22px;">
      <div class="table-responsive">
        ${
          products.length === 0
            ? `<div class="empty-state"><p style="color:var(--text-muted);">No products in inventory.</p></div>`
            : `<table class="data-table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Product</th>
                    <th>Current Stock</th>
                    <th>Min Stock</th>
                    <th>Stock Value</th>
                    <th>Expiry</th>
                    <th>Status</th>
                    <th>Quick Adjust</th>
                  </tr>
                </thead>
                <tbody>
                  ${products
                    .map((p) => {
                      const val = Number(p.purchasePrice) * Number(p.currentStock);
                      return `
                        <tr>
                          <td class="mono">${escapeHtml(p.sku)}</td>
                          <td><strong>${escapeHtml(p.name)}</strong></td>
                          <td class="num" style="font-weight:700;">${p.currentStock} ${escapeHtml(p.unit)}</td>
                          <td class="num">${p.minStock}</td>
                          <td class="num">${formatCurrency(val, settings.currency)}</td>
                          <td>${formatDate(p.expiryDate)}</td>
                          <td>${UI.stockBadge(p.currentStock, p.minStock)}</td>
                          <td>
                            <button class="btn btn-secondary btn-sm" data-adjust-id="${p.id}">Adjust</button>
                          </td>
                        </tr>`;
                    })
                    .join('')}
                </tbody>
              </table>`
        }
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Stock Movement Audit History (${movements.length})</h2>
      </div>
      <div class="table-responsive">
        ${
          movements.length === 0
            ? `<div class="empty-state"><p style="color:var(--text-muted);">No stock movements recorded yet.</p></div>`
            : `<table class="data-table">
                <thead>
                  <tr>
                    <th>Movement ID</th>
                    <th>Date & Time</th>
                    <th>Product</th>
                    <th>Type</th>
                    <th>Qty</th>
                    <th>Prev → New</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  ${movements
                    .slice(0, 50)
                    .map((m) => {
                      const badgeCls =
                        m.type === 'IN' ? 'badge-success' : m.type === 'OUT' ? 'badge-danger' : 'badge-info';
                      return `
                        <tr>
                          <td class="mono" style="font-size:12px;">${escapeHtml(m.id)}</td>
                          <td>${formatDateTime(m.createdAt)}</td>
                          <td><strong>${escapeHtml(m.productName)}</strong> <small class="mono" style="color:var(--text-muted);">(${escapeHtml(m.sku)})</small></td>
                          <td><span class="badge ${badgeCls}">${escapeHtml(m.type)}</span></td>
                          <td class="num" style="font-weight:600;">${m.type === 'IN' ? '+' : m.type === 'OUT' ? '-' : ''}${m.quantity}</td>
                          <td class="mono">${m.previousStock} → <strong>${m.newStock}</strong></td>
                          <td>${escapeHtml(m.reason)}</td>
                        </tr>`;
                    })
                    .join('')}
                </tbody>
              </table>`
        }
      </div>
    </div>
  `;

  document.getElementById('inv-adjust-btn').addEventListener('click', () => openStockAdjustmentModal());
  container.querySelectorAll('[data-adjust-id]').forEach((btn) =>
    btn.addEventListener('click', () => openStockAdjustmentModal(btn.dataset.adjustId))
  );

  document.getElementById('inv-export-movements').addEventListener('click', () => {
    exportToCsv(
      'stock_movements.csv',
      ['Movement ID', 'Date', 'SKU', 'Product', 'Type', 'Quantity', 'Previous Stock', 'New Stock', 'Reason'],
      movements.map((m) => [m.id, m.createdAt, m.sku, m.productName, m.type, m.quantity, m.previousStock, m.newStock, m.reason])
    );
    UI.toast('Stock movements exported to CSV.');
  });
}

function openStockAdjustmentModal(preselectedProductId = null) {
  const products = db.getAll(KEYS.PRODUCTS);
  if (products.length === 0) {
    UI.toast('Add products before adjusting inventory.', 'warning');
    return;
  }

  UI.openModal({
    title: 'Record Stock Movement',
    bodyHtml: `
      <form id="stock-move-form" class="form-grid" novalidate>
        <div class="form-group full-width">
          <label class="form-label">Select Product <span class="req">*</span></label>
          <select name="productId" class="form-select">
            ${products
              .map(
                (p) =>
                  `<option value="${p.id}" ${p.id === preselectedProductId ? 'selected' : ''}>${escapeHtml(p.name)} (${escapeHtml(p.sku)}) — Current: ${p.currentStock} ${escapeHtml(p.unit)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Movement Type <span class="req">*</span></label>
          <select name="type" class="form-select" id="mov-type-select">
            <option value="IN">IN — Add Restock / Purchase</option>
            <option value="OUT">OUT — Remove Damaged / Expired</option>
            <option value="ADJUSTMENT">ADJUSTMENT — Set Exact Stock Count</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" id="mov-qty-label">Quantity <span class="req">*</span></label>
          <input type="number" step="1" min="0" name="quantity" class="form-control num" required value="1" />
        </div>
        <div class="form-group full-width">
          <label class="form-label">Reason / Reference <span class="req">*</span></label>
          <input type="text" name="reason" class="form-control" required placeholder="e.g., Supplier shipment #402, Physical stocktake, Expired batch" />
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="mov-cancel">Cancel</button>
      <button type="submit" form="stock-move-form" class="btn btn-primary">Apply Movement</button>
    `,
    onMount(dialog) {
      const typeSel = dialog.querySelector('#mov-type-select');
      const qtyLabel = dialog.querySelector('#mov-qty-label');
      typeSel.onchange = () => {
        qtyLabel.innerHTML =
          typeSel.value === 'ADJUSTMENT'
            ? 'New Exact Stock Quantity <span class="req">*</span>'
            : 'Quantity <span class="req">*</span>';
      };

      dialog.querySelector('#mov-cancel').onclick = () => UI.closeModal();
      dialog.querySelector('#stock-move-form').onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const product = db.getById(KEYS.PRODUCTS, fd.get('productId'));
        const type = fd.get('type');
        const qty = Math.floor(Number(fd.get('quantity')));
        const reason = fd.get('reason').trim();

        if (!product || Number.isNaN(qty) || qty < 0 || !reason) {
          UI.toast('Please fill in all fields with valid quantities.', 'error');
          return;
        }

        const prevStock = Number(product.currentStock);
        let newStock = prevStock;

        if (type === 'IN') {
          if (qty <= 0) return UI.toast('Quantity to add must be at least 1.', 'error');
          newStock = prevStock + qty;
        } else if (type === 'OUT') {
          if (qty <= 0) return UI.toast('Quantity to remove must be at least 1.', 'error');
          if (prevStock < qty) {
            return UI.toast(`Cannot remove ${qty} units; only ${prevStock} available.`, 'error');
          }
          newStock = prevStock - qty;
        } else {
          newStock = qty;
        }

        db.update(KEYS.PRODUCTS, product.id, { currentStock: newStock });
        db.recordStockMovement({
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          type,
          quantity: type === 'ADJUSTMENT' ? Math.abs(newStock - prevStock) : qty,
          previousStock: prevStock,
          newStock,
          reason,
        });

        UI.toast(`Stock updated for ${product.name} (${prevStock} → ${newStock}).`);
        UI.closeModal();
      };
    },
  });
}