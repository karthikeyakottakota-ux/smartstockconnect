import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  runTransaction
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebase/config.js';

export async function lookupEmailByLicence(licenceNumber) {
  if (!db) return null;
  const key = String(licenceNumber || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!key) return null;
  const snap = await getDoc(doc(db, 'licenceLookup', key));
  return snap.exists() ? snap.data().email : null;
}

export async function saveLicenceLookup(licenceNumber, uid, email) {
  if (!db) return;
  const key = String(licenceNumber || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!key) return;
  await setDoc(doc(db, 'licenceLookup', key), { uid, email, licenceNumber: key });
}

export async function loadShopCollections(shopUid, cityNormalized) {
  if (!db || !shopUid) return null;
  const [invSnap, salesSnap, expSnap, reqSnap, notifSnap, offSnap, buySnap, sellSnap] =
    await Promise.all([
      getDocs(collection(db, 'shops', shopUid, 'inventory')),
      getDocs(query(collection(db, 'shops', shopUid, 'sales'), orderBy('createdAt', 'desc'))),
      getDocs(collection(db, 'shops', shopUid, 'expenses')),
      getDocs(collection(db, 'shops', shopUid, 'requirements')),
      getDocs(collection(db, 'shops', shopUid, 'notifications')),
      getDocs(
        query(
          collection(db, 'marketplaceOffers'),
          where('cityNormalized', '==', cityNormalized),
          where('status', '==', 'active')
        )
      ),
      getDocs(query(collection(db, 'orders'), where('buyerUid', '==', shopUid))),
      getDocs(query(collection(db, 'orders'), where('sellerUid', '==', shopUid)))
    ]);

  const mapDocs = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const mergedOrders = new Map();
  for (const o of [...mapDocs(buySnap), ...mapDocs(sellSnap)]) {
    mergedOrders.set(o.id, o);
  }

  return {
    inventory: mapDocs(invSnap),
    sales: mapDocs(salesSnap),
    expenses: mapDocs(expSnap),
    requirements: mapDocs(reqSnap),
    notifications: mapDocs(notifSnap),
    marketplaceOffers: mapDocs(offSnap),
    orders: Array.from(mergedOrders.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )
  };
}

export async function uploadOfferPhoto(shopUid, dataUrlOrFile, fileName = `offer-${Date.now()}.jpg`) {
  if (!storage || !shopUid) return null;
  const path = `offers/${shopUid}/${fileName}`;
  const storageRef = ref(storage, path);
  if (typeof dataUrlOrFile === 'string' && dataUrlOrFile.startsWith('data:')) {
    const res = await fetch(dataUrlOrFile);
    const blob = await res.blob();
    await uploadBytes(storageRef, blob, { contentType: blob.type || 'image/jpeg' });
  } else {
    await uploadBytes(storageRef, dataUrlOrFile);
  }
  return await getDownloadURL(storageRef);
}

export async function createInventoryDoc(shopUid, item) {
  if (!db) return null;
  const refDoc = await addDoc(collection(db, 'shops', shopUid, 'inventory'), item);
  return refDoc.id;
}

export async function updateInventoryDoc(shopUid, id, patch) {
  if (!db) return;
  await updateDoc(doc(db, 'shops', shopUid, 'inventory', id), patch);
}

export async function deleteInventoryDoc(shopUid, id) {
  if (!db) return;
  await deleteDoc(doc(db, 'shops', shopUid, 'inventory', id));
}

export async function recordAtomicSaleDoc(shopUid, sale) {
  if (!db) return;
  await runTransaction(db, async (tx) => {
    for (const line of sale.items) {
      const invRef = doc(db, 'shops', shopUid, 'inventory', line.itemId);
      const snap = await tx.get(invRef);
      if (snap.exists()) {
        const nextQty = Math.max(0, (snap.data().quantity || 0) - line.quantity);
        tx.update(invRef, { quantity: nextQty, updatedAt: new Date().toISOString() });
      }
    }
    const saleRef = doc(collection(db, 'shops', shopUid, 'sales'));
    tx.set(saleRef, sale);
  });
}

export async function createOfferDoc(offer) {
  if (!db) return null;
  const docRef = await addDoc(collection(db, 'marketplaceOffers'), offer);
  return docRef.id;
}

export async function createOrderDoc(order) {
  if (!db) return null;
  const docRef = await addDoc(collection(db, 'orders'), order);
  return docRef.id;
}

export async function createRatingDoc(rating) {
  if (!db) return;
  await addDoc(collection(db, 'ratings'), rating);
}
