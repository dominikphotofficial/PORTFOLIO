import express from 'express';
import path from 'path';
import fs from 'fs';
import https from 'https';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');

const app = express();
const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0';

const CANONICAL_HOST = 'dominikphotofficial.lt';
const CANONICAL_ORIGIN = `https://${CANONICAL_HOST}`;

function toCleanUrlPath(pathname) {
    let p = pathname || '/';
    if (/^\/lt(\/|$)/i.test(p)) {
        p = p.replace(/^\/lt(?=\/|$)/i, '') || '/';
    }
    if (/\/index\.html$/i.test(p)) {
        p = p.slice(0, -10) || '/';
    } else if (/\.html$/i.test(p)) {
        p = p.slice(0, -5) + '/';
    }
    return p.replace(/\/{2,}/g, '/');
}

// 🔒 Firebase Auth System Endpoints Proxy (/__/auth/* and /_/auth/*: /handler, /iframe, /action, etc.)
app.all(['/__/auth/*', '/_/auth/*'], (req, res) => {
    let targetPath = req.originalUrl;
    if (targetPath.startsWith('/_/auth/')) {
        targetPath = '/__' + targetPath.slice(2);
    }

    const hostHeader = (req.headers.host || '').split(':')[0].toLowerCase();
    const isCustomDomain = hostHeader.includes(CANONICAL_HOST);
    const forwardedHost = isCustomDomain ? CANONICAL_HOST : 'tfp-form.firebaseapp.com';

    const cleanHeaders = { ...req.headers };
    delete cleanHeaders.host;
    delete cleanHeaders['x-forwarded-host'];
    delete cleanHeaders['x-forwarded-server'];

    const options = {
        hostname: 'tfp-form.firebaseapp.com',
        port: 443,
        path: targetPath,
        method: req.method,
        headers: {
            ...cleanHeaders,
            host: 'tfp-form.firebaseapp.com',
            'x-forwarded-host': forwardedHost,
            'x-forwarded-proto': 'https'
        }
    };

    const proxyReq = https.request(options, (proxyRes) => {
        res.writeHead(proxyRes.statusCode, proxyRes.headers);
        proxyRes.pipe(res);
    });

    proxyReq.on('error', (err) => {
        console.error('Firebase Auth proxy error:', err);
        res.status(502).send('Firebase Auth proxy error');
    });

    if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
        req.pipe(proxyReq);
    } else {
        proxyReq.end();
    }
});

app.use(express.json({ limit: '20mb' }));

// Canonical domain (apex without www) & clean URL redirects
app.use((req, res, next) => {
    if (req.path.startsWith('/__/auth') || req.path.startsWith('/_/auth') || req.path.startsWith('/api')) {
        return next();
    }

    const host = (req.headers.host || '').split(':')[0].toLowerCase();
    const qIdx = req.originalUrl.indexOf('?');
    const querySuffix = qIdx !== -1 ? req.originalUrl.slice(qIdx) : '';

    if (host.includes(CANONICAL_HOST) && host !== CANONICAL_HOST) {
        const langSubMatch = host.match(/^(en|pl|ru|kr)\.dominikphotofficial\.lt$/);
        let cleanPath = toCleanUrlPath(req.path);
        if (langSubMatch && !/^\/(en|pl|ru|kr)(\/|$)/i.test(cleanPath)) {
            cleanPath = '/' + langSubMatch[1] + (cleanPath === '/' ? '/' : cleanPath);
        }
        return res.redirect(301, `${CANONICAL_ORIGIN}${cleanPath}${querySuffix}`);
    }

    // Ensure Lithuanian (default) stays at root without /lt/ prefix
    if (req.path === '/lt' || req.path === '/lt/' || req.path.startsWith('/lt/')) {
        const clean = toCleanUrlPath(req.path);
        return res.redirect(301, `${clean}${querySuffix}`);
    }

    // Redirect legacy .html routes cleanly to folder URLs without .html
    if (/\.html$/i.test(req.path)) {
        const clean = toCleanUrlPath(req.path);
        return res.redirect(301, `${clean}${querySuffix}`);
    }

    next();
});

