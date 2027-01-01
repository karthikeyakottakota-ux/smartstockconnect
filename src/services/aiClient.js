import { daysUntil, haversineKm } from './utils.js';

const AI_BASE = '/api/ai';

async function postJson(path, body, timeoutMs = 1200) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${AI_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`AI backend HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function localPredictDemand(inventory, sales) {
  const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
  const recentSales = sales.filter((s) => new Date(s.createdAt).getTime() >= cutoff);

  const byItem = new Map();
  for (const sale of recentSales) {
    const dayKey = new Date(sale.createdAt).toISOString().slice(0, 10);
    for (const line of sale.items || []) {
      const entry = byItem.get(line.itemId) || { units: 0, days: new Set() };
      entry.units += Number(line.quantity) || 0;
      entry.days.add(dayKey);
      byItem.set(line.itemId, entry);
    }
  }

  return inventory.map((item) => {
    const stats = byItem.get(item.id) || { units: 0, days: new Set() };
    const activeDays = stats.days.size;

    if (activeDays < 3 || stats.units < 3) {
      return {
        itemId: item.id,
        name: item.name,
        category: item.category,
        currentStock: item.quantity,
        dailyVelocity: null,
        daysUntilStockout: null,
        recommendedRestock: 0,
        status: 'insufficient_data',
        confidence: 'Low (insufficient history)',
        explanation: `Only ${stats.units} unit(s) sold across ${activeDays} day(s) in the last 14 days. At least 3 distinct sale days are needed for an honest forecast.`
      };
    }

    const dailyVelocity = Math.round((stats.units / 14) * 100) / 100;
    const daysLeft = dailyVelocity > 0 ? Math.floor(item.quantity / dailyVelocity) : 999;
    const targetStock = Math.ceil(dailyVelocity * 14);
    const recommendedRestock = Math.max(0, targetStock - item.quantity);

    let status = 'healthy';
    if (daysLeft <= 4) status = 'critical';
    else if (daysLeft <= 10) status = 'reorder_soon';
    else if (item.quantity > targetStock * 1.4) status = 'overstock';

    const explanation =
      status === 'critical'
        ? `Selling ~${dailyVelocity}/day (${stats.units} in 14d). Current stock of ${item.quantity} may run out in ~${daysLeft} day(s). Recommend restocking ${recommendedRestock} ${item.unit || 'units'}.`
        : status === 'reorder_soon'
        ? `Selling ~${dailyVelocity}/day. Approximately ${daysLeft} days of cover remain; reorder ${recommendedRestock} ${item.unit || 'units'} soon to keep a 14-day buffer.`
        : status === 'overstock'
        ? `Stock (${item.quantity}) exceeds 14-day demand (~${targetStock}). Consider a city marketplace offer if shelf life is short.`
        : `Healthy cover (~${daysLeft} days) at ~${dailyVelocity}/day sales velocity.`;

    return {
      itemId: item.id,
      name: item.name,
      category: item.category,
      currentStock: item.quantity,
      dailyVelocity,
      daysUntilStockout: daysLeft,
      recommendedRestock,
      status,
      confidence: activeDays >= 7 ? 'High' : 'Medium',
      explanation
    };
  });
}

function localSuggestDiscount({ mrp, daysLeft, excessQuantity, dailyVelocity = 1 }) {
  if (daysLeft !== null && daysLeft <= 0) {
    return {
      blocked: true,
      discountPercent: 0,
      suggestedPrice: 0,
      reason: 'Expired items are strictly blocked from the SmartStock Connect marketplace.'
    };
  }

  let discount = 10;
  if (daysLeft !== null) {
    if (daysLeft <= 3) discount += 30;
    else if (daysLeft <= 7) discount += 22;
    else if (daysLeft <= 15) discount += 14;
    else if (daysLeft <= 45) discount += 8;
  }
  if (excessQuantity >= 40) discount += 6;
  else if (excessQuantity >= 20) discount += 3;

  if (dailyVelocity < 1) discount += 5;

  discount = Math.min(60, Math.max(10, Math.round(discount)));
  const suggestedPrice = Math.max(1, Math.round(Number(mrp) * (1 - discount / 100)));

  return {
    blocked: false,
    discountPercent: discount,
    suggestedPrice,
    reason: `Calculated from ${daysLeft ?? 'long'} day(s) shelf life, ${excessQuantity} excess units, and ~${dailyVelocity}/day sales speed.`
  };
}

function localMatchOffers(offers, requirements, predictions, buyerShop) {
  const needs = [];
  for (const req of requirements || []) {
    needs.push({
      name: req.productName.toLowerCase(),
      label: req.productName,
      maxPrice: Number(req.maxUnitPrice) || Infinity,
      source: 'Watchlist'
    });
  }
  for (const p of predictions || []) {
    if (p.status === 'critical' || p.status === 'reorder_soon') {
      if (!needs.some((n) => n.name === p.name.toLowerCase())) {
        needs.push({
          name: p.name.toLowerCase(),
          label: p.name,
          maxPrice: Infinity,
          source: `AI Stockout (${p.daysUntilStockout}d left)`
        });
      }
    }
  }

  const matches = [];
  for (const offer of offers || []) {
    const expDays = daysUntil(offer.expiryDate);
    if (offer.status !== 'active' || offer.remainingQuantity <= 0 || (expDays !== null && expDays <= 0)) {
      continue;
    }
    if (offer.sellerUid === buyerShop?.uid) continue;

    const offerName = offer.productName.toLowerCase();
    const hit = needs.find(
      (n) => offerName.includes(n.name) || n.name.includes(offerName.split(' ')[0])
    );
    if (!hit) continue;

    const dist = haversineKm(buyerShop?.lat, buyerShop?.lng, offer.lat, offer.lng);
    const score = Math.min(
      99,
      Math.round(
        52 +
          Math.min(25, offer.discountPercent * 0.8) +
          (dist !== null ? Math.max(0, 15 - dist * 1.2) : 6) +
          (offer.discountedPrice <= hit.maxPrice ? 7 : 0)
      )
    );

    matches.push({
      offerId: offer.id,
      productName: offer.productName,
      sellerName: offer.sellerName,
      discountedPrice: offer.discountedPrice,
      discountPercent: offer.discountPercent,
      distanceKm: dist,
      expiryDays: expDays,
      score,
      reason: `Matched ${hit.source} • ${offer.discountPercent}% off • ${dist ?? 'local'} km away`
    });
  }

  return matches.sort((a, b) => b.score - a.score);
}

export async function getDemandPredictions(inventory, sales) {
  try {
    const data = await postJson('/predict-demand', { inventory, sales });
    return { engine: 'fastapi', predictions: data.predictions };
  } catch {
    return { engine: 'local-fallback', predictions: localPredictDemand(inventory, sales) };
  }
}

export async function getDiscountSuggestion(params) {
  try {
    const data = await postJson('/suggest-discount', params);
    return { engine: 'fastapi', ...data };
  } catch {
    return { engine: 'local-fallback', ...localSuggestDiscount(params) };
  }
}

export async function getOfferMatches(offers, requirements, predictions, buyerShop) {
  try {
    const data = await postJson('/match-offers', { offers, requirements, predictions, buyerShop });
    return { engine: 'fastapi', matches: data.matches };
  } catch {
    return {
      engine: 'local-fallback',
      matches: localMatchOffers(offers, requirements, predictions, buyerShop)
    };
  }
}
