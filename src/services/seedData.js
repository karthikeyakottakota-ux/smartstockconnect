import { getProductImage } from './ecommerceLookup.js';

function offsetIsoDate(daysFromNow) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

function offsetIsoDateTime(daysAgo, hour = 14) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, Math.floor(Math.random() * 50), 0, 0);
  return d.toISOString();
}

export const DEMO_SHOP = {
  uid: 'demo-shop-koramangala',
  shopId: 'SSC-BLR-4821',
  shopName: 'Kaveri Fresh Mart',
  ownerName: 'Karthik Rao',
  email: 'demo@smartstockconnect.local',
  city: 'Bengaluru',
  cityNormalized: 'bengaluru',
  area: 'Koramangala 4th Block',
  phone: '+91 98450 22190',
  licenceNumber: 'KA-BLR-2025-4821',
  verified: true,
  lat: 12.9352,
  lng: 77.6245,
  avgRating: 4.8,
  ratingCount: 24,
  ratingSum: 115,
  completedOrders: 29
};

export function buildSeedData() {
  const inventory = [
    {
      id: 'inv-1',
      barcode: '8901262150118',
      name: 'Amul Taaza Toned Milk 1L',
      category: 'Dairy',
      quantity: 14,
      minThreshold: 20,
      costPrice: 66,
      sellingPrice: 74,
      unit: 'carton',
      expiryDate: offsetIsoDate(3),
      updatedAt: offsetIsoDateTime(0, 10)
    },
    {
      id: 'inv-2',
      barcode: '8901058851434',
      name: 'Maggi 2-Minute Noodles (Pack of 12)',
      category: 'Instant Food',
      quantity: 48,
      minThreshold: 18,
      costPrice: 142,
      sellingPrice: 168,
      unit: 'pack',
      expiryDate: offsetIsoDate(180),
      updatedAt: offsetIsoDateTime(1, 12)
    },
    {
      id: 'inv-3',
      barcode: '8901725121112',
      name: 'Aashirvaad Select Atta 5kg',
      category: 'Staples',
      quantity: 9,
      minThreshold: 15,
      costPrice: 245,
      sellingPrice: 285,
      unit: 'bag',
      expiryDate: offsetIsoDate(75),
      updatedAt: offsetIsoDateTime(0, 9)
    },
    {
      id: 'inv-4',
      barcode: '8901063152847',
      name: 'Britannia Good Day Butter 200g',
      category: 'Bakery',
      quantity: 82,
      minThreshold: 25,
      costPrice: 32,
      sellingPrice: 40,
      unit: 'pack',
      expiryDate: offsetIsoDate(8),
      updatedAt: offsetIsoDateTime(2, 16)
    },
    {
      id: 'inv-5',
      barcode: '8901491101837',
      name: 'Lay’s Classic Salted 90g',
      category: 'Snacks',
      quantity: 64,
      minThreshold: 20,
      costPrice: 28,
      sellingPrice: 35,
      unit: 'pack',
      expiryDate: offsetIsoDate(16),
      updatedAt: offsetIsoDateTime(1, 15)
    },
    {
      id: 'inv-6',
      barcode: '8901030865224',
      name: 'Surf Excel Matic Liquid 1L',
      category: 'Home Care',
      quantity: 22,
      minThreshold: 10,
      costPrice: 198,
      sellingPrice: 245,
      unit: 'bottle',
      expiryDate: offsetIsoDate(310),
      updatedAt: offsetIsoDateTime(3, 11)
    },
    {
      id: 'inv-7',
      barcode: '8902080102215',
      name: 'Epigamia Greek Yogurt Strawberry 90g',
      category: 'Dairy',
      quantity: 12,
      minThreshold: 10,
      costPrice: 42,
      sellingPrice: 55,
      unit: 'cup',
      expiryDate: offsetIsoDate(-2),
      updatedAt: offsetIsoDateTime(4, 17)
    },
    {
      id: 'inv-8',
      barcode: '8906010304451',
      name: 'Cold-Pressed Groundnut Oil 1L',
      category: 'Staples',
      quantity: 18,
      minThreshold: 8,
      costPrice: 230,
      sellingPrice: 300,
      unit: 'bottle',
      expiryDate: offsetIsoDate(4),
      updatedAt: offsetIsoDateTime(0, 11)
    }
  ];

  // Build 14 days of realistic sales history (leave inv-8 with only 1 sale to show honest insufficient-data reporting)
  const sales = [];
  let saleCounter = 1;
  const dailyPatterns = [
    { itemId: 'inv-1', name: 'Amul Taaza Toned Milk 1L', unitPrice: 74, unitCost: 66, minQ: 4, maxQ: 7 },
    { itemId: 'inv-2', name: 'Maggi 2-Minute Noodles (Pack of 12)', unitPrice: 168, unitCost: 142, minQ: 2, maxQ: 5 },
    { itemId: 'inv-3', name: 'Aashirvaad Select Atta 5kg', unitPrice: 285, unitCost: 245, minQ: 2, maxQ: 4 },
    { itemId: 'inv-4', name: 'Britannia Good Day Butter 200g', unitPrice: 40, unitCost: 32, minQ: 3, maxQ: 6 },
    { itemId: 'inv-5', name: 'Lay’s Classic Salted 90g', unitPrice: 35, unitCost: 28, minQ: 2, maxQ: 5 },
    { itemId: 'inv-6', name: 'Surf Excel Matic Liquid 1L', unitPrice: 245, unitCost: 198, minQ: 1, maxQ: 2 }
  ];

  for (let day = 13; day >= 0; day -= 1) {
    const itemsToday = dailyPatterns
      .filter((_, idx) => (day + idx) % 2 === 0 || idx < 3)
      .map((p, idx) => {
        const qty = p.minQ + ((day * 3 + idx * 2) % (p.maxQ - p.minQ + 1));
        return {
          itemId: p.itemId,
          name: p.name,
          quantity: qty,
          unitPrice: p.unitPrice,
          unitCost: p.unitCost
        };
      });

    const totalRevenue = itemsToday.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);
    const totalCost = itemsToday.reduce((sum, i) => sum + i.quantity * i.unitCost, 0);

    sales.push({
      id: `sale-${saleCounter++}`,
      items: itemsToday,
      totalRevenue,
      totalCost,
      grossProfit: totalRevenue - totalCost,
      paymentMethod: day % 3 === 0 ? 'Cash' : 'UPI',
      createdAt: offsetIsoDateTime(day, 11 + (day % 7))
    });
  }

  // Single sale for inv-8 (insufficient history for reliable AI forecast)
  sales.push({
    id: `sale-${saleCounter++}`,
    items: [{ itemId: 'inv-8', name: 'Cold-Pressed Groundnut Oil 1L', quantity: 1, unitPrice: 280, unitCost: 230 }],
    totalRevenue: 280,
    totalCost: 230,
    grossProfit: 50,
    paymentMethod: 'UPI',
    createdAt: offsetIsoDateTime(1, 18)
  });

  const expenses = [
    { id: 'exp-1', title: 'Store Electricity Bill', category: 'Utilities', amount: 3450, date: offsetIsoDate(-5) },
    { id: 'exp-2', title: 'Local Delivery Fuel & Handling', category: 'Logistics', amount: 1180, date: offsetIsoDate(-3) },
    { id: 'exp-3', title: 'Carry Bags & Packaging', category: 'Supplies', amount: 640, date: offsetIsoDate(-1) }
  ];

  const marketplaceOffers = [
    {
      id: 'off-1',
      sellerUid: 'shop-indiranagar',
      sellerShopId: 'SSC-BLR-1194',
      sellerName: 'Indiranagar Super Needs',
      sellerRating: 4.9,
      sellerRatingCount: 41,
      city: 'Bengaluru',
      cityNormalized: 'bengaluru',
      area: 'Indiranagar 100ft Rd',
      lat: 12.9716,
      lng: 77.6412,
      productName: 'Amul Taaza Toned Milk 1L',
      barcode: '8901262150118',
      category: 'Dairy',
      quantity: 40,
      remainingQuantity: 40,
      mrp: 74,
      discountedPrice: 54,
      discountPercent: 27,
      expiryDate: offsetIsoDate(6),
      expiryTimestamp: new Date(offsetIsoDate(6)).getTime(),
      photoUrl: getProductImage('Amul Taaza Toned Milk 1L', 'Dairy'),
      notes: 'Cold-chain stored sealed cartons. Bulk pickup preferred.',
      status: 'active',
      createdAt: offsetIsoDateTime(0, 8)
    },
    {
      id: 'off-2',
      sellerUid: 'shop-hsr',
      sellerShopId: 'SSC-BLR-3302',
      sellerName: 'HSR Value Grocers',
      sellerRating: 4.6,
      sellerRatingCount: 19,
      city: 'Bengaluru',
      cityNormalized: 'bengaluru',
      area: 'HSR Layout Sector 2',
      lat: 12.9121,
      lng: 77.6446,
      productName: 'Aashirvaad Select Atta 5kg',
      barcode: '8901725121112',
      category: 'Staples',
      quantity: 25,
      remainingQuantity: 18,
      mrp: 285,
      discountedPrice: 222,
      discountPercent: 22,
      expiryDate: offsetIsoDate(42),
      expiryTimestamp: new Date(offsetIsoDate(42)).getTime(),
      photoUrl: getProductImage('Aashirvaad Select Atta 5kg', 'Staples'),
      notes: 'Excess festival stock — moisture-free pallet storage.',
      status: 'active',
      createdAt: offsetIsoDateTime(1, 9)
    },
    {
      id: 'off-3',
      sellerUid: 'shop-jayanagar',
      sellerShopId: 'SSC-BLR-7710',
      sellerName: 'Jayanagar Kirana Hub',
      sellerRating: 4.7,
      sellerRatingCount: 33,
      city: 'Bengaluru',
      cityNormalized: 'bengaluru',
      area: 'Jayanagar 4th Block',
      lat: 12.9299,
      lng: 77.5824,
      productName: 'Britannia Good Day Butter 200g',
      barcode: '8901063152847',
      category: 'Bakery',
      quantity: 60,
      remainingQuantity: 60,
      mrp: 40,
      discountedPrice: 26,
      discountPercent: 35,
      expiryDate: offsetIsoDate(11),
      expiryTimestamp: new Date(offsetIsoDate(11)).getTime(),
      photoUrl: getProductImage('Britannia Good Day Butter 200g', 'Bakery'),
      notes: 'Unopened master cartons of 20 packs.',
      status: 'active',
      createdAt: offsetIsoDateTime(1, 16)
    },
    {
      id: 'off-4',
      sellerUid: 'shop-btm',
      sellerShopId: 'SSC-BLR-5540',
      sellerName: 'BTM Everyday Bazaar',
      sellerRating: 4.5,
      sellerRatingCount: 12,
      city: 'Bengaluru',
      cityNormalized: 'bengaluru',
      area: 'BTM 2nd Stage',
      lat: 12.9166,
      lng: 77.6101,
      productName: 'Surf Excel Matic Liquid 1L',
      barcode: '8901030865224',
      category: 'Home Care',
      quantity: 16,
      remainingQuantity: 16,
      mrp: 245,
      discountedPrice: 179,
      discountPercent: 27,
      expiryDate: offsetIsoDate(210),
      expiryTimestamp: new Date(offsetIsoDate(210)).getTime(),
      photoUrl: getProductImage('Surf Excel Matic Liquid 1L', 'Home Care'),
      notes: 'Clearance due to shelf reset.',
      status: 'active',
      createdAt: offsetIsoDateTime(2, 13)
    }
  ];

  const orders = [
    {
      id: 'ord-1001',
      offerId: 'off-2',
      productName: 'Aashirvaad Select Atta 5kg',
      category: 'Staples',
      quantity: 10,
      unitPrice: 222,
      totalAmount: 2220,
      buyerUid: DEMO_SHOP.uid,
      buyerShopName: DEMO_SHOP.shopName,
      sellerUid: 'shop-hsr',
      sellerShopName: 'HSR Value Grocers',
      status: 'confirmed',
      expiryDate: offsetIsoDate(42),
      createdAt: offsetIsoDateTime(0, 9),
      updatedAt: offsetIsoDateTime(0, 10),
      rating: null
    },
    {
      id: 'ord-1002',
      offerId: 'off-3',
      productName: 'Lay’s Classic Salted 90g',
      category: 'Snacks',
      quantity: 20,
      unitPrice: 24,
      totalAmount: 480,
      buyerUid: DEMO_SHOP.uid,
      buyerShopName: DEMO_SHOP.shopName,
      sellerUid: 'shop-jayanagar',
      sellerShopName: 'Jayanagar Kirana Hub',
      status: 'completed',
      expiryDate: offsetIsoDate(40),
      createdAt: offsetIsoDateTime(3, 14),
      updatedAt: offsetIsoDateTime(2, 18),
      rating: null
    },
    {
      id: 'ord-1003',
      offerId: 'off-local-9',
      productName: 'Maggi 2-Minute Noodles (Pack of 12)',
      category: 'Instant Food',
      quantity: 8,
      unitPrice: 132,
      totalAmount: 1056,
      buyerUid: 'shop-indiranagar',
      buyerShopName: 'Indiranagar Super Needs',
      sellerUid: DEMO_SHOP.uid,
      sellerShopName: DEMO_SHOP.shopName,
      status: 'placed',
      expiryDate: offsetIsoDate(180),
      createdAt: offsetIsoDateTime(0, 12),
      updatedAt: offsetIsoDateTime(0, 12),
      rating: null
    }
  ];

  const requirements = [
    { id: 'req-1', productName: 'Amul Taaza Toned Milk 1L', minQuantity: 20, maxUnitPrice: 60 },
    { id: 'req-2', productName: 'Aashirvaad Select Atta 5kg', minQuantity: 10, maxUnitPrice: 240 }
  ];

  const notifications = [
    {
      id: 'notif-1',
      title: 'AI Offer Match: 27% off Amul Milk',
      message: 'Indiranagar Super Needs (4.4 km away) listed 40 cartons matching your predicted stockout.',
      type: 'match',
      read: false,
      createdAt: offsetIsoDateTime(0, 9)
    },
    {
      id: 'notif-2',
      title: 'Critical Expiry Alert',
      message: 'Epigamia Greek Yogurt Strawberry 90g expired 2 days ago and is blocked from marketplace listing.',
      type: 'expiry',
      read: false,
      createdAt: offsetIsoDateTime(0, 8)
    },
    {
      id: 'notif-3',
      title: 'New Incoming B2B Order',
      message: 'Indiranagar Super Needs placed an order for 8 packs of Maggi Noodles.',
      type: 'order',
      read: true,
      createdAt: offsetIsoDateTime(0, 12)
    }
  ];

  return {
    shop: DEMO_SHOP,
    inventory,
    sales,
    expenses,
    marketplaceOffers,
    orders,
    requirements,
    notifications,
    expiryThresholds: { critical: 3, urgent: 7, upcoming: 15 }
  };
}