const VISIBILITY_FILE = path.join(__dirname, 'reviews-visibility.json');
const REVIEWS_FILE = path.join(__dirname, 'reviews.json');

function readJsonFile(filePath, defaultValue) {
    try {
        if (!fs.existsSync(filePath)) {
            fs.writeFileSync(filePath, JSON.stringify(defaultValue, null, 2));
            return defaultValue;
        }
        const data = fs.readFileSync(filePath, 'utf-8');
        return JSON.parse(data);
    } catch (e) {
        console.error(`Error reading ${filePath}:`, e);
        return defaultValue;
    }
}

function writeJsonFile(filePath, data) {
    try {
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
        return true;
    } catch (e) {
        console.error(`Error writing ${filePath}:`, e);
        return false;
    }
}

// -----------------------------------------------------------------------------
// Reviews & Visibility APIs
// -----------------------------------------------------------------------------
app.get('/api/reviews-visibility', (req, res) => {
    const config = readJsonFile(VISIBILITY_FILE, { showReviews: true });
    res.json(config);
});

app.post('/api/reviews-visibility', async (req, res) => {
    if (!await hasReviewPermission(req, 'Atsiliepimai')) return res.status(403).json({ success: false, error: 'Forbidden' });
    const { showReviews } = req.body;
    const newConfig = {
        showReviews: typeof showReviews === 'boolean' ? showReviews : true,
        updatedAt: new Date().toISOString()
    };
    const success = writeJsonFile(VISIBILITY_FILE, newConfig);
    if (success) {
        res.json({ success: true, ...newConfig });
    } else {
        res.status(500).json({ success: false, error: 'Could not save visibility settings file' });
    }
});

app.get('/api/reviews', async (req, res) => {
    const reviews = readJsonFile(REVIEWS_FILE, []);
    const isAdmin = await hasReviewPermission(req, 'Atsiliepimai');
    res.json(isAdmin ? reviews : reviews.filter(review => review.visible === true).map(({ token, orderId, ...review }) => review));
});

const FIREBASE_CONFIG_FILE = path.join(__dirname, 'firebase-applet-config.json');
const firebaseAppletConfig = readJsonFile(FIREBASE_CONFIG_FILE, {});

async function verifyFirebaseIdToken(req) {
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match || !firebaseAppletConfig.apiKey) return null;
    try {
        const resp = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseAppletConfig.apiKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken: match[1].trim() })
        });
        if (!resp.ok) return null;
        const data = await resp.json();
        const user = data?.users?.[0];
        if (!user || !user.emailVerified) return null;
        return user;
    } catch {
        return null;
    }
}

async function hasReviewPermission(req, permission) {
    const user = await verifyFirebaseIdToken(req);
    if (!user) return false;
    const owners = ['dominikphotofficial.lt@gmail.com', 'dominik.suskevic@gmail.com', 'info@dominikphotofficial.lt'];
    if (owners.includes(String(user.email || '').toLowerCase())) return true;
    if (!user.localId || !firebaseAppletConfig.projectId || !firebaseAppletConfig.firestoreDatabaseId) return false;
    try {
        const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseAppletConfig.projectId)}/databases/${encodeURIComponent(firebaseAppletConfig.firestoreDatabaseId)}/documents/admin_team/${encodeURIComponent(user.localId)}`;
        const resp = await fetch(url, { headers: { Authorization: req.headers.authorization } });
        if (!resp.ok) return false;
        const fields = (await resp.json())?.fields || {};
        const permissions = fields.permissions?.arrayValue?.values || [];
        return fields.active?.booleanValue === true && permissions.some(value => value.stringValue === 'all' || value.stringValue === permission);
    } catch {
        return false;
    }
}

async function verifyRedeemedReviewToken(token, expectedReviewId) {
    if (!token || !/^[A-Za-z0-9_-]{8,128}$/.test(token)) return false;
    if (!firebaseAppletConfig.projectId || !firebaseAppletConfig.firestoreDatabaseId) return false;
    try {
        const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseAppletConfig.projectId)}/databases/${encodeURIComponent(firebaseAppletConfig.firestoreDatabaseId)}/documents/review_tokens/${encodeURIComponent(token)}`;
        const resp = await fetch(url);
        if (!resp.ok) return false;
        const docData = await resp.json();
        const fields = docData?.fields || {};
        const storedToken = fields.token?.stringValue || '';
        const storedReviewId = fields.reviewId?.stringValue || '';
        const isUsed = fields.used?.booleanValue === true;
        if (storedToken !== token || !isUsed) return false;
        if (!expectedReviewId || storedReviewId !== expectedReviewId) return false;
        return true;
    } catch {
        return false;
    }
}

