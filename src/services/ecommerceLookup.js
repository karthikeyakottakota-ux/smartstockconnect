import { makeProductImageDataUrl, daysUntil } from './utils.js';

export function getProductImage(name = '', category = '') {
  const n = String(name).toLowerCase();
  const c = String(category).toLowerCase();

  if (n.includes('oil') || n.includes('groundnut') || n.includes('sunflower')) {
    return '/images/groundnut-oil.jpg';
  }
  if (n.includes('milk') || n.includes('taaza')) {
    return '/images/milk.jpg';
  }
  if (n.includes('noodle') || n.includes('maggi') || n.includes('pasta')) {
    return '/images/noodles.jpg';
  }
  if (n.includes('atta') || n.includes('flour') || n.includes('wheat')) {
    return '/images/atta.jpg';
  }
  if (n.includes('biscuit') || n.includes('cookie') || n.includes('good day') || n.includes('butter')) {
    return '/images/biscuits.jpg';
  }
  if (n.includes('chip') || n.includes('lay') || n.includes('snack')) {
    return '/images/chips.jpg';
  }
  if (n.includes('surf') || n.includes('detergent') || n.includes('liquid') || c.includes('home care')) {
    return '/images/detergent.svg';
  }
  if (n.includes('yogurt') || n.includes('curd') || n.includes('epigamia')) {
    return '/images/yogurt.svg';
  }

  return makeProductImageDataUrl(name || 'Product', '#0f766e', category || 'RETAIL');
}

export function computeAiRetailDiscount(item, dailyVelocity = 1) {
  const mrp = Number(item.sellingPrice) || 0;
  const expDays = daysUntil(item.expiryDate);

  if (expDays !== null && expDays <= 0) {
    return {
      mrp,
      discountedPrice: 0,
      discountPercent: 0,
      blocked: true,
      reason: 'Expired — blocked from sale'
    };
  }

  let discountPercent = 0;
  let reason = 'Regular shelf price';

  if (expDays !== null && expDays <= 5) {
    discountPercent = 30;
    reason = `AI near-expiry markdown (${expDays}d left)`;
  } else if (expDays !== null && expDays <= 10) {
    discountPercent = 25;
    reason = `AI expiry clearance (${expDays}d left)`;
  } else if (expDays !== null && expDays <= 20) {
    discountPercent = 20;
    reason = `AI fast-move discount (${expDays}d left)`;
  } else if (item.quantity >= (item.minThreshold || 10) * 2.5) {
    discountPercent = 20;
    reason = 'AI overstock velocity markdown';
  }

  if (discountPercent > 0) {
    if (item.quantity >= 50) discountPercent += 5;
    if (dailyVelocity < 1.2) discountPercent += 5;
    discountPercent = Math.min(50, discountPercent);
  }

  const discountedPrice =
    discountPercent > 0 ? Math.max(1, Math.round(mrp * (1 - discountPercent / 100))) : mrp;

  return {
    mrp,
    discountedPrice,
    discountPercent,
    expDays,
    blocked: false,
    reason
  };
}

