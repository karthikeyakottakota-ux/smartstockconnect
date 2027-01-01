import React, { useMemo, useState } from 'react';
import { Plus, Search, Camera, Trash2, Edit3, X } from 'lucide-react';
import { useApp } from '../context/AuthContext.jsx';
import { formatINR, formatDate, daysUntil, lookupBarcode } from '../services/utils.js';
import BarcodeScanner from '../components/BarcodeScanner.jsx';

const EMPTY_FORM = {
  barcode: '',
  name: '',
  category: 'General',
  quantity: 10,
  minThreshold: 10,
  costPrice: '',
  sellingPrice: '',
  unit: 'unit',
  expiryDate: ''
};

export default function InventoryPage() {
  const { inventory, addInventoryItem, updateInventoryItem, deleteInventoryItem, addToast } = useApp();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showScanner, setShowScanner] = useState(false);
  const [lookupSource, setLookupSource] = useState('');

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(inventory.map((i) => i.category)))],
    [inventory]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((item) => {
      const matchCat = categoryFilter === 'All' || item.category === categoryFilter;
      const matchQ =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.barcode || '').toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [inventory, search, categoryFilter]);

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setLookupSource('');
    setShowModal(true);
  };

  const openEdit = (item) => {
    setEditingId(item.id);
    setForm({
      barcode: item.barcode || '',
      name: item.name,
      category: item.category,
      quantity: item.quantity,
      minThreshold: item.minThreshold,
      costPrice: item.costPrice,
      sellingPrice: item.sellingPrice,
      unit: item.unit || 'unit',
      expiryDate: item.expiryDate || ''
    });
    setLookupSource('');
    setShowModal(true);
  };

  const handleBarcodeDetected = async (code) => {
    setShowScanner(false);
    const info = await lookupBarcode(code);
    if (info) {
      setForm((prev) => ({
        ...prev,
        barcode: code,
        name: info.name || prev.name,
        category: info.category || prev.category,
        costPrice: info.costPrice ?? prev.costPrice,
        sellingPrice: info.sellingPrice ?? prev.sellingPrice,
        unit: info.unit || prev.unit
      }));
      setLookupSource(`Matched via ${info.source}`);
      addToast(`Found barcode match via ${info.source}.`, 'success');
    } else {
      setForm((prev) => ({ ...prev, barcode: code }));
      setLookupSource('No catalog match — enter details manually');
      addToast(`Scanned ${code}. Please fill product details.`, 'info');
    }
    setShowModal(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    if (editingId) {
      updateInventoryItem(editingId, {
        ...form,
        quantity: Number(form.quantity) || 0,
        minThreshold: Number(form.minThreshold) || 0,
        costPrice: Number(form.costPrice) || 0,
        sellingPrice: Number(form.sellingPrice) || 0
      });
    } else {
      addInventoryItem(form);
    }
    setShowModal(false);
  };

  return (
    <>
      <div className="card">
        <div className="card-header">
          <div className="toolbar" style={{ width: '100%' }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: 1 }}>
              <div className="search-box">
                <Search size={16} />
                <input
                  className="input"
                  placeholder="Search product name, category, or barcode…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <select
                className="select"
                style={{ width: 'auto', minWidth: 140 }}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-secondary" onClick={() => setShowScanner(true)}>
                <Camera size={15} /> Scan Barcode
              </button>
              <button className="btn btn-primary" onClick={openAdd}>
                <Plus size={15} /> Add Product
              </button>
            </div>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Stock</th>
                <th>Cost / Sell</th>
                <th>Expiry</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="empty-state">No inventory items match your filter.</td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const expDays = daysUntil(item.expiryDate);
                  const isExpired = expDays !== null && expDays <= 0;
                  const isLow = item.quantity <= item.minThreshold;
                  return (
                    <tr key={item.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{item.name}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {item.barcode || 'No barcode'}
                        </div>
                      </td>
                      <td>
                        <span className="badge badge-neutral">{item.category}</span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <button
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '2px 7px' }}
                            onClick={() => updateInventoryItem(item.id, { quantity: Math.max(0, item.quantity - 1) })}
                          >
                            −
                          </button>
                          <strong style={{ minWidth: 32, textAlign: 'center' }}>{item.quantity}</strong>
                          <button
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '2px 7px' }}
                            onClick={() => updateInventoryItem(item.id, { quantity: item.quantity + 1 })}
                          >
                            +
                          </button>
                          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{item.unit}</span>
                        </div>
                      </td>
                      <td>
                        <div>{formatINR(item.costPrice)} / <strong>{formatINR(item.sellingPrice)}</strong></div>
                      </td>
                      <td>
                        <div>{formatDate(item.expiryDate)}</div>
                        {expDays !== null && (
                          <div style={{ fontSize: 11.5, color: isExpired ? 'var(--danger)' : 'var(--text-muted)' }}>
                            {isExpired ? `${Math.abs(expDays)}d overdue` : `${expDays}d left`}
                          </div>
                        )}
                      </td>
                      <td>
                        {isExpired ? (
                          <span className="badge badge-danger">Expired</span>
                        ) : isLow ? (
                          <span className="badge badge-warning">Low Stock</span>
                        ) : (
                          <span className="badge badge-success">In Stock</span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn btn-ghost btn-icon btn-sm" onClick={() => openEdit(item)}>
                            <Edit3 size={15} />
                          </button>
                          <button
                            className="btn btn-ghost btn-icon btn-sm"
                            onClick={() => deleteInventoryItem(item.id)}
                            style={{ color: 'var(--danger)' }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showScanner && (
        <BarcodeScanner
          onDetected={handleBarcodeDetected}
          onClose={() => setShowScanner(false)}
        />
      )}

      {showModal && (
        <div className="modal-backdrop">
          <div className="modal">
            <div className="modal-header">
              <strong>{editingId ? 'Edit Product' : 'Add Inventory Product'}</strong>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                {lookupSource && (
                  <div className="alert alert-info" style={{ marginBottom: 14 }}>{lookupSource}</div>
                )}
                <div className="form-grid">
                  <div className="form-field full">
                    <label>Product Name *</label>
                    <input
                      className="input"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="e.g. Amul Taaza Toned Milk 1L"
                    />
                  </div>
                  <div className="form-field">
                    <label>Barcode</label>
                    <input
                      className="input"
                      value={form.barcode}
                      onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                      placeholder="EAN / UPC"
                    />
                  </div>
                  <div className="form-field">
                    <label>Category</label>
                    <input
                      className="input"
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label>Quantity</label>
                    <input
                      className="input"
                      type="number"
                      min="0"
                      value={form.quantity}
                      onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label>Min Alert Threshold</label>
                    <input
                      className="input"
                      type="number"
                      min="0"
                      value={form.minThreshold}
                      onChange={(e) => setForm({ ...form, minThreshold: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label>Cost Price (₹)</label>
                    <input
                      className="input"
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={form.costPrice}
                      onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label>Selling Price (₹)</label>
                    <input
                      className="input"
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={form.sellingPrice}
                      onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label>Unit</label>
                    <input
                      className="input"
                      value={form.unit}
                      onChange={(e) => setForm({ ...form, unit: e.target.value })}
                      placeholder="pack, bottle, kg"
                    />
                  </div>
                  <div className="form-field">
                    <label>Expiry Date</label>
                    <input
                      className="input"
                      type="date"
                      value={form.expiryDate}
                      onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingId ? 'Save Changes' : 'Add to Inventory'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
