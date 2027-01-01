import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../firebase/config.js';
import { loadDemoState, saveDemoState, resetDemoState, makeId } from '../services/dataService.js';
import { generateShopId, daysUntil } from '../services/utils.js';
import {
  lookupEmailByLicence,
  saveLicenceLookup,
  loadShopCollections,
  createInventoryDoc,
  updateInventoryDoc,
  deleteInventoryDoc,
  recordAtomicSaleDoc,
  createOfferDoc,
  createOrderDoc,
  createRatingDoc,
  uploadOfferPhoto
} from '../services/firebaseOps.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [mode, setMode] = useState('demo'); // 'demo' | 'firebase'
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [authReady, setAuthReady] = useState(true);
  const [state, setState] = useState(() => loadDemoState());
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = 'info') => {
    const id = makeId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  // Persist demo state changes
  useEffect(() => {
    if (mode === 'demo') {
      saveDemoState(state);
    }
  }, [mode, state]);

  // Listen for Firebase auth state when configured
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return undefined;
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user && db) {
        try {
          const snap = await getDoc(doc(db, 'shops', user.uid));
          if (snap.exists()) {
            const shopProfile = snap.data();
            const remote = await loadShopCollections(
              user.uid,
              (shopProfile.cityNormalized || shopProfile.city || '').toLowerCase()
            );
            setState((prev) => ({
              ...prev,
              shop: shopProfile,
              ...(remote || {})
            }));
            setMode('firebase');
          }
        } catch {
          // Remain usable if Firestore rules aren't deployed yet.
        }
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const updateState = useCallback((updater) => {
    setState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      return next;
    });
  }, []);

  const addInventoryItem = useCallback(
    (item) => {
      const record = {
        ...item,
        id: makeId('inv'),
        quantity: Number(item.quantity) || 0,
        minThreshold: Number(item.minThreshold) || 10,
        costPrice: Number(item.costPrice) || 0,
        sellingPrice: Number(item.sellingPrice) || 0,
        updatedAt: new Date().toISOString()
      };
      updateState((prev) => ({
        ...prev,
        inventory: [record, ...prev.inventory]
      }));
      if (mode === 'firebase' && firebaseUser) {
        createInventoryDoc(firebaseUser.uid, record).catch(() => { });
      }
      addToast(`Added "${record.name}" to inventory.`, 'success');
      return record;
    },
    [mode, firebaseUser, updateState, addToast]
  );

  const updateInventoryItem = useCallback(
    (id, patch) => {
      updateState((prev) => ({
        ...prev,
        inventory: prev.inventory.map((i) =>
          i.id === id ? { ...i, ...patch, updatedAt: new Date().toISOString() } : i
        )
      }));
      if (mode === 'firebase' && firebaseUser) {
        updateInventoryDoc(firebaseUser.uid, id, { ...patch, updatedAt: new Date().toISOString() }).catch(() => { });
      }
      addToast('Inventory item updated.', 'success');
    },
    [mode, firebaseUser, updateState, addToast]
  );

  const deleteInventoryItem = useCallback(
    (id) => {
      updateState((prev) => ({
        ...prev,
        inventory: prev.inventory.filter((i) => i.id !== id)
      }));
      if (mode === 'firebase' && firebaseUser) {
        deleteInventoryDoc(firebaseUser.uid, id).catch(() => { });
      }
      addToast('Item removed from inventory.', 'info');
    },
    [mode, firebaseUser, updateState, addToast]
  );

  const recordSale = useCallback(
    (cartItems, paymentMethod = 'UPI') => {
      if (!cartItems.length) return null;
      const totalRevenue = cartItems.reduce((s, c) => s + c.quantity * c.unitPrice, 0);
      const totalCost = cartItems.reduce((s, c) => s + c.quantity * c.unitCost, 0);
      const sale = {
        id: makeId('sale'),
        items: cartItems,
        totalRevenue,
        totalCost,
        grossProfit: totalRevenue - totalCost,
        paymentMethod,
        createdAt: new Date().toISOString()
      };

      updateState((prev) => {
        const updatedInventory = prev.inventory.map((inv) => {
          const sold = cartItems.find((c) => c.itemId === inv.id);
          if (!sold) return inv;
          return {
            ...inv,
            quantity: Math.max(0, inv.quantity - sold.quantity),
            updatedAt: new Date().toISOString()
          };
        });
        return {
          ...prev,
          inventory: updatedInventory,
          sales: [sale, ...prev.sales]
        };
      });

      if (mode === 'firebase' && firebaseUser) {
        recordAtomicSaleDoc(firebaseUser.uid, sale).catch(() => { });
      }
      addToast(`Sale recorded (${paymentMethod}) — inventory atomically updated.`, 'success');
      return sale;
    },
    [mode, firebaseUser, updateState, addToast]
  );

  const addExpense = useCallback(
    (expense) => {
      const record = {
        id: makeId('exp'),
        title: expense.title,
        category: expense.category || 'Operations',
        amount: Number(expense.amount) || 0,
        date: expense.date || new Date().toISOString().slice(0, 10)
      };
      updateState((prev) => ({ ...prev, expenses: [record, ...prev.expenses] }));
      addToast(`Expense "${record.title}" logged.`, 'success');
    },
    [updateState, addToast]
  );

  const publishOffer = useCallback(
    (offerData) => {
      const expDays = daysUntil(offerData.expiryDate);
      if (expDays !== null && expDays <= 0) {
        addToast('Expired items cannot be listed on the marketplace.', 'danger');
        return { ok: false, error: 'Expired items are strictly blocked.' };
      }
      if (!offerData.photoUrl) {
        addToast('A product photograph is mandatory for marketplace offers.', 'danger');
        return { ok: false, error: 'Mandatory product photograph missing.' };
      }

      const mrp = Number(offerData.mrp) || 0;
      const discountedPrice = Number(offerData.discountedPrice) || 0;
      const discountPercent = mrp > 0 ? Math.round(((mrp - discountedPrice) / mrp) * 100) : 0;

      const offer = {
        id: makeId('off'),
        sellerUid: state.shop.uid,
        sellerShopId: state.shop.shopId,
        sellerName: state.shop.shopName,
        sellerRating: state.shop.avgRating || 4.8,
        sellerRatingCount: state.shop.ratingCount || 0,
        city: state.shop.city,
        cityNormalized: state.shop.city.toLowerCase(),
        area: state.shop.area || state.shop.city,
        lat: state.shop.lat,
        lng: state.shop.lng,
        productName: offerData.productName,
        barcode: offerData.barcode || '',
        category: offerData.category || 'General',
        quantity: Number(offerData.quantity) || 1,
        remainingQuantity: Number(offerData.quantity) || 1,
        mrp,
        discountedPrice,
        discountPercent,
        expiryDate: offerData.expiryDate,
        expiryTimestamp: new Date(offerData.expiryDate).getTime(),
        photoUrl: offerData.photoUrl,
        notes: offerData.notes || '',
        status: 'active',
        createdAt: new Date().toISOString()
      };

      updateState((prev) => ({
        ...prev,
        marketplaceOffers: [offer, ...prev.marketplaceOffers]
      }));
      if (mode === 'firebase' && firebaseUser) {
        (async () => {
          try {
            const uploadedUrl = await uploadOfferPhoto(firebaseUser.uid, offer.photoUrl);
            await createOfferDoc({ ...offer, photoUrl: uploadedUrl || offer.photoUrl });
          } catch {
            // Keep optimistic local preview if storage rules are pending.
          }
        })();
      }
      addToast(`Published "${offer.productName}" to ${state.shop.city} Marketplace.`, 'success');
      return { ok: true, offer };
    },
    [mode, firebaseUser, state.shop, updateState, addToast]
  );

  const placeOrder = useCallback(
    (offer, quantity) => {
      const qty = Math.min(Number(quantity) || 1, offer.remainingQuantity);
      if (qty <= 0) return;

      const order = {
        id: `ord-${Math.floor(1000 + Math.random() * 9000)}`,
        offerId: offer.id,
        productName: offer.productName,
        category: offer.category,
        quantity: qty,
        unitPrice: offer.discountedPrice,
        totalAmount: qty * offer.discountedPrice,
        buyerUid: state.shop.uid,
        buyerShopName: state.shop.shopName,
        sellerUid: offer.sellerUid,
        sellerShopName: offer.sellerName,
        status: 'placed',
        expiryDate: offer.expiryDate,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        rating: null
      };

      updateState((prev) => ({
        ...prev,
        orders: [order, ...prev.orders],
        marketplaceOffers: prev.marketplaceOffers.map((o) =>
          o.id === offer.id
            ? {
              ...o,
              remainingQuantity: Math.max(0, o.remainingQuantity - qty),
              status: o.remainingQuantity - qty <= 0 ? 'sold_out' : 'active'
            }
            : o
        ),
        notifications: [
          {
            id: makeId('notif'),
            title: `Order Placed: ${order.productName}`,
            message: `${qty} units ordered from ${offer.sellerName}. Waiting for seller confirmation.`,
            type: 'order',
            read: false,
            createdAt: new Date().toISOString()
          },
          ...prev.notifications
        ]
      }));

      if (mode === 'firebase' && firebaseUser) {
        createOrderDoc(order).catch(() => { });
      }
      addToast(`Order placed for ${qty} × ${offer.productName}.`, 'success');
    },
    [mode, firebaseUser, state.shop, updateState, addToast]
  );

  const advanceOrderStatus = useCallback(
    (orderId, nextStatus) => {
      updateState((prev) => {
        const order = prev.orders.find((o) => o.id === orderId);
        if (!order) return prev;

        let inventory = prev.inventory;
        // Atomic inventory sync when buyer confirms receipt / sync completes
        if (nextStatus === 'inventory_synced' || nextStatus === 'completed') {
          const alreadySynced = ['inventory_synced', 'completed', 'rated'].includes(order.status);
          if (!alreadySynced && order.buyerUid === prev.shop.uid) {
            const existing = inventory.find(
              (i) => i.name.toLowerCase() === order.productName.toLowerCase()
            );
            if (existing) {
              inventory = inventory.map((i) =>
                i.id === existing.id
                  ? { ...i, quantity: i.quantity + order.quantity, updatedAt: new Date().toISOString() }
                  : i
              );
            } else {
              inventory = [
                {
                  id: makeId('inv'),
                  barcode: '',
                  name: order.productName,
                  category: order.category || 'General',
                  quantity: order.quantity,
                  minThreshold: 10,
                  costPrice: order.unitPrice,
                  sellingPrice: Math.round(order.unitPrice * 1.2),
                  unit: 'unit',
                  expiryDate: order.expiryDate,
                  updatedAt: new Date().toISOString()
                },
                ...inventory
              ];
            }
          }
        }

        return {
          ...prev,
          inventory,
          orders: prev.orders.map((o) =>
            o.id === orderId ? { ...o, status: nextStatus, updatedAt: new Date().toISOString() } : o
          )
        };
      });

      addToast(`Order ${orderId.toUpperCase()} moved to "${nextStatus.replace(/_/g, ' ')}".`, 'success');
    },
    [updateState, addToast]
  );

  const rateOrder = useCallback(
    (orderId, stars, comment = '') => {
      updateState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId
            ? {
              ...o,
              status: 'rated',
              rating: { stars, comment, createdAt: new Date().toISOString() },
              updatedAt: new Date().toISOString()
            }
            : o
        )
      }));
      if (mode === 'firebase' && firebaseUser) {
        createRatingDoc({
          orderId,
          buyerUid: firebaseUser.uid,
          rating: stars,
          comment,
          createdAt: new Date().toISOString()
        }).catch(() => { });
      }
      addToast(`Submitted verified ${stars}-star seller rating.`, 'success');
    },
    [mode, firebaseUser, updateState, addToast]
  );

  const addRequirement = useCallback(
    (req) => {
      updateState((prev) => ({
        ...prev,
        requirements: [
          {
            id: makeId('req'),
            productName: req.productName,
            minQuantity: Number(req.minQuantity) || 10,
            maxUnitPrice: Number(req.maxUnitPrice) || 0
          },
          ...prev.requirements
        ]
      }));
      addToast(`Added "${req.productName}" to AI watchlist.`, 'success');
    },
    [updateState, addToast]
  );

  const removeRequirement = useCallback(
    (id) => {
      updateState((prev) => ({
        ...prev,
        requirements: prev.requirements.filter((r) => r.id !== id)
      }));
    },
    [updateState]
  );

  const markAllNotificationsRead = useCallback(() => {
    updateState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true }))
    }));
  }, [updateState]);

  const setExpiryThresholds = useCallback(
    (thresholds) => {
      updateState((prev) => ({ ...prev, expiryThresholds: thresholds }));
      addToast('Expiry alert thresholds updated.', 'success');
    },
    [updateState, addToast]
  );

  const resetDemo = useCallback(() => {
    const fresh = resetDemoState();
    setState(fresh);
    addToast('Demo workspace reset to initial sample data.', 'info');
  }, [addToast]);

  const loginWithFirebase = useCallback(
    async (identifier, password) => {
      if (!isFirebaseConfigured || !auth) {
        throw new Error('Firebase is not configured. Use Demonstration Mode instead.');
      }
      let email = String(identifier || '').trim();
      if (!email.includes('@')) {
        const resolved = await lookupEmailByLicence(email);
        if (!resolved) {
          throw new Error('No shop found for that licence number.');
        }
        email = resolved;
      }
      const cred = await signInWithEmailAndPassword(auth, email, password);
      setFirebaseUser(cred.user);
      setMode('firebase');
      addToast('Signed in with Firebase Auth.', 'success');
      return cred.user;
    },
    [addToast]
  );

  const registerWithFirebase = useCallback(
    async ({ email, password, shopName, ownerName, city, licenceNumber, phone }) => {
      if (!isFirebaseConfigured || !auth || !db) {
        throw new Error('Firebase is not configured. Use Demonstration Mode instead.');
      }
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      const profile = {
        uid: cred.user.uid,
        shopId: generateShopId(city),
        shopName,
        ownerName,
        email,
        city,
        cityNormalized: city.toLowerCase(),
        area: city,
        phone: phone || '',
        licenceNumber,
        verified: true,
        lat: 12.9716,
        lng: 77.5946,
        avgRating: 0,
        ratingCount: 0,
        ratingSum: 0,
        completedOrders: 0
      };
      await setDoc(doc(db, 'shops', cred.user.uid), profile);
      await saveLicenceLookup(licenceNumber, cred.user.uid, email).catch(() => { });
      setState((prev) => ({ ...prev, shop: profile }));
      setFirebaseUser(cred.user);
      setMode('firebase');
      addToast(`Registered ${shopName} (${profile.shopId}).`, 'success');
      return profile;
    },
    [addToast]
  );

  const enterDemoMode = useCallback(() => {
    setMode('demo');
    setState(loadDemoState());
    addToast('Running in Demonstration Mode.', 'info');
  }, [addToast]);

  const logout = useCallback(async () => {
    if (firebaseUser && auth) {
      try {
        await signOut(auth);
      } catch {
        // Ignore sign-out errors.
      }
    }
    setFirebaseUser(null);
    setMode('demo');
    addToast('Switched to Demonstration Mode.', 'info');
  }, [firebaseUser, addToast]);

  const value = {
    mode,
    firebaseUser,
    isFirebaseConfigured,
    authReady,
    shop: state.shop,
    inventory: state.inventory,
    sales: state.sales,
    expenses: state.expenses,
    marketplaceOffers: state.marketplaceOffers,
    orders: state.orders,
    requirements: state.requirements,
    notifications: state.notifications,
    expiryThresholds: state.expiryThresholds || { critical: 3, urgent: 7, upcoming: 15 },
    toasts,
    addToast,
    addInventoryItem,
    updateInventoryItem,
    deleteInventoryItem,
    recordSale,
    addExpense,
    publishOffer,
    placeOrder,
    advanceOrderStatus,
    rateOrder,
    addRequirement,
    removeRequirement,
    markAllNotificationsRead,
    setExpiryThresholds,
    resetDemo,
    loginWithFirebase,
    registerWithFirebase,
    enterDemoMode,
    logout
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useApp must be used inside AuthProvider');
  return ctx;
}
