import { generateId } from './utils.js';

const STORAGE_VERSION = '1.0.0';
const VERSION_KEY = 'medical_erp_version';

export const KEYS = {
  PRODUCTS: 'medical_products',
  CUSTOMERS: 'medical_customers',
  ORDERS: 'medical_orders',
  MOVEMENTS: 'medical_stock_movements',
  SETTINGS: 'medical_settings',
};

const DEFAULT_SETTINGS = {
  brandName: 'Medical Supplies',
  brandLogo: '',
  phone: '+20 1028100880',
  address: 'Medical Supplies ,Cairo, Egypt',
  currency: 'EGP',
  lowStockThreshold: 10,
  invoiceFooter: 'Thank you for trusting Medical Supplies. Sterile & certified medical equipment.',
};

class StorageService {
  constructor() {
    this.listeners = new Set();
    this.init();
  }

  init() {
    if (!localStorage.getItem(VERSION_KEY)) {
      localStorage.setItem(VERSION_KEY, STORAGE_VERSION);
    }
    this._ensureArray(KEYS.PRODUCTS);
    this._ensureArray(KEYS.CUSTOMERS);
    this._ensureArray(KEYS.ORDERS);
    this._ensureArray(KEYS.MOVEMENTS);

    const existingSettings = this.getSettings();
    if (!existingSettings || typeof existingSettings !== 'object') {
      localStorage.setItem(KEYS.SETTINGS, JSON.stringify(DEFAULT_SETTINGS));
    }
  }

  _ensureArray(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) {
        localStorage.setItem(key, JSON.stringify([]));
        return;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('Corrupted array');
    } catch {
      localStorage.setItem(key, JSON.stringify([]));
    }
  }

  subscribe(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  notify(domain) {
    this.listeners.forEach((cb) => cb(domain));
  }

  readCollection(key) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  writeCollection(key, data) {
    if (!Array.isArray(data)) throw new Error(`Invalid collection payload for ${key}`);
    localStorage.setItem(key, JSON.stringify(data));
    this.notify(key);
  }

  // Settings
  getSettings() {
    try {
      const raw = localStorage.getItem(KEYS.SETTINGS);
      return { ...DEFAULT_SETTINGS, ...(raw ? JSON.parse(raw) : {}) };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  saveSettings(updates) {
    const merged = { ...this.getSettings(), ...updates };
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(merged));
    this.notify(KEYS.SETTINGS);
    return merged;
  }

  // Generic CRUD Helpers
  getAll(key) {
    return this.readCollection(key);
  }

  getById(key, id) {
    return this.readCollection(key).find((item) => item.id === id) || null;
  }

  insert(key, item) {
    const list = this.readCollection(key);
    list.unshift(item);
    this.writeCollection(key, list);
    return item;
  }

  update(key, id, updater) {
    const list = this.readCollection(key);
    const idx = list.findIndex((item) => item.id === id);
    if (idx === -1) throw new Error('Record not found.');
    const updated = {
      ...list[idx],
      ...(typeof updater === 'function' ? updater(list[idx]) : updater),
      updatedAt: new Date().toISOString(),
    };
    list[idx] = updated;
    this.writeCollection(key, list);
    return updated;
  }

  remove(key, id) {
    const list = this.readCollection(key);
    const filtered = list.filter((item) => item.id !== id);
    this.writeCollection(key, filtered);
  }

  // Stock Movement Ledger
  recordStockMovement({ productId, productName, sku, type, quantity, previousStock, newStock, reason }) {
    const movement = {
      id: generateId('MOV'),
      productId,
      productName,
      sku,
      type, // 'IN' | 'OUT' | 'ADJUSTMENT'
      quantity: Number(quantity),
      previousStock: Number(previousStock),
      newStock: Number(newStock),
      reason: reason || 'Manual update',
      createdAt: new Date().toISOString(),
    };
    return this.insert(KEYS.MOVEMENTS, movement);
  }

  // Backup & Restore
  exportAllData() {
    return {
      version: STORAGE_VERSION,
      exportedAt: new Date().toISOString(),
      settings: this.getSettings(),
      products: this.getAll(KEYS.PRODUCTS),
      customers: this.getAll(KEYS.CUSTOMERS),
      orders: this.getAll(KEYS.ORDERS),
      movements: this.getAll(KEYS.MOVEMENTS),
    };
  }

  importAllData(payload) {
    if (!payload || typeof payload !== 'object') {
      throw new Error('Invalid JSON backup file.');
    }
    const { products, customers, orders, movements, settings } = payload;
    if (!Array.isArray(products) || !Array.isArray(customers) || !Array.isArray(orders)) {
      throw new Error('Backup file is missing required collections (products, customers, orders).');
    }
    this.writeCollection(KEYS.PRODUCTS, products);
    this.writeCollection(KEYS.CUSTOMERS, customers);
    this.writeCollection(KEYS.ORDERS, orders);
    this.writeCollection(KEYS.MOVEMENTS, Array.isArray(movements) ? movements : []);
    if (settings && typeof settings === 'object') {
      this.saveSettings(settings);
    }
  }

  resetAllData() {
    localStorage.removeItem(KEYS.PRODUCTS);
    localStorage.removeItem(KEYS.CUSTOMERS);
    localStorage.removeItem(KEYS.ORDERS);
    localStorage.removeItem(KEYS.MOVEMENTS);
    localStorage.removeItem(KEYS.SETTINGS);
    this.init();
    this.notify('RESET');
  }
}

export const db = new StorageService();