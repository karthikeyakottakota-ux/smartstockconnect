import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import {
  IndianRupee,
  TrendingUp,
  Package,
  AlertTriangle,
  Store,
  Sparkles,
  ArrowRight,
  MapPin
} from 'lucide-react';
import { useApp } from '../context/AuthContext.jsx';
import { formatINR, daysUntil } from '../services/utils.js';
import { getDemandPredictions, getOfferMatches } from '../services/aiClient.js';

export default function DashboardPage() {
  const {
    shop,
    inventory,
    sales,
    expenses,
    marketplaceOffers,
    orders,
    requirements,
    expiryThresholds,
    addToast
  } = useApp();

  const [predictions, setPredictions] = useState([]);
  const [matches, setMatches] = useState([]);
  const [aiEngine, setAiEngine] = useState('local-fallback');

  useEffect(() => {
    let mounted = true;
    (async () => {
      const predRes = await getDemandPredictions(inventory, sales);
      if (!mounted) return;
      setPredictions(predRes.predictions);
      setAiEngine(predRes.engine);

      const matchRes = await getOfferMatches(
        marketplaceOffers,
        requirements,
        predRes.predictions,
        shop
      );
      if (!mounted) return;
      setMatches(matchRes.matches);

      if (matchRes.matches.length > 0 && !sessionStorage.getItem('ssc_match_notified')) {
        sessionStorage.setItem('ssc_match_notified', '1');
        const top = matchRes.matches[0];
        addToast(
          `AI Offer Match: ${top.productName} at ${top.discountPercent}% off (${top.distanceKm ?? 'local'} km away)`,
          'success'
        );
      }
    })();
    return () => {
      mounted = false;
    };
  }, [inventory, sales, marketplaceOffers, requirements, shop, addToast]);

const metrics = useMemo(() => {
  const todayKey = new Date().toISOString().slice(0, 10);
  const todaySalesList = sales.filter((s) => new Date(s.createdAt).toISOString().slice(0, 10) === todayKey);
  const todaySales = todaySalesList.reduce((s, x) => s + x.totalRevenue, 0);
  const todayProfit = todaySalesList.reduce((s, x) => s + x.grossProfit, 0);
  const totalRevenue = sales.reduce((s, x) => s + x.totalRevenue, 0);
  const grossProfit = sales.reduce((s, x) => s + x.grossProfit, 0);
  const totalExpenses = expenses.reduce((s, x) => s + x.amount, 0);
  const totalUnits = inventory.reduce((s, i) => s + (Number(i.quantity) || 0), 0);
  const lowStockCount = inventory.filter((i) => i.quantity <= i.minThreshold).length;
  const expiringSoon = inventory.filter((i) => {
    const d = daysUntil(i.expiryDate);
    return d !== null && d <= expiryThresholds.urgent;
  });
  const activeOffers = marketplaceOffers.filter(
    (o) => o.status === 'active' && o.remainingQuantity > 0
  ).length;

  return {
    todaySales,
    todayProfit,
    totalRevenue,
    netProfit: grossProfit - totalExpenses,
    totalUnits,
    lowStockCount,
    expiringSoon,
    activeOffers
  };
}, [sales, expenses, inventory, marketplaceOffers, expiryThresholds]);

const chartData = useMemo(() => {
  const map = new Map();
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    map.set(key, {
      day: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
      revenue: 0,
      profit: 0
    });
  }
  for (const s of sales) {
    const key = new Date(s.createdAt).toISOString().slice(0, 10);
    if (map.has(key)) {
      const entry = map.get(key);
      entry.revenue += s.totalRevenue;
      entry.profit += s.grossProfit;
    }
  }
  return Array.from(map.values());
}, [sales]);

const urgentStockouts = predictions.filter(
  (p) => p.status === 'critical' || p.status === 'reorder_soon'
);

