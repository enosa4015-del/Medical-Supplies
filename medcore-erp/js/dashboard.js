import { db, KEYS } from './storage.js';
import { formatCurrency, formatDate, escapeHtml } from './utils.js';
import { UI } from './ui.js';

let salesChartInstance = null;

export function renderDashboard(container, navigate) {
  const settings = db.getSettings();
  const currency = settings.currency;
  const products = db.getAll(KEYS.PRODUCTS);
  const customers = db.getAll(KEYS.CUSTOMERS);
  const orders = db.getAll(KEYS.ORDERS);

  // Exclude Cancelled orders from revenue
  const activeOrders = orders.filter((o) => o.orderStatus !== 'Cancelled');
  const totalRevenue = activeOrders.reduce((sum, o) => sum + (Number(o.grandTotal) || 0), 0);
  const pendingOrders = orders.filter((o) => o.orderStatus === 'Pending').length;
  const lowStockProducts = products.filter(
    (p) => Number(p.currentStock) <= Number(p.minStock ?? settings.lowStockThreshold)
  );

  // Aggregate Top-Selling Products from non-cancelled order snapshots
  const productSalesMap = new Map();
  activeOrders.forEach((order) => {
    (order.items || []).forEach((item) => {
      const prev = productSalesMap.get(item.productId) || {
        name: item.productName,
        sku: item.sku,
        qty: 0,
        revenue: 0,
      };
      prev.qty += Number(item.quantity) || 0;
      prev.revenue += Number(item.subtotal) || 0;
      productSalesMap.set(item.productId, prev);
    });
  });

  const topProducts = Array.from(productSalesMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  // Order Status Breakdown
  const statuses = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
  const statusCounts = statuses.map((status) => ({
    status,
    count: orders.filter((o) => o.orderStatus === status).length,
  }));

  const recentOrders = [...orders]
    .sort((a, b) => new Date(b.orderDate) - new Date(a.orderDate))
    .slice(0, 6);

  container.innerHTML = `
    <!-- KPI Summary Row -->
    <section class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Total Revenue</span>
          <div class="kpi-icon teal"><i data-lucide="banknote"></i></div>
        </div>
        <div class="kpi-value num">${formatCurrency(totalRevenue, currency)}</div>
        <div class="kpi-sub">From ${activeOrders.length} active order(s)</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Total Orders</span>
          <div class="kpi-icon blue"><i data-lucide="shopping-bag"></i></div>
        </div>
        <div class="kpi-value num">${orders.length}</div>
        <div class="kpi-sub">${pendingOrders} awaiting confirmation</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Total Customers</span>
          <div class="kpi-icon navy"><i data-lucide="building-2"></i></div>
        </div>
        <div class="kpi-value num">${customers.length}</div>
        <div class="kpi-sub">Hospitals, clinics & pharmacies</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Catalog Products</span>
          <div class="kpi-icon blue"><i data-lucide="package-check"></i></div>
        </div>
        <div class="kpi-value num">${products.length}</div>
        <div class="kpi-sub">Active SKUs registered</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Low Stock Alerts</span>
          <div class="kpi-icon ${lowStockProducts.length > 0 ? 'red' : 'teal'}"><i data-lucide="alert-triangle"></i></div>
        </div>
        <div class="kpi-value num">${lowStockProducts.length}</div>
        <div class="kpi-sub">At or below minimum stock</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">Pending Orders</span>
          <div class="kpi-icon amber"><i data-lucide="clock"></i></div>
        </div>
        <div class="kpi-value num">${pendingOrders}</div>
        <div class="kpi-sub">Needs stock verification</div>
      </div>
    </section>

    <!-- Chart & Order Status Overview -->
    <section class="dashboard-grid-main">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Sales Overview (Last 7 Active Days)</h2>
          <button class="btn btn-secondary btn-sm" id="dash-new-order-btn">
            <i data-lucide="plus"></i> New Order
          </button>
        </div>
        <div class="card-body">
          <div style="height: 270px; position: relative;">
            <canvas id="dashboard-sales-chart"></canvas>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Order Status Breakdown</h2>
        </div>
        <div class="card-body" style="display:flex; flex-direction:column; gap:12px;">
          ${statusCounts
            .map((s) => {
              const pct = orders.length ? Math.round((s.count / orders.length) * 100) : 0;
              return `
                <div>
                  <div style="display:flex; justify-content:space-between; margin-bottom:5px; font-size:13px;">
                    <span>${UI.orderStatusBadge(s.status)}</span>
                    <strong class="num">${s.count} <span style="color:var(--text-muted); font-weight:400;">(${pct}%)</span></strong>
                  </div>
                  <div style="height:6px; background:var(--bg-subtle); border-radius:99px; overflow:hidden;">
                    <div style="height:100%; width:${pct}%; background:var(--medical-blue); border-radius:99px;"></div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    </section>

    <!-- Bottom Operational Tables -->
    <section class="dashboard-grid-bottom">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Recent Orders</h2>
          <button class="btn btn-secondary btn-sm" data-goto="orders">View All</button>
        </div>
        <div class="table-responsive">
          ${
            recentOrders.length === 0
              ? `<div class="empty-state"><p style="color:var(--text-muted);">No orders recorded yet.</p></div>`
              : `<table class="data-table">
                  <thead>
                    <tr>
                      <th>Order ID</th>
                      <th>Customer</th>
                      <th>Total</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${recentOrders
                      .map(
                        (o) => `
                      <tr>
                        <td class="mono" style="font-weight:600;">${escapeHtml(o.id)}</td>
                        <td>${escapeHtml(o.customerName)}<br><small style="color:var(--text-muted);">${formatDate(o.orderDate)}</small></td>
                        <td class="num" style="font-weight:600;">${formatCurrency(o.grandTotal, currency)}</td>
                        <td>${UI.orderStatusBadge(o.orderStatus)}</td>
                      </tr>`
                      )
                      .join('')}
                  </tbody>
                </table>`
          }
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Top-Selling Products</h2>
          <button class="btn btn-secondary btn-sm" data-goto="products">Catalog</button>
        </div>
        <div class="table-responsive">
          ${
            topProducts.length === 0
              ? `<div class="empty-state"><p style="color:var(--text-muted);">Sales rankings appear once orders are created.</p></div>`
              : `<table class="data-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Sold</th>
                      <th>Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${topProducts
                      .map(
                        (p) => `
                      <tr>
                        <td><strong>${escapeHtml(p.name)}</strong><br><small class="mono" style="color:var(--text-muted);">${escapeHtml(p.sku)}</small></td>
                        <td class="num">${p.qty}</td>
                        <td class="num" style="font-weight:600;">${formatCurrency(p.revenue, currency)}</td>
                      </tr>`
                      )
                      .join('')}
                  </tbody>
                </table>`
          }
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Low Stock Watchlist</h2>
          <button class="btn btn-secondary btn-sm" data-goto="inventory">Restock</button>
        </div>
        <div class="table-responsive">
          ${
            lowStockProducts.length === 0
              ? `<div class="empty-state"><p style="color:var(--success); font-weight:500;">All stock levels healthy.</p></div>`
              : `<table class="data-table">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Stock</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${lowStockProducts
                      .slice(0, 6)
                      .map(
                        (p) => `
                      <tr>
                        <td><strong>${escapeHtml(p.name)}</strong><br><small class="mono" style="color:var(--text-muted);">Min: ${p.minStock}</small></td>
                        <td class="num" style="font-weight:700;">${p.currentStock} ${escapeHtml(p.unit)}</td>
                        <td>${UI.stockBadge(p.currentStock, p.minStock)}</td>
                      </tr>`
                      )
                      .join('')}
                  </tbody>
                </table>`
          }
        </div>
      </div>
    </section>
  `;

  container.querySelectorAll('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.goto));
  });

  const newOrderBtn = document.getElementById('dash-new-order-btn');
  if (newOrderBtn) {
    newOrderBtn.addEventListener('click', () => navigate('orders', { openNewOrder: true }));
  }

  renderSalesChart(activeOrders, currency);
}

function renderSalesChart(activeOrders, currency) {
  const canvas = document.getElementById('dashboard-sales-chart');
  if (!canvas || typeof Chart === 'undefined') return;

  if (salesChartInstance) {
    salesChartInstance.destroy();
  }

  // Build last 7 days buckets
  const labels = [];
  const totals = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    labels.push(d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }));
    const daySum = activeOrders
      .filter((o) => (o.orderDate || '').slice(0, 10) === key)
      .reduce((sum, o) => sum + (Number(o.grandTotal) || 0), 0);
    totals.push(daySum);
  }

  salesChartInstance = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: `Revenue (${currency})`,
          data: totals,
          backgroundColor: '#0284C7',
          hoverBackgroundColor: '#0F2942',
          borderRadius: 6,
          maxBarThickness: 38,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
      },
      scales: {
        y: {
          beginAtZero: true,
          grid: { color: '#F1F5F9' },
        },
        x: {
          grid: { display: false },
        },
      },
    },
  });
}