import { db, KEYS } from './storage.js';
import { generateId, formatCurrency, formatDate, escapeHtml, exportToCsv } from './utils.js';
import { UI } from './ui.js';

const CUSTOMER_TYPES = ['Pharmacy', 'Hospital', 'Clinic', 'Individual', 'Other'];

let state = {
  search: '',
  type: 'ALL',
};

export function renderCustomers(container) {
  const settings = db.getSettings();
  const customers = db.getAll(KEYS.CUSTOMERS);
  const orders = db.getAll(KEYS.ORDERS);

  // Precompute customer order stats
  const statsMap = new Map();
  orders.forEach((o) => {
    const entry = statsMap.get(o.customerId) || { count: 0, spent: 0 };
    entry.count += 1;
    if (o.orderStatus !== 'Cancelled') {
      entry.spent += Number(o.grandTotal) || 0;
    }
    statsMap.set(o.customerId, entry);
  });

  const filtered = customers.filter((c) => {
    const q = state.search.toLowerCase();
    const matchSearch =
      !q ||
      c.fullName.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q) ||
      (c.address || '').toLowerCase().includes(q);
    const matchType = state.type === 'ALL' || c.customerType === state.type;
    return matchSearch && matchType;
  });

  container.innerHTML = `
    <div class="module-toolbar">
      <div class="filter-group">
        <input type="search" id="cust-search" class="form-control" style="min-width:250px;" placeholder="Search name, phone, email, address..." value="${escapeHtml(state.search)}" />
        <select id="cust-type-filter" class="form-select">
          <option value="ALL">All Customer Types</option>
          ${CUSTOMER_TYPES.map((t) => `<option value="${t}" ${state.type === t ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
      </div>
      <div style="display:flex; gap:8px;">
        <button class="btn btn-secondary" id="cust-export-csv"><i data-lucide="download"></i> CSV</button>
        <button class="btn btn-accent" id="cust-add-btn"><i data-lucide="user-plus"></i> Add Customer</button>
      </div>
    </div>

    <div class="card">
      <div class="table-responsive">
        ${
          filtered.length === 0
            ? `<div class="empty-state">
                <div class="empty-state-icon"><i data-lucide="users"></i></div>
                <h3>No customers found</h3>
                <p style="color:var(--text-muted);">Add pharmacies, hospitals, clinics, or individual clients.</p>
                <button class="btn btn-primary btn-sm" id="empty-add-cust">Add Customer</button>
              </div>`
            : `<table class="data-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Type</th>
                    <th>Contact</th>
                    <th>Orders</th>
                    <th>Total Spending</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${filtered
                    .map((c) => {
                      const st = statsMap.get(c.id) || { count: 0, spent: 0 };
                      return `
                        <tr>
                          <td>
                            <strong>${escapeHtml(c.fullName)}</strong>
                            <div class="mono" style="font-size:11.5px; color:var(--text-muted);">${escapeHtml(c.id)}</div>
                          </td>
                          <td><span class="badge badge-teal">${escapeHtml(c.customerType)}</span></td>
                          <td>
                            <div class="mono">${escapeHtml(c.phone)}</div>
                            <small style="color:var(--text-muted);">${escapeHtml(c.email || c.address || '—')}</small>
                          </td>
                          <td class="num"><strong>${st.count}</strong></td>
                          <td class="num" style="font-weight:600;">${formatCurrency(st.spent, settings.currency)}</td>
                          <td>
                            <div class="row-actions">
                              <button class="icon-btn" title="Customer Profile" data-profile="${c.id}"><i data-lucide="eye"></i></button>
                              <button class="icon-btn" title="Edit Customer" data-edit="${c.id}"><i data-lucide="pencil"></i></button>
                              <button class="icon-btn" title="Delete Customer" data-delete="${c.id}" style="color:var(--danger);"><i data-lucide="trash-2"></i></button>
                            </div>
                          </td>
                        </tr>`;
                    })
                    .join('')}
                </tbody>
              </table>`
        }
      </div>
    </div>
  `;

  document.getElementById('cust-search').addEventListener('input', (e) => {
    state.search = e.target.value;
    renderCustomers(container);
  });
  document.getElementById('cust-type-filter').addEventListener('change', (e) => {
    state.type = e.target.value;
    renderCustomers(container);
  });
  document.getElementById('cust-add-btn').addEventListener('click', () => openCustomerModal());
  const emptyBtn = document.getElementById('empty-add-cust');
  if (emptyBtn) emptyBtn.addEventListener('click', () => openCustomerModal());

  document.getElementById('cust-export-csv').addEventListener('click', () => {
    exportToCsv(
      'medical_customers.csv',
      ['Customer ID', 'Full Name', 'Type', 'Phone', 'Email', 'Address', 'Total Orders', 'Total Spending'],
      filtered.map((c) => {
        const st = statsMap.get(c.id) || { count: 0, spent: 0 };
        return [c.id, c.fullName, c.customerType, c.phone, c.email, c.address, st.count, st.spent];
      })
    );
    UI.toast('Customers exported to CSV.');
  });

  container.querySelectorAll('[data-profile]').forEach((b) =>
    b.addEventListener('click', () => openCustomerProfile(b.dataset.profile))
  );
  container.querySelectorAll('[data-edit]').forEach((b) =>
    b.addEventListener('click', () => openCustomerModal(db.getById(KEYS.CUSTOMERS, b.dataset.edit)))
  );
  container.querySelectorAll('[data-delete]').forEach((b) =>
    b.addEventListener('click', () => deleteCustomer(b.dataset.delete))
  );
}

export function openCustomerModal(existing = null, onCreated = null) {
  const isEdit = Boolean(existing);

  UI.openModal({
    title: isEdit ? `Edit Customer — ${existing.fullName}` : 'Add New Customer',
    bodyHtml: `
      <form id="customer-form" class="form-grid" novalidate>
        <div class="form-group">
          <label class="form-label">Full Name / Facility Name <span class="req">*</span></label>
          <input type="text" name="fullName" class="form-control" required value="${escapeHtml(existing?.fullName || '')}" placeholder="e.g., Al-Amal Specialized Hospital" />
          <span class="form-error" data-err="fullName"></span>
        </div>
        <div class="form-group">
          <label class="form-label">Customer Type <span class="req">*</span></label>
          <select name="customerType" class="form-select">
            ${CUSTOMER_TYPES.map((t) => `<option value="${t}" ${existing?.customerType === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Phone Number <span class="req">*</span></label>
          <input type="tel" name="phone" class="form-control mono" required value="${escapeHtml(existing?.phone || '')}" placeholder="+20 10..." />
          <span class="form-error" data-err="phone"></span>
        </div>
        <div class="form-group">
          <label class="form-label">Email (Optional)</label>
          <input type="email" name="email" class="form-control" value="${escapeHtml(existing?.email || '')}" placeholder="procurement@hospital.org" />
        </div>
        <div class="form-group full-width">
          <label class="form-label">Delivery Address <span class="req">*</span></label>
          <input type="text" name="address" class="form-control" required value="${escapeHtml(existing?.address || '')}" placeholder="Street, District, City" />
          <span class="form-error" data-err="address"></span>
        </div>
        <div class="form-group full-width">
          <label class="form-label">Account Notes</label>
          <textarea name="notes" rows="2" class="form-control" placeholder="Delivery hours, tax registration, preferred contact...">${escapeHtml(existing?.notes || '')}</textarea>
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="cust-cancel-modal">Cancel</button>
      <button type="submit" form="customer-form" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Save Customer'}</button>
    `,
    onMount(dialog) {
      dialog.querySelector('#cust-cancel-modal').onclick = () => UI.closeModal();
      dialog.querySelector('#customer-form').onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const fullName = fd.get('fullName').trim();
        const phone = fd.get('phone').trim();
        const address = fd.get('address').trim();
        const email = fd.get('email').trim();
        const normalizedPhone = phone.replace(/\s+/g, '');

        dialog.querySelectorAll('.form-error').forEach((el) => (el.textContent = ''));
        let valid = true;

        if (!fullName) {
          dialog.querySelector('[data-err="fullName"]').textContent = 'Full name is required.';
          valid = false;
        }
        if (!phone) {
          dialog.querySelector('[data-err="phone"]').textContent = 'Phone number is required.';
          valid = false;
        } else {
          const dupPhone = db
            .getAll(KEYS.CUSTOMERS)
            .find((c) => c.phone.replace(/\s+/g, '') === normalizedPhone && c.id !== existing?.id);
          if (dupPhone) {
            dialog.querySelector('[data-err="phone"]').textContent = `Phone number already belongs to ${dupPhone.fullName}.`;
            valid = false;
          }
        }
        if (!address) {
          dialog.querySelector('[data-err="address"]').textContent = 'Address is required.';
          valid = false;
        }
        if (!valid) return;

        const payload = {
          fullName,
          customerType: fd.get('customerType'),
          phone,
          email,
          address,
          notes: fd.get('notes').trim(),
        };

        if (isEdit) {
          db.update(KEYS.CUSTOMERS, existing.id, payload);
          UI.toast(`Updated ${fullName}.`);
          UI.closeModal();
        } else {
          const created = {
            id: generateId('CST'),
            ...payload,
            createdAt: new Date().toISOString(),
          };
          db.insert(KEYS.CUSTOMERS, created);
          UI.toast(`Added customer ${fullName}.`);
          UI.closeModal();
          if (typeof onCreated === 'function') onCreated(created);
        }
      };
    },
  });
}