const REFERENCE_CATALOG = [
  { match: ['groundnut', 'cooking oil', 'oil'], basePrice: 300, unit: '1L bottle', category: 'Staples' },
  { match: ['milk', 'amul', 'taaza'], basePrice: 74, unit: '1L carton', category: 'Dairy' },
  { match: ['maggi', 'noodle'], basePrice: 168, unit: 'pack of 12', category: 'Instant Food' },
  { match: ['atta', 'flour', 'aashirvaad'], basePrice: 285, unit: '5kg bag', category: 'Staples' },
  { match: ['biscuit', 'cookie', 'good day', 'britannia'], basePrice: 40, unit: '200g pack', category: 'Bakery' },
  { match: ['chips', 'lays', 'lay'], basePrice: 35, unit: '90g pack', category: 'Snacks' },
  { match: ['surf', 'detergent', 'matic'], basePrice: 245, unit: '1L bottle', category: 'Home Care' },
  { match: ['yogurt', 'curd', 'epigamia'], basePrice: 55, unit: '90g cup', category: 'Dairy' },
  { match: ['sugar'], basePrice: 52, unit: '1kg pack', category: 'Staples' },
  { match: ['rice', 'basmati'], basePrice: 118, unit: '1kg pack', category: 'Staples' },
  { match: ['tea', 'chai'], basePrice: 165, unit: '250g pack', category: 'Beverages' },
  { match: ['coffee'], basePrice: 295, unit: '100g jar', category: 'Beverages' },
  { match: ['soap'], basePrice: 48, unit: '125g bar', category: 'Personal Care' },
  { match: ['butter'], basePrice: 58, unit: '100g pack', category: 'Dairy' },
  { match: ['bread'], basePrice: 45, unit: '400g loaf', category: 'Bakery' },
  { match: ['egg'], basePrice: 84, unit: '12 pcs tray', category: 'Dairy' }
];

function stableHash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) % 997;
  }
  return h;
}

export function getEcommerceComparisons(rawQuery) {
  const query = String(rawQuery || '').trim();
  const qLower = query.toLowerCase();
  const encoded = encodeURIComponent(query);

  const hit = REFERENCE_CATALOG.find((entry) =>
    entry.match.some((kw) => qLower.includes(kw))
  );

  const basePrice = hit ? hit.basePrice : null;
  const h = stableHash(qLower);

  const platforms = [
    {
      id: 'instamart',
      name: 'Swiggy Instamart',
      shortName: 'Instamart',
      accent: '#fc8019',
      delivery: '10–15 min',
      url: `https://www.swiggy.com/instamart/search?query=${encoded}`,
      delta: hit ? -0.05 + (h % 4) * 0.01 : null
    },
    {
      id: 'amazon',
      name: 'Amazon Fresh / IN',
      shortName: 'Amazon',
      accent: '#f59e0b',
      delivery: 'Same / Next day',
      url: `https://www.amazon.in/s?k=${encoded}`,
      delta: hit ? -0.08 + ((h + 2) % 5) * 0.015 : null
    },
    {
      id: 'flipkart',
      name: 'Flipkart Grocery',
      shortName: 'Flipkart',
      accent: '#2563eb',
      delivery: 'Next day',
      url: `https://www.flipkart.com/search?q=${encoded}`,
      delta: hit ? -0.06 + ((h + 1) % 5) * 0.012 : null
    },
    {
      id: 'reliance',
      name: 'Reliance / JioMart',
      shortName: 'Reliance',
      accent: '#dc2626',
      delivery: '2–6 hrs',
      url: `https://www.jiomart.com/search/${encoded}`,
      delta: hit ? -0.09 + ((h + 3) % 4) * 0.015 : null
    }
  ];

  const priced = platforms.map((p) => {
    const estimatedPrice = basePrice ? Math.max(10, Math.round(basePrice * (1 + p.delta))) : null;
    return {
      ...p,
      mrp: basePrice,
      estimatedPrice,
      discountPercent:
        basePrice && estimatedPrice ? Math.max(0, Math.round(((basePrice - estimatedPrice) / basePrice) * 100)) : 0,
      unit: hit?.unit || null,
      isEstimate: Boolean(estimatedPrice)
    };
  });

  if (basePrice) {
    const minPrice = Math.min(...priced.map((p) => p.estimatedPrice));
    return {
      query,
      imageUrl: getProductImage(query, hit?.category || ''),
      hasReferenceEstimate: true,
      offers: priced
        .map((p) => ({ ...p, isBest: p.estimatedPrice === minPrice }))
        .sort((a, b) => a.estimatedPrice - b.estimatedPrice)
    };
  }

  return {
    query,
    imageUrl: getProductImage(query, 'Retail'),
    hasReferenceEstimate: false,
    offers: priced.map((p) => ({ ...p, isBest: false }))
  };
}
