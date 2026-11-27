import { db, KEYS } from './storage.js';
import { UI } from './ui.js';
import { escapeHtml, formatCurrency, daysUntil } from './utils.js';
import { renderDashboard } from './dashboard.js';
import { renderProducts } from './products.js';
import { renderCustomers } from './customers.js';
import { renderOrders } from './orders.js';
import { renderInventory } from './inventory.js';
import { renderSettings } from './settings.js';

const ROUTES = {
  dashboard: {
    title: 'Dashboard',
    // subtitle: 'Real-time overview of your medical supply operations',
    render: renderDashboard,
  },
  products: {
    title: 'Products Catalog',
    subtitle: 'Manage medical SKUs, pricing, margins, and batch expiry',
    render: renderProducts,
  },
  customers: {
    title: 'Customers Directory',
    subtitle: 'Hospitals, pharmacies, clinics, and account spending history',
    render: renderCustomers,
  },
  orders: {
    title: 'Orders & Fulfillment',
    subtitle: 'Create orders, verify stock commitments, and print invoices',
    render: renderOrders,
  },
  inventory: {
    title: 'Inventory & Stock Ledger',
    subtitle: 'Stock valuation, low-stock alerts, and audit movement history',
    render: renderInventory,
  },
  settings: {
    title: 'System Settings',
    subtitle: 'Configure brand identity, currency, JSON backups, and data reset',
    render: renderSettings,
  },
};

let currentRoute = 'dashboard';

function navigate(route, options = {}) {
  if (!ROUTES[route]) route = 'dashboard';
  currentRoute = route;

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.route === route);
  });

  document.getElementById('page-title').textContent = ROUTES[route].title;
  document.getElementById('page-subtitle').textContent = ROUTES[route].subtitle;

  const container = document.getElementById('app-content');
  ROUTES[route].render(container, options, navigate);

  // Close mobile drawer if open
  document.getElementById('app-shell').classList.remove('mobile-nav-open');
  if (window.lucide) window.lucide.createIcons();
}

function syncChromeAndBadges() {
  const settings = db.getSettings();
  const products = db.getAll(KEYS.PRODUCTS);
  const orders = db.getAll(KEYS.ORDERS);

  // Brand Identity in Sidebar
  document.getElementById('sidebar-brand-name').textContent = settings.brandName;
  const logoBox = document.getElementById('sidebar-brand-logo');
  if (settings.brandLogo) {
    logoBox.innerHTML = `<img src="${escapeHtml(settings.brandLogo)}" alt="Logo" />`;
  } else {
    logoBox.innerHTML = `<i data-lucide="cross"></i>`;
  }

  // Pending Orders Badge
  const pendingCount = orders.filter((o) => o.orderStatus === 'Pending').length;
  const pendingBadge = document.getElementById('nav-pending-badge');
  pendingBadge.textContent = pendingCount;
  pendingBadge.hidden = pendingCount === 0;

  // Low Stock Badge & Notification Bell
  const lowStock = products.filter((p) => Number(p.currentStock) <= Number(p.minStock));
  const expiring = products.filter((p) => {
    const d = daysUntil(p.expiryDate);
    return d !== null && d <= 30;
  });

  const lowBadge = document.getElementById('nav-lowstock-badge');
  lowBadge.textContent = lowStock.length;
  lowBadge.hidden = lowStock.length === 0;

  const alerts = [
    ...lowStock.map((p) => ({
      type: p.currentStock <= 0 ? 'danger' : 'warning',
      text: `${p.name} (${p.sku}) — ${p.currentStock} ${p.unit} remaining`,
      route: 'inventory',
    })),
    ...expiring.map((p) => ({
      type: 'danger',
      text: `${p.name} (${p.sku}) expires soon (${p.expiryDate})`,
      route: 'products',
    })),
  ];

  const dot = document.getElementById('notification-dot');
  const countBadge = document.getElementById('alert-count-badge');
  const list = document.getElementById('notification-list');

  dot.hidden = alerts.length === 0;
  countBadge.textContent = alerts.length;

  if (alerts.length === 0) {
    list.innerHTML = `<div style="padding:18px; text-align:center; color:var(--text-muted); font-size:13px;">No operational alerts right now.</div>`;
  } else {
    list.innerHTML = alerts
      .map(
        (a) => `
        <div class="alert-item" style="cursor:pointer;" data-alert-route="${a.route}">
          <span class="badge badge-${a.type}">!</span>
          <span>${escapeHtml(a.text)}</span>
        </div>`
      )
      .join('');
    list.querySelectorAll('[data-alert-route]').forEach((el) => {
      el.onclick = () => {
        document.getElementById('notification-popover').hidden = true;
        navigate(el.dataset.alertRoute);
      };
    });
  }

  if (window.lucide) window.lucide.createIcons();
}

