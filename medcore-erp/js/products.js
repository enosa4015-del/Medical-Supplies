import { db, KEYS } from './storage.js';
import { generateId, formatCurrency, formatDate, escapeHtml, daysUntil, exportToCsv } from './utils.js';
import { UI } from './ui.js';

const CATEGORIES = [
  'Diagnostic Equipment',
  'Surgical Instruments',
  'PPE & Sterilization',
  'Wound Care & Bandages',
  'Syringes & Infusions',
  'Mobility & Rehabilitation',
  'Laboratory Supplies',
  'Other',
];

const UNITS = ['Piece', 'Box', 'Pack', 'Kit', 'Bottle', 'Roll', 'Carton'];

let state = {
  search: '',
  category: 'ALL',
  stockFilter: 'ALL',
  sortBy: 'newest',
  page: 1,
  pageSize: 10,
};

export function renderProducts(container) {
  const settings = db.getSettings();
  const products = db.getAll(KEYS.PRODUCTS);

  const filtered = products
    .filter((p) => {
      const q = state.search.toLowerCase();
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q);
      const matchesCat = state.category === 'ALL' || p.category === state.category;
      const matchesStock =
        state.stockFilter === 'ALL' ||
        (state.stockFilter === 'LOW' && p.currentStock > 0 && p.currentStock <= p.minStock) ||
        (state.stockFilter === 'OUT' && p.currentStock <= 0);
      return matchesSearch && matchesCat && matchesStock;
    })
    .sort((a, b) => {
      if (state.sortBy === 'name') return a.name.localeCompare(b.name);
      if (state.sortBy === 'price-asc') return a.sellingPrice - b.sellingPrice;
      if (state.sortBy === 'price-desc') return b.sellingPrice - a.sellingPrice;
      if (state.sortBy === 'stock-asc') return a.currentStock - b.currentStock;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

  const totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
  if (state.page > totalPages) state.page = totalPages;
  const paginated = filtered.slice((state.page - 1) * state.pageSize, state.page * state.pageSize);

  container.innerHTML = `
    <div class="module-toolbar">
      <div class="filter-group">
        <input type="search" id="prod-search" class="form-control" style="min-width:230px;" placeholder="Search product name or SKU..." value="${escapeHtml(state.search)}" />
        <select id="prod-cat-filter" class="form-select">
          <option value="ALL">All Categories</option>
          ${CATEGORIES.map((c) => `<option value="${c}" ${state.category === c ? 'selected' : ''}>${c}</option>`).join('')}
        </select>
        <select id="prod-stock-filter" class="form-select">
          <option value="ALL" ${state.stockFilter === 'ALL' ? 'selected' : ''}>All Stock Levels</option>
          <option value="LOW" ${state.stockFilter === 'LOW' ? 'selected' : ''}>Low Stock</option>
          <option value="OUT" ${state.stockFilter === 'OUT' ? 'selected' : ''}>Out of Stock</option>
        </select>
        <select id="prod-sort" class="form-select">
          <option value="newest" ${state.sortBy === 'newest' ? 'selected' : ''}>Sort: Newest</option>
          <option value="name" ${state.sortBy === 'name' ? 'selected' : ''}>Sort: Name (A–Z)</option>
          <option value="price-asc" ${state.sortBy === 'price-asc' ? 'selected' : ''}>Price: Low to High</option>
          <option value="price-desc" ${state.sortBy === 'price-desc' ? 'selected' : ''}>Price: High to Low</option>
          <option value="stock-asc" ${state.sortBy === 'stock-asc' ? 'selected' : ''}>Stock: Lowest First</option>
        </select>
      </div>
      <div style="display:flex; gap:8px;">
        <button class="btn btn-secondary" id="prod-export-csv"><i data-lucide="download"></i> CSV</button>
        <button class="btn btn-accent" id="prod-add-btn"><i data-lucide="plus"></i> Add Product</button>
      </div>
    </div>

    <div class="card">
      <div class="table-responsive">
        ${
          paginated.length === 0
            ? `<div class="empty-state">
                <div class="empty-state-icon"><i data-lucide="package-open"></i></div>
                <h3>No medical products found</h3>
                <p style="color:var(--text-muted);">Add your first medical supply SKU or clear active filters.</p>
                <button class="btn btn-primary btn-sm" id="empty-add-prod">Add Product</button>
              </div>`
            : `<table class="data-table">
                <thead>
                  <tr>
                    <th>SKU / ID</th>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Cost / Price</th>
                    <th>Margin</th>
                    <th>Stock</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${paginated
                    .map((p) => {
                      const margin =
                        p.sellingPrice > 0
                          ? (((p.sellingPrice - p.purchasePrice) / p.sellingPrice) * 100).toFixed(1)
                          : '0.0';
                      const expDays = daysUntil(p.expiryDate);
                      const expBadge =
                        expDays !== null && expDays <= 30
                          ? `<span class="badge badge-danger" style="margin-left:4px;">Exp: ${formatDate(p.expiryDate)}</span>`
                          : '';
                      return `
                        <tr>
                          <td>
                            <div class="mono" style="font-weight:600; color:var(--navy-900);">${escapeHtml(p.sku)}</div>
                            <small class="mono" style="color:var(--text-muted);">${escapeHtml(p.id)}</small>
                          </td>
                          <td>
                            <strong>${escapeHtml(p.name)}</strong>${expBadge}
                            <div style="font-size:12px; color:var(--text-muted);">${escapeHtml(p.unit)}</div>
                          </td>
                          <td><span class="badge badge-neutral">${escapeHtml(p.category)}</span></td>
                          <td class="num">
                            <div style="font-weight:600;">${formatCurrency(p.sellingPrice, settings.currency)}</div>
                            <small style="color:var(--text-muted);">Cost: ${formatCurrency(p.purchasePrice, settings.currency)}</small>
                          </td>
                          <td class="num"><span class="badge ${Number(margin) >= 20 ? 'badge-teal' : 'badge-neutral'}">${margin}%</span></td>
                          <td class="num"><strong>${p.currentStock}</strong> <span style="color:var(--text-muted); font-size:12px;">(Min ${p.minStock})</span></td>
                          <td>${UI.stockBadge(p.currentStock, p.minStock)}</td>
                          <td>
                            <div class="row-actions">
                              <button class="icon-btn" title="View Details" data-view="${p.id}"><i data-lucide="eye"></i></button>
                              <button class="icon-btn" title="Edit Product" data-edit="${p.id}"><i data-lucide="pencil"></i></button>
                              <button class="icon-btn" title="Delete Product" data-delete="${p.id}" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
                            </div>
                          </td>
                        </tr>`;
                    })
                    .join('')}
                </tbody>
              </table>`
        }
      </div>
      ${
        filtered.length > 0
          ? `<div class="pagination-bar">
              <span>Showing ${(state.page - 1) * state.pageSize + 1}–${Math.min(state.page * state.pageSize, filtered.length)} of ${filtered.length} products</span>
              <div style="display:flex; gap:6px;">
                <button class="btn btn-secondary btn-sm" id="prod-prev" ${state.page <= 1 ? 'disabled' : ''}>Previous</button>
                <button class="btn btn-secondary btn-sm" id="prod-next" ${state.page >= totalPages ? 'disabled' : ''}>Next</button>
              </div>
            </div>`
          : ''
      }
    </div>
  `;

  // Bind controls
  document.getElementById('prod-search').addEventListener('input', (e) => {
    state.search = e.target.value;
    state.page = 1;
    renderProducts(container);
  });
  document.getElementById('prod-cat-filter').addEventListener('change', (e) => {
    state.category = e.target.value;
    state.page = 1;
    renderProducts(container);
  });
  document.getElementById('prod-stock-filter').addEventListener('change', (e) => {
    state.stockFilter = e.target.value;
    state.page = 1;
    renderProducts(container);
  });
  document.getElementById('prod-sort').addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    renderProducts(container);
  });

  document.getElementById('prod-add-btn').addEventListener('click', () => openProductModal());
  const emptyBtn = document.getElementById('empty-add-prod');
  if (emptyBtn) emptyBtn.addEventListener('click', () => openProductModal());

  document.getElementById('prod-export-csv').addEventListener('click', () => {
    exportToCsv(
      'medical_products.csv',
      ['Product ID', 'SKU', 'Name', 'Category', 'Purchase Price', 'Selling Price', 'Current Stock', 'Min Stock', 'Unit', 'Expiry Date'],
      filtered.map((p) => [p.id, p.sku, p.name, p.category, p.purchasePrice, p.sellingPrice, p.currentStock, p.minStock, p.unit, p.expiryDate || ''])
    );
    UI.toast('Products exported to CSV.');
  });

  const prevBtn = document.getElementById('prod-prev');
  const nextBtn = document.getElementById('prod-next');
  if (prevBtn) prevBtn.addEventListener('click', () => { state.page--; renderProducts(container); });
  if (nextBtn) nextBtn.addEventListener('click', () => { state.page++; renderProducts(container); });

  container.querySelectorAll('[data-view]').forEach((btn) =>
    btn.addEventListener('click', () => openProductDetails(btn.dataset.view))
  );
  container.querySelectorAll('[data-edit]').forEach((btn) =>
    btn.addEventListener('click', () => openProductModal(db.getById(KEYS.PRODUCTS, btn.dataset.edit)))
  );
  container.querySelectorAll('[data-delete]').forEach((btn) =>
    btn.addEventListener('click', () => deleteProduct(btn.dataset.delete))
  );
}