function sanitizeReviewPhotos(input) {
    if (!Array.isArray(input)) return [];
    const clean = [];
    for (const item of input) {
        if (clean.length >= 4) break;
        const val = String(item || '').trim();
        if (!val || val.length > 1500) continue;
        try {
            const parsed = new URL(val);
            if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
                clean.push(parsed.href);
            }
        } catch {
            // Skip invalid URLs
        }
    }
    return clean;
}

function sanitizeClientTokenPhotos(input, token) {
    if (!Array.isArray(input) || !/^[a-zA-Z0-9_-]{8,128}$/.test(token)) return [];
    const prefixRe = new RegExp(`^https://firebasestorage\\.googleapis\\.com/v0/b/[^/]+/o/review_token_uploads%2F${token}%2F[^?]+\\?.*$`);
    const clean = [];
    for (const item of input) {
        if (clean.length >= 3) break;
        const val = String(item || '').trim();
        if (val.length > 20 && val.length <= 1500 && prefixRe.test(val)) {
            clean.push(val);
        }
    }
    return clean;
}

const VALID_SOCIAL_NETWORKS = new Set(['facebook', 'instagram', 'tiktok', 'other']);

app.post('/api/reviews', async (req, res) => {
    const body = req.body || {};
    const adminUser = await hasReviewPermission(req, 'Atsiliepimai');
    const token = String(body.token || '').trim();
    const reviewId = String(body.id || '').trim();

    let isTokenValid = false;
    if (!adminUser) {
        isTokenValid = await verifyRedeemedReviewToken(token, reviewId);
        if (!isTokenValid) {
            return res.status(403).json({
                success: false,
                error: 'Atsiliepimus gali pateikti tik klientai su galiojančiu asmeniniu kvietimu.'
            });
        }
    }

    const reviews = readJsonFile(REVIEWS_FILE, []);
    if (!adminUser && reviews.some(r => (token && r.token === token) || (reviewId && r.id === reviewId))) {
        return res.status(409).json({
            success: false,
            error: 'Atsiliepimas pagal šį kvietimą jau pateiktas.'
        });
    }

    const cleanSocial = VALID_SOCIAL_NETWORKS.has(body.socialNetwork) ? body.socialNetwork : 'other';
    const clientPhotos = (!adminUser && body.photoConsent === true) ? sanitizeClientTokenPhotos(body.photos, token) : [];
    const finalPhotos = adminUser ? sanitizeReviewPhotos(body.photos) : clientPhotos;

    const newReview = {
        id: reviewId || ('rev_' + Date.now()),
        clientName: String(body.clientName || 'Klientas').trim().slice(0, 100),
        type: body.type === 'tfp' ? 'tfp' : 'service',
        sessionTag: String(body.sessionTag || '').trim().slice(0, 150),
        location: String(body.location || '').trim().slice(0, 150),
        socialNetwork: cleanSocial,
        rating: Math.max(1, Math.min(5, Number(body.rating) || 5)),
        reviewLink: String(body.reviewLink || '').trim().slice(0, 500),
        comment: String(body.comment || '').trim().slice(0, 2000),
        status: adminUser ? (body.status || 'published') : 'pending',
        visible: adminUser ? (body.visible !== false) : false,
        featured: adminUser ? Boolean(body.featured) : false,
        photos: finalPhotos,
        photoConsent: finalPhotos.length > 0 ? Boolean(body.photoConsent) : false,
        token: token || '',
        createdAt: new Date().toISOString()
    };
    reviews.unshift(newReview);
    if (!writeJsonFile(REVIEWS_FILE, reviews)) return res.status(500).json({ success: false, error: 'Could not save review' });
    res.json({ success: true, review: newReview });
});

