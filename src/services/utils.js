export function formatINR(value) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2
  }).format(num);
}

export function formatDate(input) {
  if (!input) return '—';
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

export function daysUntil(dateInput) {
  if (!dateInput) return null;
  const target = new Date(dateInput);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  if ([lat1, lng1, lat2, lng2].some((v) => typeof v !== 'number' || Number.isNaN(v))) {
    return null;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function generateShopId(city = 'GEN') {
  const code = city.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
  const num = Math.floor(1000 + Math.random() * 9000);
  return `SSC-${code}-${num}`;
}

export function makeProductImageDataUrl(title, accent = '#0f766e', tag = 'STOCK') {
  const safeTitle = String(title || 'Product').slice(0, 26).replace(/[<>&"]/g, '');
  const safeTag = String(tag || '').slice(0, 14).replace(/[<>&"]/g, '');
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="600" height="360" viewBox="0 0 600 360">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${accent}" stop-opacity="0.16"/>
          <stop offset="100%" stop-color="${accent}" stop-opacity="0.34"/>
        </linearGradient>
      </defs>
      <rect width="600" height="360" fill="url(#g)"/>
      <rect x="210" y="72" width="180" height="175" rx="18" fill="#ffffff" stroke="${accent}" stroke-width="4" stroke-opacity="0.45"/>
      <rect x="234" y="102" width="132" height="22" rx="6" fill="${accent}" opacity="0.85"/>
      <rect x="248" y="142" width="104" height="12" rx="4" fill="#cbd5e1"/>
      <rect x="262" y="164" width="76" height="12" rx="4" fill="#e2e8f0"/>
      <text x="300" y="218" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="18" font-weight="700" fill="${accent}">${safeTag}</text>
      <text x="300" y="294" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="22" font-weight="700" fill="#0f172a">${safeTitle}</text>
    </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

export const LOCAL_BARCODE_CATALOG = {
  '8901058851434': { name: 'Maggi 2-Minute Noodles (Pack of 12)', category: 'Instant Food', costPrice: 142, sellingPrice: 168, unit: 'pack' },
  '8901725121112': { name: 'Aashirvaad Select Atta 5kg', category: 'Staples', costPrice: 245, sellingPrice: 285, unit: 'bag' },
  '8901262150118': { name: 'Amul Taaza Toned Milk 1L', category: 'Dairy', costPrice: 66, sellingPrice: 74, unit: 'carton' },
  '8901491101837': { name: 'Lay’s Classic Salted 90g', category: 'Snacks', costPrice: 28, sellingPrice: 35, unit: 'pack' },
  '8901030865224': { name: 'Surf Excel Matic Liquid 1L', category: 'Home Care', costPrice: 198, sellingPrice: 245, unit: 'bottle' },
  '8901063152847': { name: 'Britannia Good Day Butter 200g', category: 'Bakery', costPrice: 32, sellingPrice: 40, unit: 'pack' }
};

export async function lookupBarcode(barcode) {
  const clean = String(barcode || '').trim();
  if (!clean) return null;
  if (LOCAL_BARCODE_CATALOG[clean]) {
    return { ...LOCAL_BARCODE_CATALOG[clean], barcode: clean, source: 'Local Retail Catalog' };
  }
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(clean)}.json`);
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.status === 1 && data.product) {
      return {
        barcode: clean,
        name: data.product.product_name || data.product.brands || `Product ${clean}`,
        category: (data.product.categories || '').split(',')[0] || 'General',
        unit: 'unit',
        source: 'OpenFoodFacts'
      };
    }
  } catch {
    // Offline or blocked network; fall back cleanly to manual entry.
  }
  return null;
}

export const ORDER_STEPS = [
  { key: 'placed', label: 'Order Placed' },
  { key: 'confirmed', label: 'Seller Confirmed' },
  { key: 'handed_over', label: 'Handed Over' },
  { key: 'received', label: 'Receipt Confirmed' },
  { key: 'inventory_synced', label: 'Inventory Synced' },
  { key: 'completed', label: 'Completed' },
  { key: 'rated', label: 'Seller Rated' }
];