export function openProductModal(existing = null) {
  const isEdit = Boolean(existing);
  const settings = db.getSettings();

  UI.openModal({
    title: isEdit ? `Edit Product — ${existing.sku}` : 'Add New Medical Product',
    bodyHtml: `
      <form id="product-form" class="form-grid" novalidate>
        <div class="form-group">
          <label class="form-label">Product Name <span class="req">*</span></label>
          <input type="text" name="name" class="form-control" required value="${escapeHtml(existing?.name || '')}" placeholder="e.g., Sterile Surgical Gloves (Size M)" />
          <span class="form-error" data-err="name"></span>
        </div>
        <div class="form-group">
          <label class="form-label">SKU / Product Code <span class="req">*</span></label>
          <input type="text" name="sku" class="form-control mono" required value="${escapeHtml(existing?.sku || '')}" placeholder="e.g., MED-GLV-001" />
          <span class="form-error" data-err="sku"></span>
        </div>
        <div class="form-group">
          <label class="form-label">Category <span class="req">*</span></label>
          <select name="category" class="form-select">
            ${CATEGORIES.map((c) => `<option value="${c}" ${existing?.category === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Unit <span class="req">*</span></label>
          <select name="unit" class="form-select">
            ${UNITS.map((u) => `<option value="${u}" ${existing?.unit === u ? 'selected' : ''}>${u}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Purchase Price (${settings.currency}) <span class="req">*</span></label>
          <input type="number" step="0.01" min="0" name="purchasePrice" class="form-control num" required value="${existing?.purchasePrice ?? ''}" />
          <span class="form-error" data-err="purchasePrice"></span>
        </div>
        <div class="form-group">
          <label class="form-label">Selling Price (${settings.currency}) <span class="req">*</span></label>
          <input type="number" step="0.01" min="0" name="sellingPrice" class="form-control num" required value="${existing?.sellingPrice ?? ''}" />
          <span class="form-error" data-err="sellingPrice"></span>
        </div>
        <div class="form-group">
          <label class="form-label">${isEdit ? 'Current Stock (Managed via Inventory)' : 'Initial Stock Quantity *'}</label>
          <input type="number" min="0" step="1" name="currentStock" class="form-control num" ${isEdit ? 'readonly style="background:var(--bg-subtle);"' : ''} value="${existing?.currentStock ?? 0}" />
          <span class="form-error" data-err="currentStock"></span>
        </div>
        <div class="form-group">
          <label class="form-label">Minimum Stock Alert Level <span class="req">*</span></label>
          <input type="number" min="0" step="1" name="minStock" class="form-control num" value="${existing?.minStock ?? settings.lowStockThreshold}" />
        </div>
        <div class="form-group">
          <label class="form-label">Expiry Date (Optional)</label>
          <input type="date" name="expiryDate" class="form-control" value="${existing?.expiryDate || ''}" />
        </div>
        <div class="form-group">
          <label class="form-label">Product Image URL (Optional)</label>
          <input type="url" name="imageUrl" class="form-control" value="${escapeHtml(existing?.imageUrl || '')}" placeholder="https://..." />
        </div>
        <div class="form-group full-width">
          <label class="form-label">Description / Specifications</label>
          <textarea name="description" rows="2" class="form-control" placeholder="Sterilization grade, material, box count...">${escapeHtml(existing?.description || '')}</textarea>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="prod-cancel-modal">Cancel</button>
      <button type="submit" form="product-form" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Create Product'}</button>
    `,
    onMount(dialog) {
      dialog.querySelector('#prod-cancel-modal').onclick = () => UI.closeModal();
      dialog.querySelector('#product-form').onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const name = fd.get('name').trim();
        const sku = fd.get('sku').trim().toUpperCase();
        const purchasePrice = Number(fd.get('purchasePrice'));
        const sellingPrice = Number(fd.get('sellingPrice'));
        const currentStock = Math.max(0, Math.floor(Number(fd.get('currentStock'))));
        const minStock = Math.max(0, Math.floor(Number(fd.get('minStock'))));

        // Validation
        dialog.querySelectorAll('.form-error').forEach((el) => (el.textContent = ''));
        let valid = true;

        if (!name) {
          dialog.querySelector('[data-err="name"]').textContent = 'Product name is required.';
          valid = false;
        }
        if (!sku) {
          dialog.querySelector('[data-err="sku"]').textContent = 'SKU is required.';
          valid = false;
        } else {
          const duplicate = db
            .getAll(KEYS.PRODUCTS)
            .find((p) => p.sku.toUpperCase() === sku && p.id !== existing?.id);
          if (duplicate) {
            dialog.querySelector('[data-err="sku"]').textContent = `SKU "${sku}" is already assigned to ${duplicate.name}.`;
            valid = false;
          }
        }
        if (Number.isNaN(purchasePrice) || purchasePrice < 0) {
          dialog.querySelector('[data-err="purchasePrice"]').textContent = 'Enter a valid purchase cost.';
          valid = false;
        }
        if (Number.isNaN(sellingPrice) || sellingPrice < 0) {
          dialog.querySelector('[data-err="sellingPrice"]').textContent = 'Enter a valid selling price.';
          valid = false;
        }
        if (!valid) return;

        const payload = {
          name,
          sku,
          category: fd.get('category'),
          unit: fd.get('unit'),
          purchasePrice,
          sellingPrice,
          minStock,
          expiryDate: fd.get('expiryDate') || '',
          imageUrl: fd.get('imageUrl').trim(),
          description: fd.get('description').trim(),
        };

        if (isEdit) {
          db.update(KEYS.PRODUCTS, existing.id, payload);
          UI.toast(`Updated ${name}.`);
        } else {
          const newProduct = {
            id: generateId('PRD'),
            ...payload,
            currentStock,
            createdAt: new Date().toISOString(),
          };
          db.insert(KEYS.PRODUCTS, newProduct);
          if (currentStock > 0) {
            db.recordStockMovement({
              productId: newProduct.id,
              productName: newProduct.name,
              sku: newProduct.sku,
              type: 'IN',
              quantity: currentStock,
              previousStock: 0,
              newStock: currentStock,
              reason: 'Initial opening stock',
            });
          }
          UI.toast(`Created product ${name} (${sku}).`);
        }
        UI.closeModal();
      };
    },
  });
}

function openProductDetails(id) {
  const p = db.getById(KEYS.PRODUCTS, id);
  if (!p) return;
  const settings = db.getSettings();
  const margin = p.sellingPrice > 0 ? (((p.sellingPrice - p.purchasePrice) / p.sellingPrice) * 100).toFixed(1) : '0.0';

  UI.openModal({
    title: `${p.name} (${p.sku})`,
    bodyHtml: `
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:14px;">
        <div><small style="color:var(--text-muted);">Product ID</small><div class="mono">${escapeHtml(p.id)}</div></div>
        <div><small style="color:var(--text-muted);">Category</small><div>${escapeHtml(p.category)}</div></div>
        <div><small style="color:var(--text-muted);">Purchase Price</small><div class="num">${formatCurrency(p.purchasePrice, settings.currency)}</div></div>
        <div><small style="color:var(--text-muted);">Selling Price</small><div class="num"><strong>${formatCurrency(p.sellingPrice, settings.currency)}</strong> (${margin}% margin)</div></div>
        <div><small style="color:var(--text-muted);">Current Stock</small><div><strong>${p.currentStock} ${escapeHtml(p.unit)}</strong> (Min: ${p.minStock})</div></div>
        <div><small style="color:var(--text-muted);">Expiry Date</small><div>${formatDate(p.expiryDate)}</div></div>
        <div style="grid-column:1/-1;"><small style="color:var(--text-muted);">Description</small><div>${escapeHtml(p.description || 'No description provided.')}</div></div>
      </div>
    `,
    footerHtml: `<button class="btn btn-primary" id="close-prod-view">Close</button>`,
    onMount(d) {
      d.querySelector('#close-prod-view').onclick = () => UI.closeModal();
    },
  });
}

async function deleteProduct(id) {
  const p = db.getById(KEYS.PRODUCTS, id);
  if (!p) return;
  const ok = await UI.confirm({
    title: 'Delete Product',
    message: `Delete "${p.name}" (${p.sku}) from the active catalog? Historical orders containing this item will remain intact.`,
  });
  if (!ok) return;
  db.remove(KEYS.PRODUCTS, id);
  UI.toast('Product removed from catalog.', 'warning');
}