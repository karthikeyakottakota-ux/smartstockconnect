import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Ban, Store, SlidersHorizontal } from 'lucide-react';
import { useApp } from '../context/AuthContext.jsx';
import { daysUntil, formatDate, formatINR } from '../services/utils.js';

export default function ExpiryAlertsPage() {
  const navigate = useNavigate();
  const { inventory, expiryThresholds, setExpiryThresholds } = useApp();

  const buckets = useMemo(() => {
    const expired = [];
    const critical = [];
    const urgent = [];
    const upcoming = [];

    for (const item of inventory) {
      const d = daysUntil(item.expiryDate);
      if (d === null) continue;
      const enriched = { ...item, daysLeft: d };
      if (d <= 0) expired.push(enriched);
      else if (d <= expiryThresholds.critical) critical.push(enriched);
      else if (d <= expiryThresholds.urgent) urgent.push(enriched);
      else if (d <= expiryThresholds.upcoming) upcoming.push(enriched);
    }

    return {
      expired: expired.sort((a, b) => a.daysLeft - b.daysLeft),
      critical: critical.sort((a, b) => a.daysLeft - b.daysLeft),
      urgent: urgent.sort((a, b) => a.daysLeft - b.daysLeft),
      upcoming: upcoming.sort((a, b) => a.daysLeft - b.daysLeft)
    };
  }, [inventory, expiryThresholds]);

  const handleListOffer = (item) => {
    navigate('/marketplace', { state: { prefillItem: item } });
  };

  const renderGroup = (title, items, badgeClass, blocked = false) => (
    <div className="card">
      <div className="card-header">
        <div className="card-title">
          {blocked ? <Ban size={17} color="var(--danger)" /> : <AlertTriangle size={17} color="var(--warning)" />}
          {title}
        </div>
        <span className={`badge ${badgeClass}`}>{items.length} SKU(s)</span>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Stock</th>
              <th>Expiry Date</th>
              <th>Value at Risk</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                  No items in this bracket.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{item.name}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{item.category}</div>
                  </td>
                  <td>
                    {item.quantity} {item.unit}
                  </td>
                  <td>
                    <div>{formatDate(item.expiryDate)}</div>
                    <div style={{ fontSize: 11.5, color: blocked ? 'var(--danger)' : 'var(--text-muted)' }}>
                      {blocked ? `${Math.abs(item.daysLeft)} day(s) expired` : `${item.daysLeft} day(s) left`}
                    </div>
                  </td>
                  <td>{formatINR(item.quantity * item.costPrice)}</td>
                  <td>
                    {blocked ? (
                      <span className="badge badge-danger">
                        <Ban size={11} /> Blocked from Marketplace
                      </span>
                    ) : (
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => handleListOffer(item)}
                      >
                        <Store size={13} /> List Discounted Offer
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <>
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <SlidersHorizontal size={16} /> Alert Threshold Settings (days before expiry)
          </div>
        </div>
        <div className="card-body">
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            {['critical', 'urgent', 'upcoming'].map((key) => (
              <div className="form-field" key={key} style={{ width: 170 }}>
                <label style={{ textTransform: 'capitalize' }}>{key} Window (days)</label>
                <input
                  className="input"
                  type="number"
                  min="1"
                  max="120"
                  value={expiryThresholds[key]}
                  onChange={(e) =>
                    setExpiryThresholds({
                      ...expiryThresholds,
                      [key]: Math.max(1, Number(e.target.value) || 1)
                    })
                  }
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="alert alert-danger">
        <Ban size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Safety Policy Enforced:</strong> Expired products are strictly blocked from the
          city-level B2B marketplace both in the UI and in Firestore security rules (
          <code>expiryTimestamp &gt; request.time.toMillis()</code>).
        </div>
      </div>

      {renderGroup('Expired — Blocked from Marketplace', buckets.expired, 'badge-danger', true)}
      {renderGroup(`Critical (≤ ${expiryThresholds.critical} days)`, buckets.critical, 'badge-danger')}
      {renderGroup(`Urgent (≤ ${expiryThresholds.urgent} days)`, buckets.urgent, 'badge-warning')}
      {renderGroup(`Upcoming (≤ ${expiryThresholds.upcoming} days)`, buckets.upcoming, 'badge-info')}
    </>
  );
}
