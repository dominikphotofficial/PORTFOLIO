// Reviews & Visibility Manager
// Bridges real-time Firestore with local JSON files & Server APIs for rock-solid reliability

import { db, auth, storage } from '/firebase-config.js';
import { collection, onSnapshot, doc, getDoc, updateDoc, deleteDoc, deleteField, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { ref, uploadBytes, getDownloadURL, deleteObject } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-storage.js";

const ALLOWED_PHOTO_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif', 'image/bmp', 'image/tiff', 'image/avif']);
const MAX_REVIEW_PHOTOS = 4;
const DEFAULT_TARGET_MAX_MB = 1.5;
const STORAGE_SAFETY_MAX_BYTES = 29.5 * 1024 * 1024;

export async function getReviewPhotoTargetMB() {
    try {
        const snap = await getDoc(doc(db, 'settings', 'reviews'));
        const configured = Number(snap.exists() ? snap.data()?.maxReviewPhotoMB : NaN);
        if (Number.isFinite(configured) && configured >= 0.3 && configured <= 10) {
            return Math.round(configured * 10) / 10;
        }
    } catch {}
    return DEFAULT_TARGET_MAX_MB;
}

export function sanitizeReviewPhotosList(input) {
    if (!Array.isArray(input)) return [];
    const clean = [];
    for (const item of input) {
        if (clean.length >= MAX_REVIEW_PHOTOS) break;
        const val = String(item || '').trim();
        if (!val || val.length > 1500) continue;
        try {
            const url = new URL(val);
            if (url.protocol === 'https:' || url.protocol === 'http:') {
                clean.push(url.href);
            }
        } catch {
            // Skip invalid URLs
        }
    }
    return clean;
}

export function allocateReviewId() {
    return doc(collection(db, "reviews")).id;
}

async function decodeImageForAdmin(file) {
    if (typeof createImageBitmap === 'function') {
        try {
            const bmp = await createImageBitmap(file);
            return { source: bmp, width: bmp.width, height: bmp.height, cleanup: () => bmp.close?.() };
        } catch {}
    }
    const url = URL.createObjectURL(file);
    try {
        const img = await new Promise((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = reject;
            el.src = url;
        });
        return { source: img, width: img.naturalWidth || img.width, height: img.naturalHeight || img.height, cleanup: () => URL.revokeObjectURL(url) };
    } catch (err) {
        URL.revokeObjectURL(url);
        throw err;
    }
}

async function compressImageForReview(file, targetMB = DEFAULT_TARGET_MAX_MB) {
    const safeTargetBytes = Math.max(0.3, Math.min(10, Number(targetMB) || DEFAULT_TARGET_MAX_MB)) * 1024 * 1024;
    const rawExt = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    if (file.type === 'image/gif' && file.size <= safeTargetBytes) {
        return { blob: file, ext: 'gif', contentType: 'image/gif' };
    }

    let decoded = null;
    try {
        decoded = await decodeImageForAdmin(file);
    } catch {
        const fallbackType = ALLOWED_PHOTO_TYPES.has(file.type) ? file.type : (rawExt === 'heic' ? 'image/heic' : rawExt === 'heif' ? 'image/heif' : 'image/jpeg');
        return { blob: file, ext: rawExt, contentType: fallbackType };
    }

    try {
        const passes = [
            { maxDim: 2200, quality: 0.88 },
            { maxDim: 1800, quality: 0.82 },
            { maxDim: 1440, quality: 0.76 },
            { maxDim: 1200, quality: 0.70 },
            { maxDim: 960, quality: 0.62 }
        ];
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        let best = null;

        for (const pass of passes) {
            const scale = Math.min(1, pass.maxDim / Math.max(decoded.width, decoded.height));
            canvas.width = Math.max(1, Math.round(decoded.width * scale));
            canvas.height = Math.max(1, Math.round(decoded.height * scale));
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(decoded.source, 0, 0, canvas.width, canvas.height);

            let blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', pass.quality));
            let ext = 'webp';
            let contentType = 'image/webp';
            if (!blob || blob.size === 0 || blob.type !== 'image/webp') {
                blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', pass.quality));
                ext = 'jpg';
                contentType = 'image/jpeg';
            }
            if (blob && blob.size > 0 && (!best || blob.size < best.blob.size)) {
                best = { blob, ext, contentType };
            }
            if (blob && blob.size > 0 && blob.size <= safeTargetBytes) {
                return { blob, ext, contentType };
            }
        }
        if (best) return best;
    } finally {
        decoded?.cleanup?.();
    }

    return { blob: file, ext: rawExt, contentType: ALLOWED_PHOTO_TYPES.has(file.type) ? file.type : 'image/jpeg' };
}

export async function uploadReviewPhotos(reviewId, files, onProgress) {
    await requireAdminAuth();
    const cleanId = String(reviewId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!cleanId) throw new Error('Netinkamas atsiliepimo ID.');
    const list = Array.from(files || []).slice(0, MAX_REVIEW_PHOTOS);
    if (!list.length) return [];

    for (const f of list) {
        const isImg = (f.type && f.type.startsWith('image/')) || ALLOWED_PHOTO_TYPES.has(f.type) || /\.(jpe?g|png|webp|gif|heic|heif|bmp|tiff?|avif)$/i.test(f.name || '');
        if (!isImg || !f.size) {
            throw new Error(`Failas „${f.name}“ nėra palaikoma nuotrauka.`);
        }
    }

    const targetMB = await getReviewPhotoTargetMB();
    const urls = [];
    const uploadedRefs = [];
    try {
        for (let i = 0; i < list.length; i++) {
            const file = list[i];
            if (typeof onProgress === 'function') onProgress(i + 1, list.length);
            const prepared = await compressImageForReview(file, targetMB);
            if (prepared.blob.size >= STORAGE_SAFETY_MAX_BYTES) {
                throw new Error(`Failas „${file.name}“ per didelis po optimizavimo. Konvertuokite į JPG arba PNG.`);
            }
            const fileName = `${Date.now()}_${i}_${crypto.randomUUID().slice(0, 8)}.${prepared.ext}`;
            const storageRef = ref(storage, `review_photos/${cleanId}/${fileName}`);
            await uploadBytes(storageRef, prepared.blob, { contentType: prepared.contentType });
            uploadedRefs.push(storageRef);
            urls.push(await getDownloadURL(storageRef));
        }
        return urls;
    } catch (err) {
        await Promise.allSettled(uploadedRefs.map(r => deleteObject(r)));
        if (err && (err.code === 'storage/unauthorized' || err.code === 'storage/permission-denied')) {
            throw new Error('Firebase Storage neleido įkelti nuotraukos. Įsitikinkite, kad įdiegtos atnaujintos storage.rules taisyklės (/review_photos/{reviewId}/{fileName}).');
        }
        throw err;
    }
}

export async function deleteReviewPhotoFromStorage(photoUrl) {
    try {
        if (typeof photoUrl !== 'string' || (!photoUrl.includes('review_photos') && !photoUrl.includes('review_token_uploads'))) return;
        const storageRef = ref(storage, photoUrl);
        await deleteObject(storageRef);
    } catch (err) {
        console.warn('Could not delete old review photo from storage:', err);
    }
}

async function requireAdminAuth() {
    const user = auth?.currentUser;
    if (!user || user.isAnonymous) {
        throw new Error('Reikalinga administratoriaus autorizacija.');
    }
    return user;
}

async function getAdminAuthHeaders() {
    const user = await requireAdminAuth();
    const idToken = await user.getIdToken();
    return {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${idToken}`
    };
}

// 1. Visibility (Rodymui / Nerodymui)
export async function getReviewsVisibility() {
    try {
        const res = await fetch('/api/reviews-visibility');
        if (res.ok) {
            const data = await res.json();
            return data.showReviews !== false;
        }
    } catch (e) {
        console.warn("Could not fetch /api/reviews-visibility:", e);
    }
    return true;
}

export async function setReviewsVisibility(showReviews) {
    const headers = await getAdminAuthHeaders();
    let savedToFile = false;
    try {
        const res = await fetch('/api/reviews-visibility', {
            method: 'POST',
            headers,
            body: JSON.stringify({ showReviews: Boolean(showReviews) })
        });
        if (res.ok) savedToFile = true;
    } catch (e) {
        console.warn("Error saving to /api/reviews-visibility:", e);
    }

    let dbError = null;
    try {
        await setDoc(doc(db, "settings", "reviews"), {
            visible: Boolean(showReviews),
            updatedAt: serverTimestamp()
        }, { merge: true });
    } catch (dbErr) {
        dbError = dbErr;
        console.error("Firestore settings update failed:", dbErr);
    }

    if (dbError && !savedToFile) {
        throw dbError;
    }

    return savedToFile || !dbError;
}

export function subscribeReviewsVisibility(callback, type) {
    if(type){
        let revision=0;
        return onSnapshot(doc(db,'settings','reviews'),async snap=>{
            const current=++revision;
            if(!snap.exists()){
                const visible=!snap.metadata.fromCache && await getReviewsVisibility();
                if(current===revision)callback(visible);
                return;
            }
            const data=snap.data();
            callback(data.visible!==false && data[type+'Visible']!==false);
        },()=>{revision++;callback(false);});
    }
    // The callback also receives per-type flags, so mixed lists can hide only one category.
    // Nothing is reported before the setting is known: hidden reviews must not flash on load.
    const allTypes = { service: true, tfp: true };
    const useFallback = () => getReviewsVisibility().then(visible => callback(visible, allTypes));
    return onSnapshot(doc(db, "settings", "reviews"), (docSnap) => {
        if (!docSnap.exists()) {
            useFallback();
            return;
        }
        const data = docSnap.data();
        callback(data.visible !== false, {
            service: data.serviceVisible !== false,
            tfp: data.tfpVisible !== false
        });
    }, (err) => {
        console.warn("Firestore visibility listener fallback:", err);
        useFallback();
    });
}

// 2. Reviews Data
export async function fetchReviewsList(includePrivate = false) {
    try {
        const headers = includePrivate ? await getAdminAuthHeaders() : {};
        const res = await fetch('/api/reviews', { headers });
        if (res.ok) {
            return await res.json();
        }
    } catch (e) {
        console.warn("Error fetching /api/reviews:", e);
    }
    return [];
}

export async function createNewReview(reviewData, explicitId) {
    const headers = await getAdminAuthHeaders();
    const docRef = explicitId ? doc(db, "reviews", explicitId) : doc(collection(db, "reviews"));
    const cleanPhotos = sanitizeReviewPhotosList(reviewData.photos);
    const payload = {
        ...reviewData,
        visible: reviewData.visible !== false,
        featured: Boolean(reviewData.featured),
        status: reviewData.visible !== false ? 'published' : 'hidden',
        publicationStatus: reviewData.visible !== false ? 'published' : 'unpublished',
        photos: cleanPhotos
    };
    let fileResult = null;
    try {
        const res = await fetch('/api/reviews', {
            method: 'POST',
            headers,
            body: JSON.stringify({ ...payload, id: docRef.id })
        });
        if (res.ok) {
            const data = await res.json();
            fileResult = data.review;
        }
    } catch (e) {
        console.warn("Error saving review to server API:", e);
    }

    let dbError = null;
    let savedToDb = false;
    try {
        await setDoc(docRef, {
            ...payload,
            ...(payload.visible ? { approvedAt: serverTimestamp() } : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        });
        savedToDb = true;
    } catch (dbErr) {
        dbError = dbErr;
        console.error("Firestore review add failed:", dbErr);
    }

    if (dbError && !fileResult) {
        throw dbError;
    }

    return fileResult || (savedToDb ? { id: docRef.id, ...payload } : null);
}

// verificationStatus is passed when a rejected review is published again and its verification has to be restored.
export async function toggleReviewItem(id, nextVisible, verificationStatus = '') {
    const headers = await getAdminAuthHeaders();
    let apiOk = false;
    const nextStatus = nextVisible ? 'published' : 'hidden';
    const nextPub = nextVisible ? 'published' : 'unpublished';
    try {
        const res = await fetch(`/api/reviews/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({ visible: Boolean(nextVisible), status: nextStatus, publicationStatus: nextPub, ...(verificationStatus ? { verificationStatus } : {}) })
        });
        if (res.ok) apiOk = true;
    } catch (e) {
        console.warn("API toggle error:", e);
    }

    let dbError = null;
    try {
        await updateDoc(doc(db, "reviews", id), {
            visible: Boolean(nextVisible),
            status: nextStatus,
            publicationStatus: nextPub,
            updatedAt: serverTimestamp(),
            ...(verificationStatus ? { verificationStatus } : {}),
            ...(nextVisible ? { approvedAt: serverTimestamp(), token: deleteField(), orderId: deleteField() } : {})
        });
    } catch (dbErr) {
        dbError = dbErr;
        console.error("Firestore toggle error:", dbErr);
    }

    if (dbError && !apiOk) {
        throw dbError;
    }
}

