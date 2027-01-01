import React, { useEffect, useState } from 'react';
import { Sparkles, Plus, Trash2, Info } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import { useApp } from '../context/AuthContext.jsx';
import { getDemandPredictions, getOfferMatches } from '../services/aiClient.js';
import { formatINR } from '../services/utils.js';

export default function PredictionsPage() {
  const {
    shop,
    inventory,
    sales,
    marketplaceOffers,
    requirements,
    addRequirement,
    removeRequirement
  } = useApp();

  const [predictions, setPredictions] = useState([]);
  const [matches, setMatches] = useState([]);
  const [engine, setEngine] = useState('local-fallback');
  const [reqForm, setReqForm] = useState({ productName: '', minQuantity: 10, maxUnitPrice: '' });

  useEffect(() => {
    let active = true;
    (async () => {
      const predRes = await getDemandPredictions(inventory, sales);
      if (!active) return;
      setPredictions(predRes.predictions);
      setEngine(predRes.engine);

      const matchRes = await getOfferMatches(
        marketplaceOffers,
        requirements,
        predRes.predictions,
        shop
      );
      if (!active) return;
      setMatches(matchRes.matches);
    })();
    return () => {
      active = false;
    };
  }, [inventory, sales, marketplaceOffers, requirements, shop]);

  const chartData = predictions
    .filter((p) => p.dailyVelocity !== null)
    .map((p) => ({
      name: p.name.split(' ').slice(0, 2).join(' '),
      stock: p.currentStock,
      restock: p.recommendedRestock
    }));

  const handleAddReq = (e) => {
    e.preventDefault();
    if (!reqForm.productName.trim()) return;
    addRequirement(reqForm);
    setReqForm({ productName: '', minQuantity: 10, maxUnitPrice: '' });
  };

  return (
    <>
      <div className="alert alert-info">
        <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>AI Engine Status:</strong>{' '}
          {engine === 'fastapi'
            ? 'Connected to Python FastAPI AI backend (http://127.0.0.1:8000).'
            : 'Using transparent local deterministic fallback because the Python FastAPI service is not running locally. Products with fewer than 3 distinct sale days are honestly marked as "Insufficient data".'}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">
              <Sparkles size={17} color="var(--primary)" /> Demand Forecasts & Stockout Risk
            </div>
            <div className="card-subtitle">Analyzed from the trailing 14 days of POS sales</div>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                <th>Stock</th>
                <th>Velocity / Day</th>
                <th>Stockout In</th>
                <th>Restock Qty</th>
                <th>Confidence & Explanation</th>
              </tr>
            </thead>
            <tbody>
              {predictions.map((p) => (
                <tr key={p.itemId}>
                  <td style={{ fontWeight: 600 }}>{p.name}</td>
                  <td>{p.currentStock}</td>
                  <td>{p.dailyVelocity !== null ? `${p.dailyVelocity}/day` : '—'}</td>
                  <td>
                    {p.status === 'insufficient_data' ? (
                      <span className="badge badge-neutral">Insufficient data</span>
                    ) : (
                      <span
                        className={`badge ${
                          p.status === 'critical'
                            ? 'badge-danger'
                            : p.status === 'reorder_soon'
                            ? 'badge-warning'
                            : p.status === 'overstock'
                            ? 'badge-info'
                            : 'badge-success'
                        }`}
                      >
                        {p.daysUntilStockout} day(s)
                      </span>
                    )}
                  </td>
                  <td style={{ fontWeight: 700 }}>{p.recommendedRestock > 0 ? `+${p.recommendedRestock}` : '0'}</td>
                  <td style={{ maxWidth: 380 }}>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>{p.confidence}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{p.explanation}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <div className="card-title">Current Stock vs Recommended Restock</div>
          </div>
          <div className="card-body" style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="stock" name="Current Stock" fill="#0f766e" radius={[6, 6, 0, 0]} />
                <Bar dataKey="restock" name="Recommended Restock" fill="#f59e0b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title">Buyer Watchlist & Offer Matching</div>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <form onSubmit={handleAddReq} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                className="input"
                style={{ flex: 2, minWidth: 140 }}
                placeholder="Product needed…"
                value={reqForm.productName}
                onChange={(e) => setReqForm({ ...reqForm, productName: e.target.value })}
              />
              <input
                className="input"
                style={{ width: 90 }}
                type="number"
                min="1"
                placeholder="Max ₹"
                value={reqForm.maxUnitPrice}
                onChange={(e) => setReqForm({ ...reqForm, maxUnitPrice: e.target.value })}
              />
              <button type="submit" className="btn btn-primary btn-sm">
                <Plus size={14} /> Watch
              </button>
            </form>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {requirements.map((req) => (
                <span key={req.id} className="badge badge-neutral" style={{ padding: '6px 10px' }}>
                  {req.productName} {req.maxUnitPrice ? `(≤ ${formatINR(req.maxUnitPrice)})` : ''}
                  <button
                    type="button"
                    onClick={() => removeRequirement(req.id)}
                    style={{ border: 'none', background: 'transparent', cursor: 'pointer', display: 'inline-flex', padding: 0 }}
                  >
                    <Trash2 size={12} />
                  </button>
                </span>
              ))}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {matches.map((m) => (
                <div
                  key={m.offerId}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 9,
                    padding: '10px 12px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{m.productName}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{m.reason}</div>
                  </div>
                  <span className="badge badge-teal">{m.score}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