app.patch('/api/reviews/:id', async (req, res) => {
    if (!await hasReviewPermission(req, 'Atsiliepimai')) return res.status(403).json({ success: false, error: 'Forbidden' });
    const reviews = readJsonFile(REVIEWS_FILE, []);
    const { id } = req.params;
    const index = reviews.findIndex(r => r.id === id);
    if (index !== -1) {
        if (['service','tfp'].includes(req.body.type)) reviews[index].type = req.body.type;
        if (typeof req.body.visible === 'boolean') {
            reviews[index].visible = req.body.visible;
            if (req.body.visible) {
                reviews[index].status = 'published';
            }
        }
        if (typeof req.body.featured === 'boolean') {
            reviews[index].featured = req.body.featured;
        }
        if (typeof req.body.featuredOrder === 'number' && Number.isFinite(req.body.featuredOrder)) {
            reviews[index].featuredOrder = Math.max(0, Math.min(1000, Math.floor(req.body.featuredOrder)));
        }
        if (Array.isArray(req.body.photos)) {
            reviews[index].photos = sanitizeReviewPhotos(req.body.photos);
        }
        reviews[index].updatedAt = new Date().toISOString();
        if (!writeJsonFile(REVIEWS_FILE, reviews)) return res.status(500).json({ success: false, error: 'Could not save review' });
        res.json({ success: true, review: reviews[index] });
    } else {
        res.status(404).json({ success: false, error: 'Review not found' });
    }
});

app.delete('/api/reviews/:id', async (req, res) => {
    if (!await hasReviewPermission(req, 'Trinimas')) return res.status(403).json({ success: false, error: 'Forbidden' });
    let reviews = readJsonFile(REVIEWS_FILE, []);
    const { id } = req.params;
    reviews = reviews.filter(r => r.id !== id);
    if (!writeJsonFile(REVIEWS_FILE, reviews)) return res.status(500).json({ success: false, error: 'Could not delete review' });
    res.json({ success: true });
});

// API 404 handler
app.use('/api', (req, res) => {
    res.status(404).json({ success: false, error: `API maršrutas nerastas: ${req.method} ${req.originalUrl}` });
});

// Clean legacy shorthand redirects (localized & root)
app.get(['/:lang(en|pl|ru|kr)/service', '/:lang(en|pl|ru|kr)/services'], (req, res, next) => {
    if (req.path === `/${req.params.lang}/service`) return res.redirect(301, `/${req.params.lang}/services/`);
    next();
});
app.get(['/:lang(en|pl|ru|kr)/tfp', '/:lang(en|pl|ru|kr)/tfp.booking'], (req, res) => {
    res.redirect(301, `/${req.params.lang}/tfp-booking/`);
});
app.get(['/:lang(en|pl|ru|kr)/albums', '/:lang(en|pl|ru|kr)/albums/', '/:lang(en|pl|ru|kr)/album', '/:lang(en|pl|ru|kr)/album/'], (req, res) => {
    res.redirect(302, `/${req.params.lang}/#work-showcase`);
});
app.get(['/:lang(en|pl|ru|kr)/albums/frozen-time', '/:lang(en|pl|ru|kr)/album/frozen-time'], (req, res) => {
    res.redirect(301, `/${req.params.lang}/frozen-time/`);
});
app.get('/:lang(en|pl|ru|kr)/album/:slug', (req, res) => {
    const slug = String(req.params.slug || '').replace(/\.html$/i, '');
    res.redirect(301, `/${req.params.lang}/albums/${encodeURIComponent(slug)}/`);
});