export async function updateReviewModeration(id, updates = {}) {
    const headers = await getAdminAuthHeaders();
    const apiBody = {};
    const dbBody = { updatedAt: serverTimestamp() };

    if (typeof updates.visible === 'boolean') {
        apiBody.visible = updates.visible;
        dbBody.visible = updates.visible;
        if (updates.visible) {
            dbBody.approvedAt = serverTimestamp();
            dbBody.token = deleteField();
            dbBody.orderId = deleteField();
        }
    }
    if (updates.status) {
        apiBody.status = updates.status;
        dbBody.status = updates.status;
    }
    if (updates.publicationStatus) {
        apiBody.publicationStatus = updates.publicationStatus;
        dbBody.publicationStatus = updates.publicationStatus;
    }
    if (updates.verificationStatus) {
        apiBody.verificationStatus = updates.verificationStatus;
        dbBody.verificationStatus = updates.verificationStatus;
    }
    if (updates.verificationMethod) {
        apiBody.verificationMethod = updates.verificationMethod;
        dbBody.verificationMethod = updates.verificationMethod;
    }

    let apiOk = false;
    try {
        const res = await fetch(`/api/reviews/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify(apiBody)
        });
        if (res.ok) apiOk = true;
    } catch (e) {
        console.warn("API moderation update error:", e);
    }

    let dbError = null;
    try {
        await updateDoc(doc(db, "reviews", id), dbBody);
    } catch (dbErr) {
        dbError = dbErr;
        console.error("Firestore moderation update error:", dbErr);
    }

    if (dbError && !apiOk) {
        throw dbError;
    }
}

export async function toggleReviewFeatured(id, nextFeatured) {
    const headers = await getAdminAuthHeaders();
    let apiOk = false;
    try {
        const res = await fetch(`/api/reviews/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({ featured: Boolean(nextFeatured) })
        });
        if (res.ok) apiOk = true;
    } catch (e) {
        console.warn("API featured toggle error:", e);
    }

    let dbError = null;
    try {
        await updateDoc(doc(db, "reviews", id), {
            featured: Boolean(nextFeatured),
            updatedAt: serverTimestamp()
        });
    } catch (dbErr) {
        dbError = dbErr;
        console.error("Firestore featured toggle error:", dbErr);
    }

    if (dbError && !apiOk) {
        throw dbError;
    }
}