function openCustomerProfile(customerId) {
  const c = db.getById(KEYS.CUSTOMERS, customerId);
  if (!c) return;
  const settings = db.getSettings();
  const custOrders = db
    .getAll(KEYS.ORDERS)
    .filter((o) => o.customerId === customerId)
    .sort((a, b) => new Date(b.orderDate) - new Date(a.orderDate));

  const totalSpent = custOrders
    .filter((o) => o.orderStatus !== 'Cancelled')
    .reduce((s, o) => s + (Number(o.grandTotal) || 0), 0);

  UI.openModal({
    title: `Customer Profile — ${c.fullName}`,
    size: 'lg',
    bodyHtml: `
      <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:12px; margin-bottom:18px; padding:14px; background:var(--bg-subtle); border-radius:10px;">
        <div><small style="color:var(--text-muted);">Category</small><div><strong>${escapeHtml(c.customerType)}</strong></div></div>
        <div><small style="color:var(--text-muted);">Total Orders</small><div class="num"><strong>${custOrders.length}</strong></div></div>
        <div><small style="color:var(--text-muted);">Lifetime Spending</small><div class="num" style="color:var(--medical-blue);"><strong>${formatCurrency(totalSpent, settings.currency)}</strong></div></div>
        <div><small style="color:var(--text-muted);">Phone</small><div class="mono">${escapeHtml(c.phone)}</div></div>
        <div style="grid-column:span 2;"><small style="color:var(--text-muted);">Address</small><div>${escapeHtml(c.address)}</div></div>
      </div>

      <h4 style="margin-bottom:10px; font-size:14px;">Order History</h4>
      ${
        custOrders.length === 0
          ? `<p style="color:var(--text-muted);">No orders placed by this customer yet.</p>`
          : `<table class="data-table">
              <thead><tr><th>Order ID</th><th>Date</th><th>Items</th><th>Total</th><th>Status</th><th>Payment</th></tr></thead>
              <tbody>
                ${custOrders
                  .map(
                    (o) => `
                  <tr>
                    <td class="mono">${escapeHtml(o.id)}</td>
                    <td>${formatDate(o.orderDate)}</td>
                    <td class="num">${(o.items || []).length} item(s)</td>
                    <td class="num"><strong>${formatCurrency(o.grandTotal, settings.currency)}</strong></td>
                    <td>${UI.orderStatusBadge(o.orderStatus)}</td>
                    <td>${UI.paymentStatusBadge(o.paymentStatus)}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>`
      }
    `,
    footerHtml: `<button class="btn btn-primary" id="close-cust-prof">Close</button>`,
    onMount(d) {
      d.querySelector('#close-cust-prof').onclick = () => UI.closeModal();
    },
  });
}

async function deleteCustomer(id) {
  const c = db.getById(KEYS.CUSTOMERS, id);
  if (!c) return;
  const ok = await UI.confirm({
    title: 'Delete Customer',
    message: `Remove "${c.fullName}" from your customer directory? Existing orders will retain their customer name snapshot.`,
  });
  if (!ok) return;
  db.remove(KEYS.CUSTOMERS, id);
  UI.toast('Customer removed.', 'warning');
}