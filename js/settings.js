import { db } from './storage.js';
import { escapeHtml } from './utils.js';
import { UI } from './ui.js';

export function renderSettings(container) {
  const s = db.getSettings();

  container.innerHTML = `
    <div style="display:grid; grid-template-columns:1.4fr 1fr; gap:20px; align-items:start;">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Brand & Invoice Configuration</h2>
        </div>
        <div class="card-body">
          <form id="settings-form" class="form-grid">
            <div class="form-group">
              <label class="form-label">Brand / Company Name</label>
              <input type="text" name="brandName" class="form-control" required value="${escapeHtml(s.brandName)}" />
            </div>
            <div class="form-group">
              <label class="form-label">Default Currency</label>
              <select name="currency" class="form-select">
                ${['EGP', 'USD', 'EUR', 'SAR', 'AED']
                  .map((c) => `<option value="${c}" ${s.currency === c ? 'selected' : ''}>${c}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Business Phone</label>
              <input type="text" name="phone" class="form-control" value="${escapeHtml(s.phone)}" />
            </div>
            <div class="form-group">
              <label class="form-label">Default Low Stock Threshold</label>
              <input type="number" min="1" name="lowStockThreshold" class="form-control num" value="${s.lowStockThreshold}" />
            </div>
            <div class="form-group full-width">
              <label class="form-label">Brand Logo URL (Optional)</label>
              <input type="url" name="brandLogo" class="form-control" value="${escapeHtml(s.brandLogo || '')}" placeholder="https://example.com/logo.png" />
            </div>
            <div class="form-group full-width">
              <label class="form-label">Business Address</label>
              <input type="text" name="address" class="form-control" value="${escapeHtml(s.address)}" />
            </div>
            <div class="form-group full-width">
              <label class="form-label">Invoice Footer Note</label>
              <textarea name="invoiceFooter" rows="2" class="form-control">${escapeHtml(s.invoiceFooter)}</textarea>
            </div>
            <div class="form-group full-width" style="flex-direction:row; justify-content:flex-end;">
              <button type="submit" class="btn btn-primary"><i data-lucide="save"></i> Save Settings</button>
            </div>
          </form>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:20px;">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Backup & Portability</h2>
          </div>
          <div class="card-body" style="display:flex; flex-direction:column; gap:12px;">
            <p style="font-size:13px; color:var(--text-secondary);">
              Download a full JSON snapshot of your products, customers, orders, stock movements, and brand settings.
            </p>
            <button class="btn btn-secondary" id="export-json-btn"><i data-lucide="download"></i> Export Full Backup (JSON)</button>
            <label class="btn btn-secondary" style="cursor:pointer;">
              <i data-lucide="upload"></i> Import Backup (JSON)
              <input type="file" id="import-json-input" accept="application/json" hidden />
            </label>
          </div>
        </div>

        <div class="card" style="border-color:#FECACA;">
          <div class="card-header" style="background:#FEF2F2;">
            <h2 class="card-title" style="color:var(--danger);">Danger Zone</h2>
          </div>
          <div class="card-body" style="display:flex; flex-direction:column; gap:12px;">
            <p style="font-size:13px; color:var(--text-secondary);">
              Permanently erase all LocalStorage records and reset the system to a clean initial state.
            </p>
            <button class="btn btn-danger" id="reset-all-data-btn"><i data-lucide="trash-2"></i> Reset Application Data</button>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('settings-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    db.saveSettings({
      brandName: fd.get('brandName').trim() || 'Medical Supplies',
      currency: fd.get('currency'),
      phone: fd.get('phone').trim(),
      lowStockThreshold: Math.max(1, Number(fd.get('lowStockThreshold')) || 10),
      brandLogo: fd.get('brandLogo').trim(),
      address: fd.get('address').trim(),
      invoiceFooter: fd.get('invoiceFooter').trim(),
    });
    UI.toast('Brand settings saved.');
  });

  document.getElementById('export-json-btn').addEventListener('click', () => {
    const data = db.exportAllData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `medcore-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    UI.toast('Full JSON backup exported.');
  });

  document.getElementById('import-json-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const ok = await UI.confirm({
        title: 'Restore Backup Data',
        message: 'Importing this backup will overwrite your current local records. Continue?',
        confirmText: 'Import & Overwrite',
        danger: false,
      });
      if (!ok) return;
      db.importAllData(parsed);
      UI.toast('Backup restored successfully.');
    } catch (err) {
      UI.toast(err.message || 'Failed to parse JSON backup.', 'error');
    } finally {
      e.target.value = '';
    }
  });

  document.getElementById('reset-all-data-btn').addEventListener('click', async () => {
    const ok = await UI.confirm({
      title: 'Reset Entire Application',
      message: 'This will permanently wipe all products, customers, orders, and stock history. Have you exported a JSON backup first?',
      confirmText: 'Yes, Erase Everything',
      danger: true,
    });
    if (!ok) return;
    db.resetAllData();
    UI.toast('Application data has been reset.', 'warning');
  });
}