import React, { useState } from 'react';
import { Check, Star, ArrowRight, X } from 'lucide-react';
import { useApp } from '../context/AuthContext.jsx';
import { ORDER_STEPS, formatINR, formatDate } from '../services/utils.js';

export default function TransactionsPage() {
  const { shop, orders, advanceOrderStatus, rateOrder } = useApp();
  const [tab, setTab] = useState('all');
  const [ratingModal, setRatingModal] = useState(null);
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState('');

  const visibleOrders = orders.filter((o) => {
    if (tab === 'buying') return o.buyerUid === shop.uid;
    if (tab === 'selling') return o.sellerUid === shop.uid;
    return true;
  });

  const getNextStep = (status) => {
    const idx = ORDER_STEPS.findIndex((s) => s.key === status);
    if (idx < 0 || idx >= ORDER_STEPS.length - 1) return null;
    return ORDER_STEPS[idx + 1];
  };

  const handleRateSubmit = (e) => {
    e.preventDefault();
    if (!ratingModal) return;
    rateOrder(ratingModal.id, stars, comment);
    setRatingModal(null);
    setComment('');
    setStars(5);
  };

  return (
    <>
      <div className="toolbar">
        <div className="tabs">
          {[
            { key: 'all', label: `All Orders (${orders.length})` },
            { key: 'buying', label: 'Buying' },
            { key: 'selling', label: 'Selling' }
          ].map((t) => (
            <button
              key={t.key}
              className={`tab-btn ${tab === t.key ? 'active' : ''}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {visibleOrders.length === 0 ? (
          <div className="card empty-state">No transactions in this view yet.</div>
        ) : (
          visibleOrders.map((order) => {
            const currentIdx = ORDER_STEPS.findIndex((s) => s.key === order.status);
            const nextStep = getNextStep(order.status);
            const isBuyer = order.buyerUid === shop.uid;

            return (
              <div key={order.id} className="card">
                <div className="card-header">
                  <div>
                    <div className="card-title">
                      {order.productName}
                      <span className="badge badge-neutral">{order.id.toUpperCase()}</span>
                      <span className={`badge ${isBuyer ? 'badge-info' : 'badge-teal'}`}>
                        {isBuyer ? 'Buyer' : 'Seller'}
                      </span>
                    </div>
                    <div className="card-subtitle">
                      {order.buyerShopName} ← {order.sellerShopName} · {order.quantity} units @{' '}
                      {formatINR(order.unitPrice)} · Placed {formatDate(order.createdAt)}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 700, fontSize: 17 }}>{formatINR(order.totalAmount)}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {ORDER_STEPS[currentIdx]?.label || order.status}
                    </div>
                  </div>
                </div>

                <div className="card-body">
                  <div className="stepper">
                    {ORDER_STEPS.map((step, idx) => {
                      const cls = idx < currentIdx ? 'done' : idx === currentIdx ? 'current' : '';
                      return (
                        <div key={step.key} className={`step-item ${cls}`}>
                          <div className="step-dot">{idx < currentIdx ? <Check size={13} /> : idx + 1}</div>
                          <span>{step.label}</span>
                        </div>
                      );
                    })}
                  </div>

                  <div style={{ marginTop: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    {order.rating ? (
                      <div className="badge badge-success" style={{ padding: '6px 12px' }}>
                        <Star size={13} fill="currentColor" /> Rated {order.rating.stars}/5
                        {order.rating.comment ? ` — "${order.rating.comment}"` : ''}
                      </div>
                    ) : (
                      <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                        Step {currentIdx + 1} of 7 • Atomic inventory sync executes automatically upon completion.
                      </span>
                    )}

                    {nextStep && nextStep.key !== 'rated' && (
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => advanceOrderStatus(order.id, nextStep.key)}
                      >
                        Advance to {nextStep.label} <ArrowRight size={13} />
                      </button>
                    )}

                    {order.status === 'completed' && (
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => setRatingModal(order)}
                      >
                        <Star size={13} /> Submit Verified Rating
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {ratingModal && (
        <div className="modal-backdrop">
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <strong>Rate {ratingModal.sellerShopName}</strong>
              <button className="btn btn-ghost btn-icon" onClick={() => setRatingModal(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleRateSubmit}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className="btn btn-ghost btn-icon"
                      onClick={() => setStars(n)}
                    >
                      <Star
                        size={28}
                        color={n <= stars ? '#f59e0b' : '#cbd5e1'}
                        fill={n <= stars ? '#f59e0b' : 'none'}
                      />
                    </button>
                  ))}
                </div>
                <div className="form-field">
                  <label>Verified Review Comment</label>
                  <textarea
                    className="textarea"
                    rows={3}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Packaging, expiry accuracy, pickup speed…"
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setRatingModal(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Rating
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
