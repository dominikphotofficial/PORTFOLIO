import { initializeApp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { getAuth, GoogleAuthProvider, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-storage.js";

export const AUTH_ROOT_DOMAIN = 'dominikphotofficial.lt';
export const ADMIN_PANEL_ORIGIN = 'https://dominikphotofficial.lt';

export const firebaseConfig = {
    projectId: "tfp-form",
    appId: "1:542082314917:web:34889b7aa21c7eaed0d34c",
    apiKey: "AIzaSyBxhDy4I4HZnqOAvwWE3JyjYsuy_Tg86xE",
    authDomain: AUTH_ROOT_DOMAIN,
    firestoreDatabaseId: "ai-studio-dpportfoliolt-0d398e5b-e665-43c2-8ab2-94507a3cbbce",
    storageBucket: "tfp-form.firebasestorage.app",
    messagingSenderId: "542082314917",
    oAuthClientId: "542082314917-9d8eo0mal6muoob48g1mi494ce4gcupp.apps.googleusercontent.com"
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
// Prisijungimas išlieka po perkrovimo ir uždarius skirtuką (IndexedDB/localStorage)
export const authPersistenceReady = setPersistence(auth, browserLocalPersistence).catch((e) => console.warn('Auth persistence:', e));
export const storage = getStorage(app);

// Google Auth (strictly profile/email scopes; authDomain = dominikphotofficial.lt)
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Dedicated Google Sheets & Drive Provider (Admin Panel only)
export const googleSheetsProvider = new GoogleAuthProvider();
export const WORKSPACE_SCOPES = [
    'https://www.googleapis.com/auth/drive',
    'https://www.googleapis.com/auth/drive.file',
    'https://www.googleapis.com/auth/drive.readonly',
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/spreadsheets.readonly'
];
WORKSPACE_SCOPES.forEach(scope => {
    googleSheetsProvider.addScope(scope);
});

export const AUTH_HANDLER_URL = `https://${AUTH_ROOT_DOMAIN}/__/auth/handler`;
export const AUTH_ACTION_URL = `https://${AUTH_ROOT_DOMAIN}/__/auth/action`;

if (typeof window !== 'undefined') {
    window.firebaseAuthInstance = auth;
    window.__FIREBASE_INITIALIZED_CONFIG__ = {
        projectId: firebaseConfig.projectId,
        authDomain: firebaseConfig.authDomain,
        oAuthClientId: firebaseConfig.oAuthClientId,
        authHandler: AUTH_HANDLER_URL,
        timestamp: new Date().toISOString()
    };
}

export function getAuthActionSettings(continuePath = '/admin/') {
    const isCustom = typeof window !== 'undefined' &&
        window.location.hostname &&
        window.location.hostname.includes(AUTH_ROOT_DOMAIN);
    const origin = isCustom
        ? ADMIN_PANEL_ORIGIN
        : (typeof window !== 'undefined' && window.location.origin ? window.location.origin : ADMIN_PANEL_ORIGIN);
    return {
        url: `${origin}${continuePath}`,
        handleCodeInApp: true
    };
}
