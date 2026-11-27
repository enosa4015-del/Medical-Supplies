import { escapeHtml } from './utils.js';

export const UI = {
  toast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    const iconName = type === 'error' ? 'alert-circle' : type === 'warning' ? 'alert-triangle' : 'check-circle-2';
    el.innerHTML = `<i data-lucide="${iconName}"></i><span>${escapeHtml(message)}</span>`;
    container.appendChild(el);
    if (window.lucide) window.lucide.createIcons({ root: el });
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'all 180ms ease';
      setTimeout(() => el.remove(), 200);
    }, 3400);
  },

  openModal({ title, bodyHtml, footerHtml = '', size = 'md', onMount = null }) {
    const backdrop = document.getElementById('modal-backdrop');
    const dialog = document.getElementById('modal-dialog');
    dialog.className = `modal-dialog modal-${size}`;
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML = bodyHtml;
    document.getElementById('modal-footer').innerHTML = footerHtml;
    backdrop.hidden = false;
    if (window.lucide) window.lucide.createIcons({ root: dialog });
    if (typeof onMount === 'function') onMount(dialog);
  },

  closeModal() {
    const backdrop = document.getElementById('modal-backdrop');
    backdrop.hidden = true;
    document.getElementById('modal-body').innerHTML = '';
    document.getElementById('modal-footer').innerHTML = '';
  },

  confirm({ title = 'Confirm Action', message, confirmText = 'Delete', danger = true }) {
    return new Promise((resolve) => {
      const backdrop = document.getElementById('confirm-backdrop');
      document.getElementById('confirm-title').textContent = title;
      document.getElementById('confirm-message').textContent = message;
      const acceptBtn = document.getElementById('confirm-accept-btn');
      const cancelBtn = document.getElementById('confirm-cancel-btn');

      acceptBtn.textContent = confirmText;
      acceptBtn.className = `btn ${danger ? 'btn-danger' : 'btn-primary'}`;
      backdrop.hidden = false;

      const cleanup = (result) => {
        backdrop.hidden = true;
        acceptBtn.onclick = null;
        cancelBtn.onclick = null;
        resolve(result);
      };

      acceptBtn.onclick = () => cleanup(true);
      cancelBtn.onclick = () => cleanup(false);
    });
  },

  orderStatusBadge(status) {
    const map = {
      Pending: 'badge-warning',
      Confirmed: 'badge-info',
      Processing: 'badge-teal',
      Shipped: 'badge-info',
      Delivered: 'badge-success',
      Cancelled: 'badge-danger',
    };
    return `<span class="badge ${map[status] || 'badge-neutral'}">${escapeHtml(status)}</span>`;
  },

  paymentStatusBadge(status) {
    const map = {
      Paid: 'badge-success',
      'Partially Paid': 'badge-warning',
      Unpaid: 'badge-danger',
    };
    return `<span class="badge ${map[status] || 'badge-neutral'}">${escapeHtml(status)}</span>`;
  },

  stockBadge(current, min) {
    if (current <= 0) return `<span class="badge badge-danger">Out of Stock</span>`;
    if (current <= min) return `<span class="badge badge-warning">Low Stock</span>`;
    return `<span class="badge badge-success">In Stock</span>`;
  },
};