return (
  <>
    <div className="grid-kpi">
      <div className="card kpi-card">
        <div>
          <div className="kpi-label">Today&apos;s Sales</div>
          <div className="kpi-value">{formatINR(metrics.todaySales)}</div>
          <div className="kpi-meta">14-day total: {formatINR(metrics.totalRevenue)}</div>
        </div>
        <div className="kpi-icon" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
          <IndianRupee size={20} />
        </div>
      </div>

      <div className="card kpi-card">
        <div>
          <div className="kpi-label">Est. Daily Profit</div>
          <div className="kpi-value">{formatINR(metrics.todayProfit)}</div>
          <div className="kpi-meta">14-day net: {formatINR(metrics.netProfit)}</div>
        </div>
        <div className="kpi-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
          <TrendingUp size={20} />
        </div>
      </div>

      <div className="card kpi-card">
        <div>
          <div className="kpi-label">Total Products & Stock</div>
          <div className="kpi-value">{inventory.length} <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-muted)' }}>SKUs</span></div>
          <div className="kpi-meta">{metrics.totalUnits} units · {metrics.lowStockCount} low stock</div>
        </div>
        <div className="kpi-icon" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}>
          <Package size={20} />
        </div>
      </div>

      <div className="card kpi-card">
        <div>
          <div className="kpi-label">Expiry Alerts</div>
          <div className="kpi-value">{metrics.expiringSoon.length}</div>
          <div className="kpi-meta">Within {expiryThresholds.urgent} days or expired</div>
        </div>
        <div className="kpi-icon" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
          <AlertTriangle size={20} />
        </div>
      </div>
    </div>

    <div className="grid-2">
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Revenue & Gross Profit Trend</div>
            <div className="card-subtitle">Last 14 days from POS checkout</div>
          </div>
          <Link to="/sales" className="btn btn-secondary btn-sm">
            Open POS <ArrowRight size={13} />
          </Link>
        </div>
        <div className="card-body" style={{ height: 290 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0f766e" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#0f766e" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="profFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2563eb" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip formatter={(val) => formatINR(val)} />
              <Area
                type="monotone"
                dataKey="revenue"
                name="Revenue"
                stroke="#0f766e"
                fill="url(#revFill)"
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="profit"
                name="Gross Profit"
                stroke="#2563eb"
                fill="url(#profFill)"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">
              <Sparkles size={17} color="var(--primary)" /> AI City Offer Matches
            </div>
            <div className="card-subtitle">
              Engine: {aiEngine === 'fastapi' ? 'Python FastAPI' : 'Local Deterministic Fallback'}
            </div>
          </div>
          <Link to="/marketplace" className="btn btn-secondary btn-sm">
            Marketplace <ArrowRight size={13} />
          </Link>
        </div>
        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {matches.length === 0 ? (
            <div className="empty-state">
              No matching offers right now. Add items to your AI watchlist to track city deals.
            </div>
          ) : (
            matches.slice(0, 4).map((m) => (
              <div
                key={m.offerId}
                style={{
                  padding: 12,
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12
                }}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>{m.productName}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {m.sellerName} · <MapPin size={11} style={{ verticalAlign: 'middle' }} />{' '}
                    {m.distanceKm ?? 'local'} km
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                    {m.reason}
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontWeight: 700, color: 'var(--primary)', fontSize: 15 }}>
                    {formatINR(m.discountedPrice)}
                  </div>
                  <span className="badge badge-teal">{m.score}% Match</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>

    <div className="grid-2">
      <div className="card">
        <div className="card-header">
          <div className="card-title">Predicted Stockouts</div>
          <Link to="/predictions" className="btn btn-ghost btn-sm">
            View All Forecasts <ArrowRight size={13} />
          </Link>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Stock</th>
                <th>Est. Cover</th>
                <th>Restock</th>
              </tr>
            </thead>
            <tbody>
              {urgentStockouts.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    No urgent stockouts predicted.
                  </td>
                </tr>
              ) : (
                urgentStockouts.map((p) => (
                  <tr key={p.itemId}>
                    <td style={{ fontWeight: 600 }}>{p.name}</td>
                    <td>{p.currentStock}</td>
                    <td>
                      <span className={`badge ${p.status === 'critical' ? 'badge-danger' : 'badge-warning'}`}>
                        {p.daysUntilStockout} day(s)
                      </span>
                    </td>
                    <td style={{ fontWeight: 600 }}>+{p.recommendedRestock}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">Expiring & Blocked Items</div>
          <Link to="/expiry" className="btn btn-ghost btn-sm">
            Open Expiry Center <ArrowRight size={13} />
          </Link>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Qty</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {metrics.expiringSoon.length === 0 ? (
                <tr>
                  <td colSpan={3} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    No items near expiry within {expiryThresholds.urgent} days.
                  </td>
                </tr>
              ) : (
                metrics.expiringSoon.map((item) => {
                  const d = daysUntil(item.expiryDate);
                  return (
                    <tr key={item.id}>
                      <td style={{ fontWeight: 600 }}>{item.name}</td>
                      <td>{item.quantity}</td>
                      <td>
                        <span
                          className={`badge ${d <= 0 ? 'badge-danger' : d <= expiryThresholds.critical ? 'badge-danger' : 'badge-warning'
                            }`}
                        >
                          {d <= 0 ? 'Expired (Blocked)' : `${d}d remaining`}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div className="card">
      <div className="card-header">
        <div>
          <div className="card-title">Recent B2B Transactions</div>
          <div className="card-subtitle">{metrics.activeOffers} live offers across {shop.city}</div>
        </div>
        <Link to="/transactions" className="btn btn-secondary btn-sm">
          Manage Orders <ArrowRight size={13} />
        </Link>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Order</th>
              <th>Product</th>
              <th>Counterparty</th>
              <th>Amount</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {orders.slice(0, 4).map((o) => (
              <tr key={o.id}>
                <td><strong>{o.id.toUpperCase()}</strong></td>
                <td>{o.productName} ({o.quantity})</td>
                <td>{o.buyerUid === shop.uid ? o.sellerShopName : o.buyerShopName}</td>
                <td>{formatINR(o.totalAmount)}</td>
                <td>
                  <span className={`badge ${o.status === 'rated' || o.status === 'completed' ? 'badge-success' : 'badge-info'}`}>
                    {o.status.replace(/_/g, ' ')}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>

    <div className="card" style={{ padding: 18, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div className="kpi-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
          <Store size={20} />
        </div>
        <div>
          <div style={{ fontWeight: 700 }}>{metrics.activeOffers} live B2B offers in {shop.city}</div>
          <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            Verified local retailers sharing excess non-expired inventory at discounted rates.
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <Link to="/inventory" className="btn btn-secondary">Manage Inventory</Link>
        <Link to="/marketplace" className="btn btn-primary">Browse City Deals</Link>
      </div>
    </div>
  </>
);
}
