import React, { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  MapPin,
  Plus,
  Search,
  Sparkles,
  Star,
  Upload,
  X,
  ShoppingBag,
  Clock
} from 'lucide-react';
import { useApp } from '../context/AuthContext.jsx';
import {
  daysUntil,
  formatDate,
  formatINR,
  haversineKm
} from '../services/utils.js';
import { getProductImage } from '../services/ecommerceLookup.js';
import { getDiscountSuggestion } from '../services/aiClient.js';

export default function MarketplacePage() {
  const location = useLocation();
  const { shop, inventory, marketplaceOffers, publishOffer, placeOrder, addToast } = useApp();

  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('distance');
  const [showPublish, setShowPublish] = useState(false);
  const [orderModal, setOrderModal] = useState(null);
  const [orderQty, setOrderQty] = useState(5);

  const [offerForm, setOfferForm] = useState({
    productName: '',
    barcode: '',
    category: 'Dairy',
    quantity: 20,
    mrp: 74,
    discountedPrice: 54,
    expiryDate: '',
    notes: '',
    photoUrl: ''
  });
  const [aiDiscountHint, setAiDiscountHint] = useState(null);

  // Prefill from Expiry Alerts page when clicking "List Discounted Offer"
  useEffect(() => {
    const prefill = location.state?.prefillItem;
    if (prefill) {
      setOfferForm({
        productName: prefill.name,
        barcode: prefill.barcode || '',
        category: prefill.category || 'General',
        quantity: Math.max(1, prefill.quantity),
        mrp: prefill.sellingPrice,
        discountedPrice: Math.round(prefill.sellingPrice * 0.72),
        expiryDate: prefill.expiryDate || '',
        notes: 'Near-expiry batch — clean sealed packs ready for quick city pickup.',
        photoUrl: getProductImage(prefill.name, prefill.category || 'General')
      });
      setShowPublish(true);
    }
  }, [location.state]);

  const enrichedOffers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return marketplaceOffers
      .map((o) => ({
        ...o,
        distanceKm: haversineKm(shop.lat, shop.lng, o.lat, o.lng),
        daysLeft: daysUntil(o.expiryDate)
      }))
      .filter((o) => {
        if (o.status !== 'active' || o.remainingQuantity <= 0) return false;
        if (o.daysLeft !== null && o.daysLeft <= 0) return false;
        return (
          !q ||
          o.productName.toLowerCase().includes(q) ||
          o.sellerName.toLowerCase().includes(q) ||
          o.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'distance') return (a.distanceKm ?? 999) - (b.distanceKm ?? 999);
        if (sortBy === 'discount') return b.discountPercent - a.discountPercent;
        if (sortBy === 'expiry') return (a.daysLeft ?? 999) - (b.daysLeft ?? 999);
        return a.discountedPrice - b.discountedPrice;
      });
  }, [marketplaceOffers, shop.lat, shop.lng, search, sortBy]);

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      addToast('Please upload a valid image file.', 'danger');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setOfferForm((prev) => ({ ...prev, photoUrl: String(reader.result) }));
    };
    reader.readAsDataURL(file);
  };

  const handleSuggestDiscount = async () => {
    const d = daysUntil(offerForm.expiryDate);
    const res = await getDiscountSuggestion({
      mrp: Number(offerForm.mrp) || 100,
      daysLeft: d,
      excessQuantity: Number(offerForm.quantity) || 10,
      dailyVelocity: 2
    });
    setAiDiscountHint(res);
    if (!res.blocked) {
      setOfferForm((prev) => ({ ...prev, discountedPrice: res.suggestedPrice }));
    }
  };

  const handleSelectInventory = (itemId) => {
    const item = inventory.find((i) => i.id === itemId);
    if (!item) return;
    setOfferForm({
      productName: item.name,
      barcode: item.barcode || '',
      category: item.category,
      quantity: Math.max(1, item.quantity),
      mrp: item.sellingPrice,
      discountedPrice: Math.round(item.sellingPrice * 0.75),
      expiryDate: item.expiryDate || '',
      notes: '',
      photoUrl: ''
    });
    setAiDiscountHint(null);
  };

  const handlePublishSubmit = (e) => {
    e.preventDefault();
    const res = publishOffer(offerForm);
    if (res.ok) {
      setShowPublish(false);
      setAiDiscountHint(null);
    }
  };

  const handleConfirmOrder = () => {
    if (!orderModal) return;
    placeOrder(orderModal, orderQty);
    setOrderModal(null);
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
                  placeholder={`Search B2B offers in ${shop.city}…`}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <select
                className="select"
                style={{ width: 'auto' }}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="distance">Sort: Nearest First (Haversine)</option>
                <option value="discount">Sort: Highest Discount</option>
                <option value="expiry">Sort: Shortest Shelf Life</option>
                <option value="price">Sort: Lowest Unit Price</option>
              </select>
            </div>
            <button
              className="btn btn-primary"
              onClick={() => {
                setAiDiscountHint(null);
                setShowPublish(true);
              }}
            >
              <Plus size={15} /> Post City Offer
            </button>
          </div>
        </div>
      </div>

      <div className="grid-3">
        {enrichedOffers.length === 0 ? (
          <div className="card empty-state" style={{ gridColumn: '1 / -1' }}>
            No active non-expired offers match your search.
          </div>
        ) : (
          enrichedOffers.map((offer) => (
            <div key={offer.id} className="card offer-card">
              <div className="offer-img-wrap">
                <img src={offer.photoUrl} alt={offer.productName} />
                <span className="offer-discount-pill">{offer.discountPercent}% OFF</span>
                <span className="offer-distance-pill">
                  <MapPin size={12} /> {offer.distanceKm ?? '0.0'} km
                </span>
              </div>

              <div className="offer-body">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span className="badge badge-neutral">{offer.category}</span>
                  <span className="badge badge-warning">
                    <Clock size={11} /> {offer.daysLeft}d left
                  </span>
                </div>

                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{offer.productName}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {offer.sellerName} · {offer.area || offer.city}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                    <Star size={12} fill="#f59e0b" color="#f59e0b" />
                    {offer.sellerRating} ({offer.sellerRatingCount} verified ratings)
                  </div>
                </div>

                <div className="price-row">
                  <span className="price-now">{formatINR(offer.discountedPrice)}</span>
                  <span className="price-mrp">{formatINR(offer.mrp)}</span>
                  <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-secondary)' }}>
                    {offer.remainingQuantity} available
                  </span>
                </div>

                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Exp: {formatDate(offer.expiryDate)}
                  {offer.notes ? ` · ${offer.notes}` : ''}
                </div>

                <div style={{ marginTop: 'auto', paddingTop: 6 }}>
                  {offer.sellerUid === shop.uid ? (
                    <span className="badge badge-info" style={{ width: '100%', justifyContent: 'center', padding: 8 }}>
                      Your Listed Offer
                    </span>
                  ) : (
                    <button
                      className="btn btn-primary"
                      style={{ width: '100%' }}
                      onClick={() => {
                        setOrderModal(offer);
                        setOrderQty(Math.min(5, offer.remainingQuantity));
                      }}
                    >
                      <ShoppingBag size={15} /> Place B2B Order
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {showPublish && (
        <div className="modal-backdrop">
          <div className="modal">
            <div className="modal-header">
              <strong>Post Excess Stock to {shop.city} Marketplace</strong>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowPublish(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handlePublishSubmit}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="form-field">
                  <label>Quick-fill from your inventory</label>
                  <select className="select" defaultValue="" onChange={(e) => handleSelectInventory(e.target.value)}>
                    <option value="">Choose an inventory item…</option>
                    {inventory
                      .filter((i) => {
                        const d = daysUntil(i.expiryDate);
                        return d === null || d > 0;
                      })
                      .map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} ({i.quantity} left)
                        </option>
                      ))}
                  </select>
                </div>

                <div className="form-grid">
                  <div className="form-field full">
                    <label>Product Name *</label>
                    <input
                      className="input"
                      required
                      value={offerForm.productName}
                      onChange={(e) => setOfferForm({ ...offerForm, productName: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label>Quantity *</label>
                    <input
                      className="input"
                      type="number"
                      min="1"
                      required
                      value={offerForm.quantity}
                      onChange={(e) => setOfferForm({ ...offerForm, quantity: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label>Expiry Date * (expired blocked)</label>
                    <input
                      className="input"
                      type="date"
                      required
                      value={offerForm.expiryDate}
                      onChange={(e) => setOfferForm({ ...offerForm, expiryDate: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label>MRP / Regular Price (₹)</label>
                    <input
                      className="input"
                      type="number"
                      min="1"
                      required
                      value={offerForm.mrp}
                      onChange={(e) => setOfferForm({ ...offerForm, mrp: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label>Discounted B2B Price (₹)</label>
                    <input
                      className="input"
                      type="number"
                      min="1"
                      required
                      value={offerForm.discountedPrice}
                      onChange={(e) => setOfferForm({ ...offerForm, discountedPrice: e.target.value })}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleSuggestDiscount}>
                    <Sparkles size={14} /> AI Suggest Discount
                  </button>
                  {aiDiscountHint && (
                    <span className={`badge ${aiDiscountHint.blocked ? 'badge-danger' : 'badge-teal'}`}>
                      {aiDiscountHint.blocked
                        ? aiDiscountHint.reason
                        : `Suggested: ${aiDiscountHint.discountPercent}% off (${formatINR(aiDiscountHint.suggestedPrice)})`}
                    </span>
                  )}
                </div>

                <div className="form-field">
                  <label>Mandatory Product Photograph *</label>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                      <Upload size={14} /> Upload Photo
                      <input type="file" accept="image/*" hidden onChange={handlePhotoUpload} />
                    </label>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() =>
                        setOfferForm((prev) => ({
                          ...prev,
                          photoUrl: getProductImage(prev.productName || 'Product Lot', prev.category || 'Retail')
                        }))
                      }
                    >
                      Use Sample Lot Image (Demo)
                    </button>
                  </div>
                  {offerForm.photoUrl && (
                    <img
                      src={offerForm.photoUrl}
                      alt="Preview"
                      style={{ marginTop: 8, height: 120, width: '100%', objectFit: 'cover', borderRadius: 8 }}
                    />
                  )}
                </div>

                <div className="form-field">
                  <label>Notes for Buyers</label>
                  <input
                    className="input"
                    value={offerForm.notes}
                    onChange={(e) => setOfferForm({ ...offerForm, notes: e.target.value })}
                    placeholder="Storage condition, pickup timing…"
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowPublish(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Publish City Offer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {orderModal && (
        <div className="modal-backdrop">
          <div className="modal" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <strong>Place B2B Order</strong>
              <button className="btn btn-ghost btn-icon" onClick={() => setOrderModal(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 16 }}>{orderModal.productName}</div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  Seller: {orderModal.sellerName} ({orderModal.distanceKm} km away)
                </div>
              </div>
              <div className="form-field">
                <label>Order Quantity (max {orderModal.remainingQuantity})</label>
                <input
                  className="input"
                  type="number"
                  min="1"
                  max={orderModal.remainingQuantity}
                  value={orderQty}
                  onChange={(e) => setOrderQty(Number(e.target.value))}
                />
              </div>
              <div style={{ background: 'var(--surface-alt)', padding: 12, borderRadius: 8, display: 'flex', justifyContent: 'space-between' }}>
                <span>Total Amount</span>
                <strong>{formatINR(orderQty * orderModal.discountedPrice)}</strong>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setOrderModal(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleConfirmOrder}>Confirm Order</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
