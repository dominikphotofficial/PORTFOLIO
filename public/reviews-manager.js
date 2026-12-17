// Reviews & Visibility Manager
// Bridges real-time Firestore with local JSON files & Server APIs for rock-solid reliability

import { db, auth } from '/firebase-config.js';
import { collection, onSnapshot, doc, updateDoc, deleteDoc, deleteField, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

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
    let receivedSnapshot = false;
    getReviewsVisibility().then(visible => {
        if (!receivedSnapshot) callback(visible);
    });

    try {
        return onSnapshot(doc(db, "settings", "reviews"), (docSnap) => {
            if (docSnap.exists()) {
                receivedSnapshot = true;
                const data = docSnap.data();
                callback(data.visible !== false);
            }
        }, (err) => {
            console.warn("Firestore visibility listener fallback:", err);
        });
    } catch (e) {
        console.warn("Firestore visibility subscribe error:", e);
    }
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

export async function createNewReview(reviewData) {
    const headers = await getAdminAuthHeaders();
    const docRef = doc(collection(db, "reviews"));
    let fileResult = null;
    try {
        const res = await fetch('/api/reviews', {
            method: 'POST',
            headers,
            body: JSON.stringify({ ...reviewData, id: docRef.id })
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
            ...reviewData,
            visible: reviewData.visible !== false,
            createdAt: serverTimestamp()
        });
        savedToDb = true;
    } catch (dbErr) {
        dbError = dbErr;
        console.error("Firestore review add failed:", dbErr);
    }

    if (dbError && !fileResult) {
        throw dbError;
    }

    return fileResult || (savedToDb ? { id: docRef.id, ...reviewData } : null);
}

export async function toggleReviewItem(id, nextVisible) {
    const headers = await getAdminAuthHeaders();
    let apiOk = false;
    try {
        const res = await fetch(`/api/reviews/${id}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({ visible: Boolean(nextVisible) })
        });
        if (res.ok) apiOk = true;
    } catch (e) {
        console.warn("API toggle error:", e);
    }

    let dbError = null;
    try {
        await updateDoc(doc(db, "reviews", id), { visible: Boolean(nextVisible), ...(nextVisible ? {token:deleteField(),orderId:deleteField()} : {}) });
    } catch (dbErr) {
        dbError = dbErr;
        console.error("Firestore toggle error:", dbErr);
    }

    if (dbError && !apiOk) {
        throw dbError;
    }
}

export async function deleteReviewItem(id) {
    const headers = await getAdminAuthHeaders();
    let apiOk = false;
    try {
        const res = await fetch(`/api/reviews/${id}`, { method: 'DELETE', headers });
        if (res.ok) apiOk = true;
    } catch (e) {
        console.warn("API delete error:", e);
    }

    let dbError = null;
    try {
        await deleteDoc(doc(db, "reviews", id));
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
    const response=await fetch('/api/reviews/'+encodeURIComponent(id),{method:'PATCH',headers,body:JSON.stringify({type})});
    if(!response.ok && response.status!==404)throw Error('Nepavyko išsaugoti tipo.');
    try {await updateDoc(doc(db,'reviews',id),{type});}
    catch(e){if(!response.ok || e.code!=='not-found')throw e;}
}