export async function updateReviewPhotos(id, photos) {
    const cleanPhotos = sanitizeReviewPhotosList(photos);
    const headers = await getAdminAuthHeaders();
    let apiOk = false;
    try {
        const res = await fetch(`/api/reviews/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({ photos: cleanPhotos })
        });
        if (res.ok) apiOk = true;
    } catch (e) {
        console.warn("API photos update error:", e);
    }

    let dbError = null;
    try {
        await updateDoc(doc(db, "reviews", id), {
            photos: cleanPhotos,
            updatedAt: serverTimestamp()
        });
    } catch (dbErr) {
        dbError = dbErr;
        console.error("Firestore photos update error:", dbErr);
    }

    if (dbError && !apiOk) {
        throw dbError;
    }
    return cleanPhotos;
}

export async function deleteReviewItem(id) {
    const headers = await getAdminAuthHeaders();
    let apiOk = false;
    try {
        const res = await fetch(`/api/reviews/${encodeURIComponent(id)}`, { method: 'DELETE', headers });
        if (res.ok) apiOk = true;
    } catch (e) {
        console.warn("API delete error:", e);
    }

    let dbError = null;
    try {
        await deleteDoc(doc(db, "reviews", id));
        // Clean up linked private verification record if it exists
        try { await deleteDoc(doc(db, "review_verifications", id)); } catch {}
    } catch (dbErr) {
        dbError = dbErr;
        console.error("Firestore delete error:", dbErr);
    }

    if (dbError && !apiOk) {
        throw dbError;
    }
}

export async function setReviewType(id,type) {
    if (!['tfp','service'].includes(type)) throw Error('Neteisingas tipas.');
    const headers=await getAdminAuthHeaders();
    let apiOk = false;
    try {
        const response = await fetch('/api/reviews/' + encodeURIComponent(id), { method: 'PATCH', headers, body: JSON.stringify({ type }) });
        apiOk = response.ok;
    } catch (e) {
        console.warn('API type update error:', e);
    }
    try {
        await updateDoc(doc(db, 'reviews', id), { type, updatedAt: serverTimestamp() });
    } catch (e) {
        if (!apiOk || e.code !== 'not-found') throw e;
    }
}