function setupGlobalSearch() {
  const input = document.getElementById('global-search-input');
  const dropdown = document.getElementById('global-search-dropdown');

  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
      e.preventDefault();
      input.focus();
    }
    if (e.key === 'Escape') {
      dropdown.hidden = true;
      UI.closeModal();
    }
  });

  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    if (!q) {
      dropdown.hidden = true;
      return;
    }

    const settings = db.getSettings();
    const matchedProducts = db
      .getAll(KEYS.PRODUCTS)
      .filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q))
      .slice(0, 4);

    const matchedCustomers = db
      .getAll(KEYS.CUSTOMERS)
      .filter((c) => c.fullName.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q))
      .slice(0, 4);

    const matchedOrders = db
      .getAll(KEYS.ORDERS)
      .filter((o) => o.id.toLowerCase().includes(q) || o.customerName.toLowerCase().includes(q))
      .slice(0, 4);

    if (!matchedProducts.length && !matchedCustomers.length && !matchedOrders.length) {
      dropdown.innerHTML = `<div style="padding:14px; color:var(--text-muted); text-align:center;">No matching records found.</div>`;
      dropdown.hidden = false;
      return;
    }

    let html = '';
    if (matchedProducts.length) {
      html += `<div class="search-result-group">Products</div>`;
      html += matchedProducts
        .map(
          (p) => `
          <div class="search-result-item" data-nav="products">
            <div><strong>${escapeHtml(p.name)}</strong> <small class="mono">(${escapeHtml(p.sku)})</small></div>
            <span class="num">${formatCurrency(p.sellingPrice, settings.currency)}</span>
          </div>`
        )
        .join('');
    }
    if (matchedCustomers.length) {
      html += `<div class="search-result-group">Customers</div>`;
      html += matchedCustomers
        .map(
          (c) => `
          <div class="search-result-item" data-nav="customers">
            <div><strong>${escapeHtml(c.fullName)}</strong></div>
            <small class="mono">${escapeHtml(c.phone)}</small>
          </div>`
        )
        .join('');
    }
    if (matchedOrders.length) {
      html += `<div class="search-result-group">Orders</div>`;
      html += matchedOrders
        .map(
          (o) => `
          <div class="search-result-item" data-nav="orders">
            <div><strong class="mono">${escapeHtml(o.id)}</strong> — ${escapeHtml(o.customerName)}</div>
            ${UI.orderStatusBadge(o.orderStatus)}
          </div>`
        )
        .join('');
    }

    dropdown.innerHTML = html;
    dropdown.hidden = false;

    dropdown.querySelectorAll('[data-nav]').forEach((item) => {
      item.onclick = () => {
        dropdown.hidden = true;
        input.value = '';
        navigate(item.dataset.nav);
      };
    });
  });

  document.addEventListener('click', (e) => {
    if (!document.getElementById('global-search-wrapper').contains(e.target)) {
      dropdown.hidden = true;
    }
    if (!e.target.closest('.notification-wrapper')) {
      document.getElementById('notification-popover').hidden = true;
    }
  });
}

function bootstrap() {
  // Current Date Display
  document.getElementById('current-date-text').textContent = new Date().toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  // Sidebar Navigation
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.route));
  });

  // Collapse / Mobile Drawer
  const shell = document.getElementById('app-shell');
  document.getElementById('sidebar-toggle').addEventListener('click', () => {
    shell.classList.toggle('sidebar-collapsed');
  });
  document.getElementById('mobile-menu-btn').addEventListener('click', () => {
    shell.classList.add('mobile-nav-open');
  });
  document.getElementById('sidebar-backdrop').addEventListener('click', () => {
    shell.classList.remove('mobile-nav-open');
  });

  // Notification Popover
  document.getElementById('notification-btn').addEventListener('click', () => {
    const pop = document.getElementById('notification-popover');
    pop.hidden = !pop.hidden;
  });

  // Modal Close Button
  document.getElementById('modal-close-btn').addEventListener('click', () => UI.closeModal());

  // Reactive Re-render on Storage Changes
  db.subscribe(() => {
    syncChromeAndBadges();
    navigate(currentRoute);
  });

  setupGlobalSearch();
  syncChromeAndBadges();
  navigate('dashboard');
}

document.addEventListener('DOMContentLoaded', bootstrap);