app.get('/service', (req, res) => res.redirect(301, '/services/'));
app.get(['/tfp', '/tfp.booking'], (req, res) => res.redirect(301, '/tfp-booking/'));
app.get(['/albums', '/albums/', '/album', '/album/'], (req, res) => res.redirect(302, '/#work-showcase'));
app.get(['/albums/frozen-time', '/album/frozen-time'], (req, res) => res.redirect(301, '/frozen-time/'));
app.get('/album/:slug', (req, res) => {
    const slug = String(req.params.slug || '').replace(/\.html$/i, '');
    res.redirect(301, `/albums/${encodeURIComponent(slug)}/`);
});

// Block private files & internal AI Studio attachments
app.get(['/reviews.json', '/reviews-visibility.json', '/assets/aistudio/*'], (req, res) => res.sendStatus(404));

function sendLocalized404(req, res) {
    const langMatch = (req.path || '').match(/^\/(en|pl|ru|kr)(?:\/|$)/i);
    const localizedFile = langMatch
        ? path.join(PUBLIC_DIR, langMatch[1].toLowerCase(), '404', 'index.html')
        : path.join(PUBLIC_DIR, '404', 'index.html');
    if (fs.existsSync(localizedFile)) {
        return res.status(404).sendFile(localizedFile);
    }
    return res.status(404).send('Puslapis nerastas (404)');
}

// Dynamic client/model form link route: /form/:token
app.get(['/form', '/form/', '/form/:token'], (req, res) => {
    const token = req.params.token;
    if (token && !/^[a-zA-Z0-9_-]{8,128}$/.test(token)) {
        return sendLocalized404(req, res);
    }
    const formFile = path.join(PUBLIC_DIR, 'form', 'index.html');
    if (fs.existsSync(formFile)) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.setHeader('Cache-Control', 'no-store');
        return res.status(200).sendFile(formFile);
    }
    return sendLocalized404(req, res);
});

// Send noindex HTTP header on private/utility routes
app.use((req, res, next) => {
    if (
        /^\/(?:admin|client-gallery|form)(?:\/|$)/i.test(req.path) ||
        /^\/(?:(?:en|pl|ru|kr)\/)?review(?:\/|$)/i.test(req.path)
    ) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    next();
});

// Allowlist public routes & static files inside ./public
app.use((req, res, next) => {
    let asset;
    try { asset = decodeURIComponent(req.path); } catch { return res.sendStatus(400); }
    if (asset.startsWith('/assets/aistudio')) return res.sendStatus(404);
    if (
        asset === '/' ||
        /^\/assets\/[a-z0-9-]+\.(?:jpg|jpeg|png|webp)$/i.test(asset) ||
        /^\/[a-z0-9-]+\/?$/i.test(asset) ||
        /^\/form\/[a-z0-9_-]{8,128}\/?$/i.test(asset) ||
        /^\/albums\/[a-z0-9-]+\/?$/i.test(asset) ||
        /^\/(?:en|pl|ru|kr)\/?$/i.test(asset) ||
        /^\/(?:en|pl|ru|kr)\/[a-z0-9-]+\/?$/i.test(asset) ||
        /^\/(?:en|pl|ru|kr)\/albums\/[a-z0-9-]+\/?$/i.test(asset) ||
        asset === '/firebase-applet-config.json' ||
        asset === '/site.webmanifest' ||
        /^\/(?:[a-z0-9-]+\.(?:css|js)|portfolio-fields\.json|robots\.txt|sitemap\.xml|CNAME)$/.test(asset)
    ) {
        return next();
    }
    return sendLocalized404(req, res);
});

app.use(express.static(PUBLIC_DIR, {
    redirect: true,
    index: 'index.html'
}));

// Global API error handler
app.use((err, req, res, next) => {
    console.error('Express global error:', err);
    if (req.originalUrl && req.originalUrl.startsWith('/api')) {
        return res.status(500).json({ success: false, error: err.message || 'Serverio klaida' });
    }
    next(err);
});

// 404 fallback
app.use((req, res) => {
    return sendLocalized404(req, res);
});

app.listen(PORT, HOST, () => {
    console.log(`Server running at http://${HOST}:${PORT}/`);
});
