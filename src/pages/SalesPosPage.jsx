import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import {
  ShoppingCart,
  Search,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  Wallet,
  Camera,
  Store,
  Sparkles,
  ExternalLink,
  AlertCircle,
  MapPin,
  Star,
  ShoppingBag
} from 'lucide-react';
import { useApp } from '../context/AuthContext.jsx';
import {
  formatINR,
  formatDate,
  daysUntil,
  haversineKm,
  makeProductImageDataUrl
} from '../services/utils.js';
import {
  getProductImage,
  computeAiRetailDiscount,
  getEcommerceComparisons
} from '../services/ecommerceLookup.js';
import BarcodeScanner from '../components/BarcodeScanner.jsx';

export default function SalesPosPage() {
  const {
    shop,
    inventory,
    sales,
    expenses,
    marketplaceOffers,
    recordSale,
    addExpense,
    placeOrder,
    addToast
  } = useApp();

  const [catalogTab, setCatalogTab] = useState('pos'); // 'pos' | 'marketplace'
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [period, setPeriod] = useState('daily');
  const [showScanner, setShowScanner] = useState(false);
  const [expenseForm, setExpenseForm] = useState({ title: '', category: 'Utilities', amount: '' });

  // Estimate per-item daily sales velocity for transparent AI discount calculation
  const itemVelocityMap = useMemo(() => {
    const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
    const totals = new Map();
    for (const s of sales) {
      if (new Date(s.createdAt).getTime() < cutoff) continue;
      for (const line of s.items || []) {
        totals.set(line.itemId, (totals.get(line.itemId) || 0) + (Number(line.quantity) || 0));
      }
    }
    const velocity = new Map();
    for (const [id, units] of totals.entries()) {
      velocity.set(id, Math.round((units / 14) * 100) / 100);
    }
    return velocity;
  }, [sales]);

  const sellableItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory
      .filter((i) => {
        const expDays = daysUntil(i.expiryDate);
        const valid = i.quantity > 0 && (expDays === null || expDays > 0);
        const match =
          !q ||
          i.name.toLowerCase().includes(q) ||
          (i.barcode || '').toLowerCase().includes(q) ||
          (i.category || '').toLowerCase().includes(q);
        return valid && match;
      })
      .map((item) => {
        const vel = itemVelocityMap.get(item.id) ?? 0.5;
        const pricing = computeAiRetailDiscount(item, vel);
        return {
          ...item,
          imageUrl: getProductImage(item.name, item.category),
          pricing
        };
      })
      .sort((a, b) => b.pricing.discountPercent - a.pricing.discountPercent);
  }, [inventory, search, itemVelocityMap]);

  const marketplaceMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return marketplaceOffers
      .map((o) => ({
        ...o,
        distanceKm: haversineKm(shop.lat, shop.lng, o.lat, o.lng),
        daysLeft: daysUntil(o.expiryDate),
        imageUrl: o.photoUrl || getProductImage(o.productName, o.category)
      }))
      .filter((o) => {
        if (o.status !== 'active' || o.remainingQuantity <= 0) return false;
        if (o.daysLeft !== null && o.daysLeft <= 0) return false;
        if (o.sellerUid === shop.uid) return false;
        if (!q) return true;
        return (
          o.productName.toLowerCase().includes(q) ||
          o.category.toLowerCase().includes(q) ||
          o.sellerName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
  }, [marketplaceOffers, shop, search]);

  const ecomFallback = useMemo(() => {
    const trimmed = search.trim();
    if (!trimmed) return null;
    if (catalogTab === 'marketplace' && marketplaceMatches.length === 0) {
      return getEcommerceComparisons(trimmed);
    }
    if (catalogTab === 'pos' && sellableItems.length === 0 && marketplaceMatches.length === 0) {
      return getEcommerceComparisons(trimmed);
    }
    return null;
  }, [search, catalogTab, marketplaceMatches.length, sellableItems.length]);

  const addToCart = (item) => {
    const pricing = item.pricing || computeAiRetailDiscount(item, itemVelocityMap.get(item.id) ?? 0.5);
    setCart((prev) => {
      const existing = prev.find((c) => c.itemId === item.id);
      if (existing) {
        if (existing.quantity >= item.quantity) return prev;
        return prev.map((c) =>
          c.itemId === item.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [
        ...prev,
        {
          itemId: item.id,
          name: item.name,
          quantity: 1,
          maxStock: item.quantity,
          originalPrice: pricing.mrp,
          unitPrice: pricing.discountedPrice,
          discountPercent: pricing.discountPercent,
          unitCost: item.costPrice
        }
      ];
    });
  };

  const updateCartQty = (itemId, delta) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.itemId === itemId
            ? { ...c, quantity: Math.min(c.maxStock, c.quantity + delta) }
            : c
        )
        .filter((c) => c.quantity > 0)
    );
  };

  const cartOriginalTotal = cart.reduce((s, c) => s + c.quantity * (c.originalPrice ?? c.unitPrice), 0);
  const cartRevenue = cart.reduce((s, c) => s + c.quantity * c.unitPrice, 0);
  const cartSavings = Math.max(0, cartOriginalTotal - cartRevenue);
  const cartProfit = cart.reduce((s, c) => s + c.quantity * (c.unitPrice - c.unitCost), 0);

  const handleCheckout = () => {
    if (!cart.length) return;
    recordSale(
      cart.map(({ maxStock, ...rest }) => rest),
      paymentMethod
    );
    setCart([]);
  };

  const handleBarcodeScan = (code) => {
    setShowScanner(false);
    const match = inventory.find((i) => i.barcode && i.barcode.trim() === String(code).trim());
    if (!match) {
      addToast(`No inventory product matches barcode "${code}".`, 'warning');
      return;
    }
    const expDays = daysUntil(match.expiryDate);
    if (expDays !== null && expDays <= 0) {
      addToast(`"${match.name}" is expired and blocked from POS sale.`, 'danger');
      return;
    }
    if (match.quantity <= 0) {
      addToast(`"${match.name}" is out of stock.`, 'warning');
      return;
    }
    setCatalogTab('pos');
    addToCart(match);
    addToast(`Added "${match.name}" to checkout bill.`, 'success');
  };

  const handleExpenseSubmit = (e) => {
    e.preventDefault();
    if (!expenseForm.title.trim() || !expenseForm.amount) return;
    addExpense(expenseForm);
    setExpenseForm({ title: '', category: 'Utilities', amount: '' });
  };

  const chartData = useMemo(() => {
    const groups = new Map();
    for (const sale of sales) {
      const d = new Date(sale.createdAt);
      let label;
      if (period === 'daily') {
        label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      } else if (period === 'weekly') {
        const weekStart = new Date(d);
        weekStart.setDate(d.getDate() - d.getDay());
        label = `Wk ${weekStart.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`;
      } else {
        label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
      }
      const entry = groups.get(label) || { label, revenue: 0, profit: 0 };
      entry.revenue += sale.totalRevenue;
      entry.profit += sale.grossProfit;
      groups.set(label, entry);
    }
    return Array.from(groups.values()).slice(-10);
  }, [sales, period]);

  const totalRevenue = sales.reduce((s, x) => s + x.totalRevenue, 0);
  const totalGross = sales.reduce((s, x) => s + x.grossProfit, 0);
  const totalExpenses = expenses.reduce((s, x) => s + x.amount, 0);

  const imgFallback = (name, category) => (e) => {
    e.currentTarget.onerror = null;
    e.currentTarget.src = makeProductImageDataUrl(name, '#0f766e', category || 'RETAIL');
  };

  return (
    <>
      <div className="pos-grid">
        <div className="card">
          <div className="card-header" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div className="tabs">
                <button
                  type="button"
                  className={`tab-btn ${catalogTab === 'pos' ? 'active' : ''}`}
                  onClick={() => setCatalogTab('pos')}
                >
                  <Sparkles size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                  Seller POS (AI Discounted)
                </button>
                <button
                  type="button"
                  className={`tab-btn ${catalogTab === 'marketplace' ? 'active' : ''}`}
                  onClick={() => setCatalogTab('marketplace')}
                >
                  <Store size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                  Search Marketplace ({marketplaceMatches.length})
                </button>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowScanner(true)}>
                <Camera size={14} /> Scan Barcode
              </button>
            </div>

            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <div className="search-box" style={{ maxWidth: 'none' }}>
                <Search size={15} />
                <input
                  className="input"
                  placeholder={
                    catalogTab === 'pos'
                      ? 'Search your products (e.g. groundnut oil, milk, noodles)…'
                      : 'Search products from other sellers (e.g. coffee, groundnut oil, atta)…'
                  }
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              {search && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSearch('')}>
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="card-body">
            {catalogTab === 'pos' ? (
              sellableItems.length > 0 ? (
                <div className="pos-catalog-grid">
                  {sellableItems.map((item) => {
                    const { pricing } = item;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => addToCart(item)}
                        className="card pos-product-card"
                      >
                        <div className="pos-product-img">
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            onError={imgFallback(item.name, item.category)}
                          />
                          {pricing.discountPercent > 0 && (
                            <span className="pos-discount-badge">
                              {pricing.discountPercent}% OFF (AI)
                            </span>
                          )}
                          {pricing.expDays !== null && pricing.expDays <= 20 && (
                            <span className="pos-expiry-badge">{pricing.expDays}d left</span>
                          )}
                        </div>

                        <div className="pos-product-body">
                          <div style={{ fontWeight: 700, fontSize: 13.5, lineHeight: 1.3 }}>
                            {item.name}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {item.quantity} {item.unit} left · {item.category}
                          </div>
                          {pricing.discountPercent > 0 && (
                            <span className="pos-reason">{pricing.reason}</span>
                          )}

                          <div
                            style={{
                              marginTop: 'auto',
                              paddingTop: 6,
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 8
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                              <strong style={{ color: 'var(--primary)', fontSize: 17 }}>
                                {formatINR(pricing.discountedPrice)}
                              </strong>
                              {pricing.discountPercent > 0 && (
                                <span
                                  style={{
                                    textDecoration: 'line-through',
                                    color: 'var(--text-muted)',
                                    fontSize: 12.5,
                                    fontWeight: 600
                                  }}
                                >
                                  {formatINR(pricing.mrp)}
                                </span>
                              )}
                            </div>
                            <span className="badge badge-teal">+ Add</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="alert alert-warning">
                    <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                    <div>
                      <strong>&ldquo;{search}&rdquo; not in your store inventory.</strong>{' '}
                      <button
                        type="button"
                        className="btn btn-link btn-sm"
                        style={{
                          padding: 0,
                          background: 'none',
                          border: 'none',
                          color: '#0f766e',
                          fontWeight: 700,
                          cursor: 'pointer',
                          textDecoration: 'underline'
                        }}
                        onClick={() => setCatalogTab('marketplace')}
                      >
                        Check City Marketplace sellers
                      </button>
                      .
                    </div>
                  </div>
                </div>
              )
            ) : marketplaceMatches.length > 0 ? (
              <div className="pos-catalog-grid">
                {marketplaceMatches.map((offer) => (
                  <div key={offer.id} className="card pos-product-card" style={{ cursor: 'default' }}>
                    <div className="pos-product-img">
                      <img
                        src={offer.imageUrl}
                        alt={offer.productName}
                        onError={imgFallback(offer.productName, offer.category)}
                      />
                      <span className="pos-discount-badge">{offer.discountPercent}% OFF</span>
                      <span className="pos-expiry-badge">{offer.daysLeft}d left</span>
                    </div>
                    <div className="pos-product-body">
                      <div style={{ fontWeight: 700, fontSize: 13.5 }}>{offer.productName}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        {offer.sellerName} ·{' '}
                        <MapPin size={10} style={{ verticalAlign: 'middle' }} />{' '}
                        {offer.distanceKm ?? 'local'} km
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 3 }}>
                        <Star size={11} fill="#f59e0b" color="#f59e0b" />
                        {offer.sellerRating} · {offer.remainingQuantity} available
                      </div>
                      <div
                        style={{
                          marginTop: 'auto',
                          paddingTop: 6,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                          <strong style={{ color: 'var(--primary)', fontSize: 17 }}>
                            {formatINR(offer.discountedPrice)}
                          </strong>
                          <span style={{ textDecoration: 'line-through', color: 'var(--text-muted)', fontSize: 12.5 }}>
                            {formatINR(offer.mrp)}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => placeOrder(offer, Math.min(5, offer.remainingQuantity))}
                        >
                          <ShoppingBag size={12} /> Order
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {/* Exact "Product not found in marketplace" + E-Commerce Price Check */}
            {ecomFallback && (
              <div style={{ marginTop: catalogTab === 'pos' ? 16 : 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="alert alert-danger" style={{ alignItems: 'center' }}>
                  <AlertCircle size={20} style={{ flexShrink: 0 }} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>
                      Product not found in marketplace
                    </div>
                    <div style={{ fontSize: 12.5 }}>
                      No registered city seller currently lists <strong>&ldquo;{ecomFallback.query}&rdquo;</strong>.
                      Checking best prices across Instamart, Amazon, Flipkart, and Reliance:
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 14,
                    padding: 12,
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    background: 'var(--surface-alt)'
                  }}
                >
                  <img
                    src={ecomFallback.imageUrl}
                    alt={ecomFallback.query}
                    onError={imgFallback(ecomFallback.query, 'Retail')}
                    style={{
                      width: 72,
                      height: 54,
                      objectFit: 'cover',
                      borderRadius: 8,
                      border: '1px solid var(--border)'
                    }}
                  />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{ecomFallback.query}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {ecomFallback.hasReferenceEstimate
                        ? 'Estimated reference prices (Demo data — click "Check Live Price" for real-time rates)'
                        : 'Click any platform below to check live pricing directly'}
                    </div>
                  </div>
                </div>

                <div className="ecom-grid">
                  {ecomFallback.offers.map((platform) => (
                    <div
                      key={platform.id}
                      className={`ecom-card ${platform.isBest ? 'best' : ''}`}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: 13.5 }}>
                          <span className="ecom-platform-dot" style={{ background: platform.accent }} />
                          {platform.name}
                        </div>
                        {platform.isBest && (
                          <span className="badge badge-success">Best Price</span>
                        )}
                      </div>

                      {platform.isEstimate ? (
                        <div>
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: 7 }}>
                            <strong style={{ fontSize: 20, color: platform.isBest ? 'var(--success)' : 'var(--text)' }}>
                              {formatINR(platform.estimatedPrice)}
                            </strong>
                            {platform.mrp && platform.discountPercent > 0 && (
                              <span style={{ textDecoration: 'line-through', color: 'var(--text-muted)', fontSize: 12.5 }}>
                                {formatINR(platform.mrp)}
                              </span>
                            )}
                            {platform.discountPercent > 0 && (
                              <span className="badge badge-teal">{platform.discountPercent}% off</span>
                            )}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                            Est. ref ({platform.unit}) · Delivery: {platform.delivery}
                          </div>
                        </div>
                      ) : (
                        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                          Delivery: {platform.delivery} · Live price available on {platform.shortName}
                        </div>
                      )}

                      <a
                        href={platform.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`btn btn-sm ${platform.isBest ? 'btn-primary' : 'btn-secondary'}`}
                        style={{ marginTop: 'auto' }}
                      >
                        Check Live on {platform.shortName} <ExternalLink size={12} />
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Checkout Bill */}
        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <ShoppingCart size={17} /> Checkout Bill
            </div>
            <span className="badge badge-neutral">
              {cart.reduce((s, c) => s + c.quantity, 0)} items
            </span>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {cart.length === 0 ? (
              <div className="empty-state" style={{ padding: 24 }}>
                Select products on the left to build a discounted POS bill.
              </div>
            ) : (
              cart.map((c) => (
                <div
                  key={c.itemId}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    paddingBottom: 10,
                    borderBottom: '1px solid var(--border)'
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{c.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <strong style={{ color: 'var(--primary)' }}>{formatINR(c.unitPrice)}</strong>
                      {c.discountPercent > 0 && (
                        <>
                          <span style={{ textDecoration: 'line-through' }}>{formatINR(c.originalPrice)}</span>
                          <span className="badge badge-danger" style={{ padding: '1px 6px', fontSize: 10 }}>
                            -{c.discountPercent}%
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{ padding: '3px 7px' }}
                      onClick={() => updateCartQty(c.itemId, -1)}
                    >
                      <Minus size={12} />
                    </button>
                    <strong>{c.quantity}</strong>
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{ padding: '3px 7px' }}
                      onClick={() => updateCartQty(c.itemId, 1)}
                    >
                      <Plus size={12} />
                    </button>
                    <button
                      className="btn btn-ghost btn-icon btn-sm"
                      onClick={() => updateCartQty(c.itemId, -999)}
                    >
                      <Trash2 size={14} color="var(--danger)" />
                    </button>
                  </div>
                </div>
              ))
            )}

            <div className="form-field">
              <label>Payment Method</label>
              <select
                className="select"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
              >
                <option value="UPI">UPI / QR</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
              </select>
            </div>

            <div style={{ background: 'var(--surface-alt)', padding: 14, borderRadius: 10 }}>
              {cartSavings > 0 && (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 4 }}>
                    <span>Actual MRP Total</span>
                    <span style={{ textDecoration: 'line-through' }}>{formatINR(cartOriginalTotal)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: 'var(--danger)', fontWeight: 600, marginBottom: 6 }}>
                    <span>AI Discount Savings</span>
                    <span>−{formatINR(cartSavings)}</span>
                  </div>
                </>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span>Total Payable</span>
                <strong style={{ fontSize: 18 }}>{formatINR(cartRevenue)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: cartProfit >= 0 ? 'var(--success)' : 'var(--danger)' }}>
                <span>{cartProfit >= 0 ? 'Gross Profit' : 'Clearance Recovery Delta'}</span>
                <strong>
                  {cartProfit >= 0 ? '+' : ''}
                  {formatINR(cartProfit)}
                </strong>
              </div>
            </div>

            <button
              className="btn btn-primary"
              disabled={cart.length === 0}
              onClick={handleCheckout}
            >
              <CheckCircle2 size={16} /> Complete Sale & Deduct Stock
            </button>
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Revenue & Profit Analytics</div>
              <div className="card-subtitle">
                Rev: {formatINR(totalRevenue)} · Gross: {formatINR(totalGross)} · Net:{' '}
                {formatINR(totalGross - totalExpenses)}
              </div>
            </div>
            <div className="tabs">
              {['daily', 'weekly', 'monthly'].map((p) => (
                <button
                  key={p}
                  className={`tab-btn ${period === p ? 'active' : ''}`}
                  onClick={() => setPeriod(p)}
                >
                  {p.charAt(0).toUpperCase() + p.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <div className="card-body" style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip formatter={(val) => formatINR(val)} />
                <Bar dataKey="revenue" name="Revenue" fill="#0f766e" radius={[6, 6, 0, 0]} />
                <Bar dataKey="profit" name="Gross Profit" fill="#2563eb" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title">
              <Wallet size={17} /> Operating Expenses
            </div>
            <span className="badge badge-warning">Total: {formatINR(totalExpenses)}</span>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <form onSubmit={handleExpenseSubmit} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                className="input"
                style={{ flex: 2, minWidth: 140 }}
                placeholder="Expense title"
                value={expenseForm.title}
                onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
              />
              <input
                className="input"
                style={{ flex: 1, minWidth: 90 }}
                type="number"
                min="1"
                placeholder="₹ Amount"
                value={expenseForm.amount}
                onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
              />
              <button type="submit" className="btn btn-primary btn-sm">Add</button>
            </form>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Date</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((exp) => (
                    <tr key={exp.id}>
                      <td style={{ fontWeight: 600 }}>{exp.title}</td>
                      <td>{formatDate(exp.date)}</td>
                      <td>{formatINR(exp.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {showScanner && (
        <BarcodeScanner onDetected={handleBarcodeScan} onClose={() => setShowScanner(false)} />
      )}
    </>
  );
}
