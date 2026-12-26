// Dedicated Verified Client Reviews page controller (LT & EN)
// Minimal editorial design (#ffffff / #113939), strict PII separation, zero fabricated reviews.

import { db } from '/firebase-config.js';
import {
    collection,
    query,
    where,
    limit,
    onSnapshot,
    doc,
    getDoc,
    writeBatch,
    serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';
import { subscribeReviewsVisibility } from '/reviews-manager.js';
import { escapeReviewText, safeReviewLink } from '/review-render-utils.js';
import {
    isReviewTokenExpired,
    getExpiredBannerHtml,
    applyReviewTokenExtras,
    getClientReviewExtrasState,
    uploadClientReviewPhotos,
    commitInvitedReview,
    resetClientReviewPhotos,
    normalizeReviewSocialUrl
} from '/review-token-extras.js?v=20261222b';

const PAGE_SIZE = 9;
const COOLDOWN_MS = 60 * 1000;
const COOLDOWN_KEY = 'dp_last_review_submit_at';

const COPY = {
    lt: {
        intl: 'lt-LT',
        verifiedBadge: 'Patvirtintas klientas',
        serviceLabel: 'Mokama paslauga',
        tfpLabel: 'TFP projektas',
        starsAria: (n) => `${n} iš 5 žvaigždučių`,
        starOptionAria: (n) => `Įvertinti ${n} iš 5`,
        reviewsCount: (n) => {
            if (n === 1) return '1 paskelbtas atsiliepimas';
            const mod10 = n % 10;
            const mod100 = n % 100;
            if (mod10 >= 2 && mod10 <= 9 && (mod100 < 10 || mod100 >= 20)) return `${n} paskelbti atsiliepimai`;
            return `${n} paskelbtų atsiliepimų`;
        },
        noRatingYet: '—',
        emptyFiltered: 'Pagal pasirinktą filtrą atsiliepimų dar nėra.',
        emptyAll: 'Šiuo metu paskelbtų atsiliepimų dar nėra. Būkite pirmieji, pasidaliję savo patirtimi po fotosesijos.',
        loadMore: (rem) => `Rodyti daugiau (${rem})`,
        photoAlt: (name, i) => `${name} fotosesijos nuotrauka ${i}`,
        openPhoto: 'Atidaryti nuotrauką',
        profileLabel: { facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', other: 'Profilis' },
        submitting: 'Siunčiama...',
        submitDefault: 'Pateikti atsiliepimą',
        submitTokenBtn: 'Pateikti patvirtintą atsiliepimą',
        tokenValidBanner: (name) => `Asmeninis kvietimas patvirtintas (${name}). Jūsų atsiliepimas gaus žymę „Patvirtintas klientas“ po peržiūros.`,
        tokenUsedBanner: 'Ši atsiliepimo nuoroda jau panaudota. Jei reikia pagalbos, susisiekite.',
        tokenNotFoundBanner: 'Kvietimo nuoroda nerasta. Galite pateikti įprastą atsiliepimą žemiau esančioje formoje.',
        errName: 'Įveskite vardą arba slapyvardį (2–100 simbolių).',
        errRating: 'Pasirinkite įvertinimą nuo 1 iki 5 žvaigždučių.',
        errText: 'Atsiliepimas turi būti nuo 10 iki 2000 simbolių.',
        errEmail: 'Įveskite galiojantį el. pašto adresą patvirtinimui (jis nebus rodomas viešai).',
        errConsent: 'Pažymėkite sutikimą publikuoti atsiliepimą.',
        errCooldown: 'Palaukite minutę prieš pateikdami kitą atsiliepimą.',
        errGeneric: 'Nepavyko pateikti atsiliepimo. Patikrinkite ryšį ir bandykite dar kartą.',
        errTokenPermission: 'Kvietimo nuoroda negalioja arba jau buvo panaudota. Jei reikia naujos, susisiekite.',
        errStorage: 'Nepavyko įkelti nuotraukų. Pabandykite kitą failą arba siųskite atsiliepimą be nuotraukų.',
        errTokenLookup: 'Nepavyko patikrinti kvietimo nuorodos. Patikrinkite interneto ryšį ir perkraukite puslapį.',
        successPending: 'Ačiū! Jūsų atsiliepimas gautas ir šiuo metu laukia el. pašto patvirtinimo bei peržiūros prieš publikavimą. Originalus tekstas nebus keičiamas.',
        successToken: 'Ačiū! Jūsų patvirtintas atsiliepimas gautas ir bus paskelbtas po trumpos administratoriaus peržiūros.',
        googleReadyCta: 'Palikti atsiliepimą „Google“',
        googleReadyDesc: 'Norite pasidalinti patirtimi ir „Google“ paieškoje? Galite tai padaryti savarankiškai mūsų oficialioje paskyroje.',
        googleUnsetDesc: 'Norite palikti nepriklausomą atsiliepimą „Google“ paskyroje? Parašykite mums arba raskite „DP.PORTFOLIO“ „Google“ paieškoje – nuoroda bus pridėta netrukus.',
        readMore: 'Skaityti daugiau',
        readLess: 'Suskleisti',
        copyLink: 'Kopijuoti nuorodą',
        copied: 'Nukopijuota',
        close: 'Uždaryti',
        prev: 'Ankstesnė',
        next: 'Kita',
        loadError: 'Nepavyko įkelti atsiliepimų. Perkraukite puslapį vėliau.'
    },
    en: {
        intl: 'en-GB',
        verifiedBadge: 'Verified Client',
        serviceLabel: 'Paid service',
        tfpLabel: 'TFP project',
        starsAria: (n) => `${n} out of 5 stars`,
        starOptionAria: (n) => `Rate ${n} out of 5`,
        reviewsCount: (n) => n === 1 ? '1 published review' : `${n} published reviews`,
        noRatingYet: '—',
        emptyFiltered: 'No reviews match the selected filter yet.',
        emptyAll: 'There are no published reviews yet. Be the first to share your real experience after a session.',
        loadMore: (rem) => `Load more (${rem})`,
        photoAlt: (name, i) => `${name} session photo ${i}`,
        openPhoto: 'View photo',
        profileLabel: { facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', other: 'Profile' },
        submitting: 'Submitting...',
        submitDefault: 'Submit review',
        submitTokenBtn: 'Submit verified review',
        tokenValidBanner: (name) => `Personal invitation verified (${name}). Your review will display the “Verified Client” badge after review.`,
        tokenUsedBanner: 'This review invitation link has already been used. Contact us if you need assistance.',
        tokenNotFoundBanner: 'Invitation link not found. You can still submit a review using the form below.',
        errName: 'Please enter a display name (2–100 characters).',
        errRating: 'Please select a star rating from 1 to 5.',
        errText: 'Please write between 10 and 2000 characters.',
        errEmail: 'Please enter a valid email address for verification (never publicly displayed).',
        errConsent: 'Please confirm your consent to publish this review.',
        errCooldown: 'Please wait a minute before submitting another review.',
        errGeneric: 'Could not submit your review. Please check your connection and try again.',
        errTokenPermission: 'This invitation link is no longer valid or has already been used. Contact us for a fresh link.',
        errStorage: 'Could not upload photos. Try another file or submit your review without photos.',
        errTokenLookup: 'Could not verify the invitation link. Check your connection and reload the page.',
        successPending: 'Thank you! Your review has been received and is awaiting verification and approval before publication. Your original wording will be preserved.',
        successToken: 'Thank you! Your verified review has been received and will appear publicly after brief approval.',
        googleReadyCta: 'Leave a review on Google',
        googleReadyDesc: 'Would you like to share your experience on Google as well? You can independently leave a review on our Google Business Profile.',
        googleUnsetDesc: 'Want to leave an independent review on Google? Reach out anytime or search for “DP.PORTFOLIO” on Google — the direct link will be posted here soon.',
        readMore: 'Read more',
        readLess: 'Show less',
        copyLink: 'Copy link',
        copied: 'Copied',
        close: 'Close',
        prev: 'Previous',
        next: 'Next',
        loadError: 'Could not load reviews right now. Please try again shortly.'
    }
};

const lang = document.documentElement.lang === 'en' ? 'en' : 'lt';
const t = COPY[lang];

const STAR_SVG_FILLED = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
const STAR_SVG_EMPTY = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
const VERIFIED_SVG = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

let publishedDocs = [];
let allPublished = [];
let reviewsLoaded = false;
let visibility = null;
let sharedReviewHandled = false;
const sharedReviewId = (new URLSearchParams(window.location.search).get('review') || '').trim();
const expandedReviews = new Set();
let activeFilter = 'all';
let visibleCount = PAGE_SIZE;
let activeTokenDoc = null;
let verifiedTokenId = null;

function toTimestampMs(val) {
    if (!val) return 0;
    if (typeof val.toMillis === 'function') return val.toMillis();
    if (typeof val.seconds === 'number') return val.seconds * 1000;
    const parsed = Date.parse(String(val));
    return Number.isFinite(parsed) ? parsed : 0;
}

function formatDate(review) {
    const raw = review.date || '';
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
        const dt = new Date(raw.slice(0, 10) + 'T12:00:00Z');
        if (!Number.isNaN(dt.getTime())) {
            return dt.toLocaleDateString(t.intl, { year: 'numeric', month: 'long', day: 'numeric' });
        }
    }
    const ms = toTimestampMs(review.approvedAt) || toTimestampMs(review.createdAt);
    if (ms > 0) {
        return new Date(ms).toLocaleDateString(t.intl, { year: 'numeric', month: 'long', day: 'numeric' });
    }
    return '';
}

function renderStarsHtml(rating) {
    const n = Math.max(1, Math.min(5, Math.round(Number(rating) || 5)));
    let html = '';
    for (let i = 1; i <= 5; i++) {
        html += i <= n ? STAR_SVG_FILLED : STAR_SVG_EMPTY;
    }
    return `<span class="rv-stars" role="img" aria-label="${escapeReviewText(t.starsAria(n))}">${html}</span>`;
}

function updateSummary(reviews) {
    const avgEl = document.getElementById('rv-avg-score');
    const starsEl = document.getElementById('rv-avg-stars');
    const countEl = document.getElementById('rv-total-count');
    const distEl = document.getElementById('rv-rating-bars');

    const total = reviews.length;
    if (countEl) countEl.textContent = t.reviewsCount(total);

    if (total === 0) {
        if (avgEl) avgEl.textContent = t.noRatingYet;
        if (starsEl) starsEl.innerHTML = '';
        if (distEl) distEl.innerHTML = '';
        return;
    }

    const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let sum = 0;
    for (const r of reviews) {
        const star = Math.max(1, Math.min(5, Math.round(Number(r.rating) || 5)));
        counts[star] += 1;
        sum += star;
    }
    const avg = sum / total;
    if (avgEl) avgEl.textContent = avg.toLocaleString(t.intl, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    if (starsEl) starsEl.innerHTML = renderStarsHtml(Math.round(avg));

    if (distEl) {
        distEl.innerHTML = [5, 4, 3, 2, 1].map(star => {
            const c = counts[star];
            const pct = total > 0 ? Math.round((c / total) * 100) : 0;
            return `
                <div class="rv-dist-row">
                    <span class="rv-dist-label">${star}</span>
                    <div class="rv-dist-track" aria-hidden="true">
                        <div class="rv-dist-fill" style="width:${pct}%"></div>
                    </div>
                    <span class="rv-dist-count">${c}</span>
                </div>
            `;
        }).join('');
    }
}

function getFilteredReviews() {
    if (activeFilter === 'verified') {
        return allPublished.filter(r => r.verificationStatus === 'verified');
    }
    if (activeFilter === 'service') {
        return allPublished.filter(r => r.type !== 'tfp');
    }
    if (activeFilter === 'tfp') {
        return allPublished.filter(r => r.type === 'tfp');
    }
    return allPublished;
}

// Shows reviews only once both the list and the admin's visibility setting are known
function refreshReviews() {
    if (!reviewsLoaded || !visibility) return;
    allPublished = visibility.visible
        ? sortReviews(publishedDocs.filter(r => r && r.visible === true && visibility.types[r.type === 'tfp' ? 'tfp' : 'service']))
        : [];
    const available = {
        all: true,
        verified: allPublished.some(r => r.verificationStatus === 'verified') && allPublished.some(r => r.verificationStatus !== 'verified'),
        service: allPublished.some(r => r.type !== 'tfp') && allPublished.some(r => r.type === 'tfp')
    };
    available.tfp = available.service;
    if (!available[activeFilter]) activeFilter = 'all';
    document.querySelectorAll('[data-rv-filter]').forEach((btn) => {
        const key = btn.getAttribute('data-rv-filter');
        btn.hidden = !available[key];
        btn.classList.toggle('is-active', key === activeFilter);
        btn.setAttribute('aria-pressed', key === activeFilter ? 'true' : 'false');
    });
    const toolbar = document.querySelector('.rv-toolbar');
    if (toolbar) toolbar.hidden = !available.verified && !available.service;
    const summaryBox = document.querySelector('.rv-summary-box');
    if (summaryBox) summaryBox.hidden = allPublished.length === 0;

    const sharedIndex = sharedReviewHandled ? -1 : allPublished.findIndex(r => r.id === sharedReviewId);
    if (sharedIndex >= 0) visibleCount = Math.max(visibleCount, sharedIndex + 1);
    updateSummary(allPublished);
    renderReviews();
    if (sharedIndex >= 0) {
        sharedReviewHandled = true;
        const card = document.querySelector(`[data-review-id="${CSS.escape(sharedReviewId)}"]`);
        card?.classList.add('is-shared');
        card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}

// Lightbox for optional review photos
let lbPhotos = [];
let lbIndex = 0;
let lbOverlay = null;
let lbReturnFocus = null;

function ensureLightbox() {
    if (lbOverlay) return lbOverlay;
    const el = document.createElement('div');
    el.className = 'rv-lightbox';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', t.openPhoto);
    el.hidden = true;
    el.innerHTML = `
        <button type="button" class="rv-lb-close" aria-label="${escapeReviewText(t.close)}">&times;</button>
        <button type="button" class="rv-lb-nav rv-lb-prev" aria-label="${escapeReviewText(t.prev)}">&larr;</button>
        <img class="rv-lb-img" alt="">
        <button type="button" class="rv-lb-nav rv-lb-next" aria-label="${escapeReviewText(t.next)}">&rarr;</button>
        <div class="rv-lb-counter" aria-live="polite"></div>
    `;
    el.querySelector('.rv-lb-close').addEventListener('click', closeLightbox);
    el.querySelector('.rv-lb-prev').addEventListener('click', () => stepLightbox(-1));
    el.querySelector('.rv-lb-next').addEventListener('click', () => stepLightbox(1));
    el.addEventListener('click', (e) => {
        if (e.target === el) closeLightbox();
    });
    document.addEventListener('keydown', (e) => {
        if (!lbOverlay || lbOverlay.hidden) return;
        if (e.key === 'Escape') closeLightbox();
        if (e.key === 'Tab') {
            e.preventDefault();
            const items = Array.from(lbOverlay.querySelectorAll('button:not([hidden])'));
            const step = e.shiftKey ? -1 : 1;
            items[(items.indexOf(document.activeElement) + step + items.length) % items.length]?.focus();
        }
        if (e.key === 'ArrowLeft') stepLightbox(-1);
        if (e.key === 'ArrowRight') stepLightbox(1);
    });
    document.body.appendChild(el);
    lbOverlay = el;
    return el;
}

function openLightbox(photos, idx, authorName) {
    lbPhotos = photos.map((url, i) => ({ url, alt: t.photoAlt(authorName, i + 1) }));
    lbIndex = Math.max(0, Math.min(lbPhotos.length - 1, idx));
    const el = ensureLightbox();
    updateLightbox();
    lbReturnFocus = document.activeElement;
    el.hidden = false;
    el.querySelector('.rv-lb-close').focus({ preventScroll: true });
    document.body.style.overflow = 'hidden';
}

function updateLightbox() {
    if (!lbOverlay || !lbPhotos.length) return;
    const item = lbPhotos[lbIndex];
    const img = lbOverlay.querySelector('.rv-lb-img');
    img.src = item.url;
    img.alt = item.alt;
    const multi = lbPhotos.length > 1;
    lbOverlay.querySelector('.rv-lb-prev').hidden = !multi;
    lbOverlay.querySelector('.rv-lb-next').hidden = !multi;
    lbOverlay.querySelector('.rv-lb-counter').textContent = multi ? `${lbIndex + 1} / ${lbPhotos.length}` : '';
}

function stepLightbox(delta) {
    if (lbPhotos.length < 2) return;
    lbIndex = (lbIndex + delta + lbPhotos.length) % lbPhotos.length;
    updateLightbox();
}

function closeLightbox() {
    if (!lbOverlay) return;
    lbOverlay.hidden = true;
    document.body.style.overflow = '';
    lbReturnFocus?.focus?.({ preventScroll: true });
    lbReturnFocus = null;
}

function sanitizePhotos(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.filter(u => typeof u === 'string' && /^https?:\/\//i.test(u.trim())).slice(0, 4);
}

function renderReviews() {
    const grid = document.getElementById('rv-grid');
    const loadWrap = document.getElementById('rv-load-more-wrap');
    const loadBtn = document.getElementById('rv-load-more-btn');
    if (!grid) return;

    const filtered = getFilteredReviews();
    grid.innerHTML = '';

    if (filtered.length === 0) {
        const msg = document.createElement('p');
        msg.className = 'rv-empty';
        msg.textContent = allPublished.length === 0 ? t.emptyAll : t.emptyFiltered;
        grid.appendChild(msg);
        if (loadWrap) loadWrap.hidden = true;
        return;
    }

    const slice = filtered.slice(0, visibleCount);
    for (const review of slice) {
        const card = document.createElement('article');
        card.className = 'rv-card';
        card.dataset.reviewId = review.id || '';

        const displayName = String(review.clientName || 'Client').trim();
        const isVerified = review.verificationStatus === 'verified';
        const isTfp = review.type === 'tfp';
        const dateText = formatDate(review);
        const rawTag = String(review.sessionTag || '').trim();
        const showTag = rawTag && rawTag !== '-' && !/^(tfp|tfp projektas|tfp fotosesija|mokama paslauga|individuali fotosesija)$/i.test(rawTag);
        const locationText = String(review.location || '').trim();
        const photos = sanitizePhotos(review.photos);
        const safeUrl = safeReviewLink(review.reviewLink || '');

        const metaBits = [isTfp ? t.tfpLabel : t.serviceLabel];
        if (showTag) metaBits.push(rawTag);
        if (locationText) metaBits.push(locationText);

        card.innerHTML = `
            <div class="rv-card-head">
                <div class="rv-card-identity">
                    <h3 class="rv-card-author">${escapeReviewText(displayName)}</h3>
                    ${dateText ? `<time class="rv-card-date">${escapeReviewText(dateText)}</time>` : ''}
                </div>
                ${renderStarsHtml(review.rating)}
            </div>
            <div class="rv-card-tags">
                ${isVerified ? `<span class="rv-verified-badge">${VERIFIED_SVG}<span>${escapeReviewText(t.verifiedBadge)}</span></span>` : ''}
                <span class="rv-meta-line">${escapeReviewText(metaBits.join(' · '))}</span>
            </div>
            <blockquote class="rv-card-text"></blockquote>
            <button type="button" class="rv-card-link rv-card-more" hidden></button>
            ${photos.length ? `<div class="rv-card-photos" data-count="${photos.length}"></div>` : ''}
            <div class="rv-card-foot">
                ${safeUrl ? `<a href="${escapeReviewText(safeUrl)}" target="_blank" rel="noopener noreferrer" class="rv-profile-link">${escapeReviewText(t.profileLabel[review.socialNetwork] || t.profileLabel.other)} &nearr;</a>` : '<span></span>'}
                <button type="button" class="rv-card-link rv-card-copy">${escapeReviewText(t.copyLink)}</button>
            </div>
        `;

        // Use textContent so exact original client wording is preserved verbatim without HTML injection
        const quoteEl = card.querySelector('.rv-card-text');
        if (quoteEl) quoteEl.textContent = String(review.comment || '').trim();

        card.querySelector('.rv-card-copy').addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            const url = `${window.location.origin}${window.location.pathname}?review=${encodeURIComponent(review.id || '')}`;
            try {
                await navigator.clipboard.writeText(url);
                btn.textContent = t.copied;
                setTimeout(() => { btn.textContent = t.copyLink; }, 2200);
            } catch {
                window.prompt(t.copyLink, url);
            }
        });

        const photosWrap = card.querySelector('.rv-card-photos');
        if (photosWrap && photos.length) {
            photos.forEach((url, idx) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'rv-photo-thumb';
                btn.setAttribute('aria-label', `${t.openPhoto} ${idx + 1}`);
                const img = document.createElement('img');
                img.src = url;
                img.alt = t.photoAlt(displayName, idx + 1);
                img.loading = 'lazy';
                img.decoding = 'async';
                btn.appendChild(img);
                btn.addEventListener('click', () => openLightbox(photos, idx, displayName));
                photosWrap.appendChild(btn);
            });
        }

        grid.appendChild(card);

        // Long texts are folded so one review does not stretch the page
        const moreBtn = card.querySelector('.rv-card-more');
        const applyFold = () => {
            const expanded = expandedReviews.has(review.id);
            quoteEl.classList.toggle('is-folded', !expanded);
            moreBtn.textContent = expanded ? t.readLess : t.readMore;
            moreBtn.setAttribute('aria-expanded', String(expanded));
        };
        applyFold();
        moreBtn.hidden = !expandedReviews.has(review.id) && quoteEl.scrollHeight <= quoteEl.clientHeight + 4;
        moreBtn.addEventListener('click', () => {
            if (!expandedReviews.delete(review.id)) expandedReviews.add(review.id);
            applyFold();
        });
    }

    const remaining = filtered.length - slice.length;
    if (loadWrap && loadBtn) {
        if (remaining > 0) {
            loadWrap.hidden = false;
            loadBtn.textContent = t.loadMore(remaining);
        } else {
            loadWrap.hidden = true;
        }
    }
}

function sortReviews(list) {
    return [...list].sort((a, b) => {
        const ta = toTimestampMs(a.approvedAt) || toTimestampMs(a.createdAt) || toTimestampMs(a.date);
        const tb = toTimestampMs(b.approvedAt) || toTimestampMs(b.createdAt) || toTimestampMs(b.date);
        return tb - ta;
    });
}

function loadPublishedReviews() {
    const grid = document.getElementById('rv-grid');
    let settledFromFirestore = false;

    const fallbackFetch = async () => {
        if (settledFromFirestore) return;
        try {
            const res = await fetch('/api/reviews');
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            if (!settledFromFirestore && Array.isArray(data)) {
                publishedDocs = data;
                reviewsLoaded = true;
                refreshReviews();
            }
        } catch {
            if (!settledFromFirestore && grid && allPublished.length === 0) {
                const countEl = document.getElementById('rv-total-count');
                if (countEl) countEl.textContent = '';
                grid.innerHTML = `<p class="rv-empty">${escapeReviewText(t.loadError)}</p>`;
            }
        }
    };

    try {
        const q = query(collection(db, 'reviews'), where('visible', '==', true), limit(100));
        onSnapshot(q, (snap) => {
            settledFromFirestore = true;
            const items = [];
            snap.forEach((docSnap) => {
                items.push({ id: docSnap.id, ...docSnap.data() });
            });
            publishedDocs = items;
            reviewsLoaded = true;
            refreshReviews();
        }, (err) => {
            console.warn('Firestore reviews listener fallback:', err);
            fallbackFetch();
        });
    } catch {
        fallbackFetch();
    }

    setTimeout(fallbackFetch, 8000);
}

function loadGoogleBusinessSetting() {
    const descEl = document.getElementById('rv-google-desc');
    const ctaEl = document.getElementById('rv-google-cta');
    if (!descEl || !ctaEl) return;

    const applyUrl = (raw) => {
        const clean = safeReviewLink(raw || '');
        if (clean && /^https:\/\//i.test(clean)) {
            descEl.textContent = t.googleReadyDesc;
            ctaEl.href = clean;
            ctaEl.textContent = t.googleReadyCta;
            ctaEl.hidden = false;
        } else {
            descEl.textContent = t.googleUnsetDesc;
            ctaEl.hidden = true;
        }
    };

    try {
        getDoc(doc(db, 'settings', 'reviews')).then((snap) => {
            applyUrl(snap.exists() ? snap.data()?.googleReviewUrl : '');
        }).catch(() => applyUrl(''));
    } catch {
        applyUrl('');
    }
}

function initFilters() {
    const buttons = document.querySelectorAll('[data-rv-filter]');
    buttons.forEach((btn) => {
        btn.addEventListener('click', () => {
            activeFilter = btn.getAttribute('data-rv-filter') || 'all';
            visibleCount = PAGE_SIZE;
            buttons.forEach((b) => {
                const isAct = b === btn;
                b.classList.toggle('is-active', isAct);
                b.setAttribute('aria-pressed', isAct ? 'true' : 'false');
            });
            renderReviews();
        });
    });

    const loadMoreBtn = document.getElementById('rv-load-more-btn');
    if (loadMoreBtn) {
        loadMoreBtn.addEventListener('click', () => {
            visibleCount += PAGE_SIZE;
            renderReviews();
        });
    }
}

function initStarPicker() {
    const picker = document.getElementById('rv-star-picker');
    const ratingInput = document.getElementById('rv-rating');
    if (!picker || !ratingInput) return;

    const buttons = Array.from(picker.querySelectorAll('button[data-star]'));
    const paint = (val) => {
        buttons.forEach((b) => {
            const v = Number(b.dataset.star);
            b.classList.toggle('is-selected', v <= val);
            b.setAttribute('aria-checked', v === val ? 'true' : 'false');
        });
    };

    paint(Number(ratingInput.value) || 5);
    buttons.forEach((btn) => {
        btn.setAttribute('aria-label', t.starOptionAria(btn.dataset.star));
        btn.addEventListener('click', () => {
            const v = Number(btn.dataset.star);
            ratingInput.value = String(v);
            paint(v);
        });
    });
}

function initCharCounter() {
    const textarea = document.getElementById('rv-comment');
    const counter = document.getElementById('rv-char-count');
    if (!textarea || !counter) return;
    const update = () => {
        counter.textContent = `${textarea.value.length} / 2000`;
    };
    textarea.addEventListener('input', update);
    update();
}

function showFormFeedback(msg, isError) {
    const box = document.getElementById('rv-form-feedback');
    if (!box) return;
    box.hidden = false;
    box.className = isError ? 'rv-feedback is-error' : 'rv-feedback is-success';
    box.textContent = msg;
}

async function initInvitationToken() {
    const params = new URLSearchParams(window.location.search);
    const token = (params.get('token') || '').trim();
    if (!token || !/^[a-zA-Z0-9_-]{8,128}$/.test(token)) return;

    const banner = document.getElementById('rv-token-banner');
    const emailGroup = document.getElementById('rv-email-group');
    const emailInput = document.getElementById('rv-email');
    const submitBtn = document.getElementById('rv-submit-btn');

    try {
        const snap = await getDoc(doc(db, 'review_tokens', token));
        if (!snap.exists()) {
            if (banner) {
                banner.hidden = false;
                banner.className = 'rv-token-banner is-warn';
                banner.textContent = t.tokenNotFoundBanner;
            }
            return;
        }
        const data = snap.data();
        if (data.used === true) {
            if (banner) {
                banner.hidden = false;
                banner.className = 'rv-token-banner is-warn';
                banner.textContent = t.tokenUsedBanner;
            }
            return;
        }
        if (isReviewTokenExpired(data)) {
            if (banner) {
                banner.hidden = false;
                banner.className = 'rv-token-banner is-warn';
                banner.innerHTML = getExpiredBannerHtml(lang);
            }
            return;
        }

        verifiedTokenId = token;
        activeTokenDoc = data;

        const nameInput = document.getElementById('rv-name');
        const typeSelect = document.getElementById('rv-type');
        const locInput = document.getElementById('rv-location');
        const dateInput = document.getElementById('rv-session-date');

        if (nameInput && data.clientName) nameInput.value = data.clientName;
        if (typeSelect && (data.type === 'service' || data.type === 'tfp')) typeSelect.value = data.type;
        if (locInput && data.location) locInput.value = data.location;
        if (dateInput && data.sessionDate) dateInput.value = data.sessionDate;
        if (emailGroup) emailGroup.hidden = true;
        if (emailInput) emailInput.required = false;
        if (submitBtn) submitBtn.textContent = t.submitTokenBtn;

        if (banner) {
            banner.hidden = false;
            banner.className = 'rv-token-banner is-verified';
            banner.textContent = t.tokenValidBanner(data.clientName || '');
        }

        const form = document.getElementById('rv-submit-form');
        if (form) {
            applyReviewTokenExtras(data, lang, {
                uploaderBeforeEl: submitBtn?.parentNode || submitBtn,
                bannerEl: banner,
                skipLocationField: true
            });
            document.getElementById('leave-review')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    } catch (err) {
        console.warn('Could not validate invitation token:', err);
        if (banner) {
            banner.hidden = false;
            banner.className = 'rv-token-banner is-warn';
            banner.textContent = t.errTokenLookup;
        }
    }
}

function initFormToggle() {
    const toggleBtn = document.getElementById('rv-open-form-btn');
    const section = document.getElementById('leave-review');
    if (toggleBtn && section) {
        toggleBtn.addEventListener('click', () => {
            section.scrollIntoView({ behavior: 'smooth', block: 'start' });
            const nameInput = document.getElementById('rv-name');
            setTimeout(() => nameInput?.focus({ preventScroll: true }), 400);
        });
    }
}

function initFormSubmit() {
    const form = document.getElementById('rv-submit-form');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const feedback = document.getElementById('rv-form-feedback');
        if (feedback) feedback.hidden = true;

        // Honeypot check (silently accept bots without storing anything)
        const trap = (document.getElementById('rv-website')?.value || '').trim();
        if (trap.length > 0) {
            showFormFeedback(t.successPending, false);
            form.reset();
            return;
        }

        // Client cooldown against rapid repeat submissions
        const lastSubmit = Number(localStorage.getItem(COOLDOWN_KEY) || 0);
        if (!verifiedTokenId && Date.now() - lastSubmit < COOLDOWN_MS) {
            showFormFeedback(t.errCooldown, true);
            return;
        }

        const clientName = (document.getElementById('rv-name')?.value || '').trim();
        const rating = Number(document.getElementById('rv-rating')?.value || 0);
        const comment = (document.getElementById('rv-comment')?.value || '').trim();
        const sessionDate = (document.getElementById('rv-session-date')?.value || '').trim();
        const location = (document.getElementById('rv-location')?.value || '').trim();
        const type = document.getElementById('rv-type')?.value === 'tfp' ? 'tfp' : 'service';
        const email = (document.getElementById('rv-email')?.value || '').trim().toLowerCase();
        const consent = Boolean(document.getElementById('rv-consent')?.checked);
        const submitBtn = document.getElementById('rv-submit-btn');

        if (clientName.length < 2 || clientName.length > 100) {
            showFormFeedback(t.errName, true);
            return;
        }
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
            showFormFeedback(t.errRating, true);
            return;
        }
        if (comment.length < 10 || comment.length > 2000) {
            showFormFeedback(t.errText, true);
            return;
        }
        if (!verifiedTokenId && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120)) {
            showFormFeedback(t.errEmail, true);
            return;
        }
        if (!consent) {
            showFormFeedback(t.errConsent, true);
            return;
        }

        const origLabel = submitBtn.textContent;
        submitBtn.disabled = true;
        submitBtn.textContent = t.submitting;

        try {
            if (verifiedTokenId && activeTokenDoc) {
                // Path A: Verified one-time invitation token flow
                const extras = getClientReviewExtrasState();
                if (!extras.ok) {
                    showFormFeedback(extras.error || t.errConsent, true);
                    submitBtn.disabled = false;
                    submitBtn.textContent = origLabel;
                    return;
                }

                let uploadedPhotos = [];
                if (extras.photoCount > 0) {
                    uploadedPhotos = await uploadClientReviewPhotos(verifiedTokenId, (msg) => {
                        submitBtn.textContent = msg;
                    });
                }
                submitBtn.textContent = t.submitting;

                const resolvedSocial = extras.socialNetwork || activeTokenDoc.socialNetwork || 'other';
                const reviewPayload = {
                    clientName: clientName.slice(0, 100),
                    type: activeTokenDoc.type === 'tfp' ? 'tfp' : 'service',
                    sessionTag: String(activeTokenDoc.sessionTag || '').slice(0, 150),
                    location: String(extras.location || location || activeTokenDoc.location || '').slice(0, 150),
                    socialNetwork: ['facebook', 'instagram', 'tiktok', 'other'].includes(resolvedSocial) ? resolvedSocial : 'other',
                    rating,
                    date: (sessionDate || new Date().toISOString().slice(0, 10)).slice(0, 30),
                    reviewLink: normalizeReviewSocialUrl(activeTokenDoc.reviewLink || '', resolvedSocial),
                    comment: comment.slice(0, 2000),
                    status: 'pending',
                    publicationStatus: 'pending',
                    verificationStatus: 'verified',
                    verificationMethod: 'invitation_token',
                    consentToPublish: true,
                    visible: false,
                    token: verifiedTokenId,
                    createdAt: serverTimestamp(),
                    submittedAt: serverTimestamp()
                };
                if (uploadedPhotos.length > 0) {
                    reviewPayload.photos = uploadedPhotos;
                    reviewPayload.photoConsent = true;
                }
                if (activeTokenDoc.orderId) {
                    reviewPayload.orderId = String(activeTokenDoc.orderId).slice(0, 128);
                }

                const saved = await commitInvitedReview(verifiedTokenId, reviewPayload);

                resetClientReviewPhotos();
                localStorage.setItem(COOLDOWN_KEY, String(Date.now()));
                verifiedTokenId = null;
                activeTokenDoc = null;
                form.reset();
                form.classList.add('is-done');
                document.getElementById('rv-token-banner')?.setAttribute('hidden', '');
                showFormFeedback(saved.warning || t.successToken, false);
            } else {
                // Path B: Public unverified submission (strictly separated PII in review_verifications)
                const reviewRef = doc(collection(db, 'reviews'));
                const verifRef = doc(db, 'review_verifications', reviewRef.id);
                const confirmToken = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())).replace(/-/g, '');

                const batch = writeBatch(db);
                batch.set(reviewRef, {
                    clientName,
                    type,
                    location,
                    rating,
                    date: sessionDate || new Date().toISOString().slice(0, 10),
                    comment,
                    status: 'pending',
                    publicationStatus: 'pending',
                    verificationStatus: 'pending_email',
                    verificationMethod: 'email_confirmation',
                    consentToPublish: true,
                    visible: false,
                    createdAt: serverTimestamp(),
                    submittedAt: serverTimestamp()
                });
                batch.set(verifRef, {
                    reviewId: reviewRef.id,
                    email,
                    verificationStatus: 'pending_email',
                    verificationMethod: 'email_confirmation',
                    confirmToken,
                    consentToPublish: true,
                    sessionDate,
                    language: lang,
                    submittedAt: serverTimestamp()
                });
                await batch.commit();

                // Optional mirror to Express API if running on Node backend (non-blocking)
                fetch('/api/reviews/submit', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        id: reviewRef.id,
                        clientName,
                        type,
                        location,
                        rating,
                        sessionDate,
                        comment,
                        email,
                        consentToPublish: true
                    })
                }).catch(() => {});

                localStorage.setItem(COOLDOWN_KEY, String(Date.now()));
                form.reset();
                form.classList.add('is-done');
                showFormFeedback(t.successPending, false);
            }
        } catch (err) {
            console.error('Review submit error:', err);
            const code = String(err?.code || '');
            let msg = err?.userMessage || t.errGeneric;
            if (!err?.userMessage) {
                if (code.startsWith('storage/')) msg = t.errStorage;
                else if (verifiedTokenId && (code === 'permission-denied' || code === 'failed-precondition')) msg = t.errTokenPermission;
            }
            showFormFeedback(msg, true);
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = origLabel;
        }
    });
}

initFilters();
initStarPicker();
initCharCounter();
initFormToggle();
initFormSubmit();
initInvitationToken();
subscribeReviewsVisibility((visible, types) => {
    visibility = { visible: visible !== false, types: types || { service: true, tfp: true } };
    refreshReviews();
});
loadPublishedReviews();
loadGoogleBusinessSetting();
