// Shared featured reviews showcase (top of homepage), review card photo strips, and lightbox.
// Supports all 5 languages (LT, EN, PL, RU, KR) with real-time Firestore sync + API fallback.

import { db } from '/firebase-config.js';
import { collection, query, where, limit, onSnapshot } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { subscribeReviewsVisibility, fetchReviewsList } from '/reviews-manager.js';
import { escapeReviewText, safeReviewLink } from '/review-render-utils.js';

const LOCALE_COPY = {
    lt: {
        kicker: 'Pasirinkti klientų atsiliepimai',
        service: 'Mokama paslauga',
        tfp: 'TFP projektas',
        allReviews: 'Visi atsiliepimai',
        profileLink: 'Originalus atsiliepimas',
        prev: 'Ankstesnis atsiliepimas',
        next: 'Kitas atsiliepimas',
        close: 'Uždaryti',
        photoPrev: 'Ankstesnė nuotrauka',
        photoNext: 'Kita nuotrauka',
        photoAlt: 'Atsiliepimo nuotrauka',
        starsLabel: (n) => `${n} iš 5 žvaigždučių`,
        openPhoto: 'Atidaryti nuotrauką'
    },
    en: {
        kicker: 'Featured Client Reviews',
        service: 'Paid Service',
        tfp: 'TFP Project',
        allReviews: 'All reviews',
        profileLink: 'View profile',
        prev: 'Previous review',
        next: 'Next review',
        close: 'Close',
        photoPrev: 'Previous photo',
        photoNext: 'Next photo',
        photoAlt: 'Review photo',
        starsLabel: (n) => `${n} out of 5 stars`,
        openPhoto: 'Open photo'
    },
    pl: {
        kicker: 'Wyróżnione opinie klientów',
        service: 'Usługa płatna',
        tfp: 'Projekt TFP',
        allReviews: 'Wszystkie opinie',
        profileLink: 'Zobacz profil',
        prev: 'Poprzednia opinia',
        next: 'Następna opinia',
        close: 'Zamknij',
        photoPrev: 'Poprzednie zdjęcie',
        photoNext: 'Następne zdjęcie',
        photoAlt: 'Zdjęcie z opinii',
        starsLabel: (n) => `${n} z 5 gwiazdek`,
        openPhoto: 'Otwórz zdjęcie'
    },
    ru: {
        kicker: 'Избранные отзывы клиентов',
        service: 'Платная услуга',
        tfp: 'TFP проект',
        allReviews: 'Все отзывы',
        profileLink: 'Открыть профиль',
        prev: 'Предыдущий отзыв',
        next: 'Следующий отзыв',
        close: 'Закрыть',
        photoPrev: 'Предыдущее фото',
        photoNext: 'Следующее фото',
        photoAlt: 'Фотография к отзыву',
        starsLabel: (n) => `${n} из 5 звёзд`,
        openPhoto: 'Открыть фото'
    },
    kr: {
        kicker: '주요 고객 후기',
        service: '유료 촬영',
        tfp: 'TFP 프로젝트',
        allReviews: '전체 후기 보기',
        profileLink: '프로필 보기',
        prev: '이전 후기',
        next: '다음 후기',
        close: '닫기',
        photoPrev: '이전 사진',
        photoNext: '다음 사진',
        photoAlt: '후기 사진',
        starsLabel: (n) => `5점 만점에 ${n}점`,
        openPhoto: '사진 크게 보기'
    }
};

function detectLang() {
    const seg = (window.location.pathname.split('/')[1] || '').toLowerCase();
    return ['en', 'pl', 'ru', 'kr'].includes(seg) ? seg : 'lt';
}

function safePhotoUrl(value) {
    const raw = String(value || '').trim();
    if (!raw || raw.length > 1500) return '';
    try {
        const parsed = new URL(raw);
        return (parsed.protocol === 'https:' || parsed.protocol === 'http:') ? parsed.href : '';
    } catch {
        return '';
    }
}

function getPhotos(rev) {
    if (!rev || !Array.isArray(rev.photos)) return [];
    const out = [];
    for (const item of rev.photos) {
        if (out.length >= 4) break;
        const clean = safePhotoUrl(item);
        if (clean) out.push(clean);
    }
    return out;
}

function normalizeMatchText(str) {
    return String(str || '')
        .replace(/[„“”"'`«»]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

function injectStyles() {
    if (document.getElementById('dp-reviews-showcase-styles')) return;
    const style = document.createElement('style');
    style.id = 'dp-reviews-showcase-styles';
    style.textContent = `
        .dp-featured-reviews {
            position: relative;
            margin: clamp(28px, 4.5vw, 52px) 0 clamp(32px, 5vw, 60px);
            background: var(--bg-soft, #fafaf8);
            border: 1px solid var(--border, #e8e8e8);
            border-top: 2px solid var(--accent, #113939);
            border-radius: var(--radius, 2px);
            padding: clamp(24px, 4vw, 44px);
            overflow: hidden;
        }
        .dp-featured-reviews[hidden] {
            display: none !important;
        }
        .dp-featured-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            padding-bottom: 18px;
            margin-bottom: clamp(20px, 3vw, 32px);
            border-bottom: 1px solid var(--border, #e8e8e8);
        }
        .dp-featured-kicker {
            display: inline-flex;
            align-items: center;
            gap: 10px;
            font-size: 0.7rem;
            letter-spacing: 0.24em;
            text-transform: uppercase;
            font-weight: 600;
            color: var(--accent, #113939);
        }
        .dp-featured-kicker::before {
            content: '';
            display: inline-block;
            width: 22px;
            height: 1px;
            background: #b99e78;
        }
        .dp-featured-controls {
            display: inline-flex;
            align-items: center;
            gap: 10px;
        }
        .dp-featured-counter {
            font-size: 0.75rem;
            letter-spacing: 0.14em;
            color: var(--text-muted, #6b6b6b);
            font-variant-numeric: tabular-nums;
            min-width: 52px;
            text-align: center;
        }
        .dp-featured-nav-btn {
            width: 34px;
            height: 34px;
            border: 1px solid var(--border, #e8e8e8);
            border-radius: var(--radius, 2px);
            background: var(--bg, #ffffff);
            color: var(--text, #1a1a1a);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: border-color 180ms ease, background 180ms ease, color 180ms ease;
        }
        .dp-featured-nav-btn:hover {
            border-color: var(--accent, #113939);
            background: var(--accent, #113939);
            color: #ffffff;
        }
        .dp-featured-nav-btn:focus-visible {
            outline: 2px solid var(--accent, #113939);
            outline-offset: 2px;
        }
        .dp-featured-stage {
            display: grid;
            grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
            gap: clamp(24px, 4vw, 48px);
            align-items: center;
        }
        .dp-featured-stage--solo {
            grid-template-columns: minmax(0, 1fr);
            max-width: 820px;
            margin: 0 auto;
            text-align: center;
        }
        .dp-featured-stage--solo .dp-featured-meta,
        .dp-featured-stage--solo .dp-featured-footer,
        .dp-featured-stage--solo .dp-featured-author {
            justify-content: center;
        }
        .dp-featured-stage--solo .dp-featured-quote::before {
            display: none;
        }
        .dp-featured-copy {
            display: flex;
            flex-direction: column;
            gap: clamp(14px, 2vw, 22px);
            animation: dpFeaturedFade 320ms ease;
        }
        @keyframes dpFeaturedFade {
            from { opacity: 0; transform: translateY(6px); }
            to { opacity: 1; transform: translateY(0); }
        }
        @media (prefers-reduced-motion: reduce) {
            .dp-featured-copy,
            .dp-featured-photo img,
            .dp-rev-photo-btn img {
                animation: none !important;
                transition: none !important;
            }
        }
        .dp-featured-meta {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 12px;
        }
        .dp-featured-stars {
            display: inline-flex;
            align-items: center;
            gap: 3px;
            color: var(--accent, #113939);
        }
        .dp-featured-stars svg {
            width: 14px;
            height: 14px;
            fill: currentColor;
            stroke: currentColor;
            stroke-width: 1;
        }
        .dp-featured-stars svg.is-empty {
            fill: none;
            opacity: 0.35;
        }
        .dp-featured-type {
            font-size: 0.72rem;
            letter-spacing: 0.14em;
            text-transform: uppercase;
            color: var(--text-muted, #6b6b6b);
            padding-left: 12px;
            border-left: 1px solid #d7d4cd;
        }
        .dp-featured-quote {
            margin: 0;
            font-family: var(--font-serif, "Cormorant Garamond", Georgia, serif);
            font-size: clamp(1.42rem, 2.45vw, 2.12rem);
            line-height: 1.38;
            font-weight: 500;
            color: var(--text, #1a1a1a);
            letter-spacing: -0.005em;
            overflow-wrap: anywhere;
        }
        .dp-featured-footer {
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 16px;
            padding-top: 18px;
            border-top: 1px solid var(--border, #e8e8e8);
        }
        .dp-featured-author {
            display: flex;
            align-items: center;
            gap: 12px;
        }
        .dp-featured-avatar {
            width: 40px;
            height: 40px;
            border-radius: var(--radius, 2px);
            background: var(--accent, #113939);
            color: #ffffff;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 0.85rem;
            font-weight: 600;
            flex-shrink: 0;
        }
        .dp-featured-author-name {
            display: block;
            font-size: 0.92rem;
            font-weight: 600;
            color: var(--text, #1a1a1a);
            line-height: 1.3;
        }
        .dp-featured-author-tag {
            display: block;
            font-size: 0.78rem;
            color: var(--text-muted, #6b6b6b);
            line-height: 1.35;
        }
        .dp-featured-links {
            display: inline-flex;
            align-items: center;
            gap: 18px;
            flex-wrap: wrap;
        }
        .dp-featured-link {
            font-size: 0.78rem;
            font-weight: 600;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            color: var(--accent, #113939);
            text-decoration: none;
            border-bottom: 1px solid transparent;
            padding-bottom: 2px;
            transition: border-color 180ms ease;
        }
        .dp-featured-link:hover {
            border-bottom-color: var(--accent, #113939);
        }
        .dp-featured-gallery {
            display: grid;
            gap: 10px;
            animation: dpFeaturedFade 360ms ease;
        }
        .dp-featured-gallery[data-count="1"] {
            grid-template-columns: 1fr;
        }
        .dp-featured-gallery[data-count="2"] {
            grid-template-columns: 1fr 1fr;
        }
        .dp-featured-gallery[data-count="3"] {
            grid-template-columns: 1.15fr 0.85fr;
            grid-template-rows: 1fr 1fr;
        }
        .dp-featured-gallery[data-count="3"] .dp-featured-photo:first-child {
            grid-row: 1 / span 2;
        }
        .dp-featured-gallery[data-count="4"] {
            grid-template-columns: 1fr 1fr;
        }
        .dp-featured-photo {
            display: block;
            padding: 0;
            margin: 0;
            border: 1px solid var(--border, #e8e8e8);
            border-radius: var(--radius, 2px);
            background: #f2f2ef;
            overflow: hidden;
            cursor: zoom-in;
            position: relative;
            aspect-ratio: 4 / 5;
        }
        .dp-featured-gallery[data-count="1"] .dp-featured-photo {
            aspect-ratio: 4 / 3;
            max-height: 390px;
            width: 100%;
        }
        .dp-featured-gallery[data-count="3"] .dp-featured-photo:not(:first-child),
        .dp-featured-gallery[data-count="4"] .dp-featured-photo {
            aspect-ratio: 4 / 3;
        }
        .dp-featured-gallery[data-count="3"] .dp-featured-photo:first-child {
            aspect-ratio: auto;
            height: 100%;
            min-height: 260px;
        }
        .dp-featured-photo img {
            width: 100%;
            height: 100%;
            display: block;
            object-fit: cover;
            transition: transform 420ms var(--ease, cubic-bezier(0.2, 0.7, 0.2, 1));
        }
        .dp-featured-photo:hover img {
            transform: scale(1.035);
        }
        .dp-featured-photo:focus-visible {
            outline: 2px solid var(--accent, #113939);
            outline-offset: 2px;
        }
        .dp-featured-dots {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            margin-top: 22px;
        }
        .dp-featured-dot {
            width: 18px;
            height: 2px;
            padding: 0;
            border: 0;
            background: #d5d2ca;
            cursor: pointer;
            transition: width 220ms ease, background 220ms ease;
        }
        .dp-featured-dot.is-active {
            width: 34px;
            background: var(--accent, #113939);
        }

        /* Review card photo strip (used on Home, Services, and TFP cards) */
        .dp-rev-photos-strip {
            display: grid;
            gap: 6px;
            margin: 12px 0 4px;
        }
        .dp-rev-photos-strip[data-count="1"] {
            grid-template-columns: 1fr;
        }
        .dp-rev-photos-strip[data-count="2"] {
            grid-template-columns: repeat(2, 1fr);
        }
        .dp-rev-photos-strip[data-count="3"] {
            grid-template-columns: repeat(3, 1fr);
        }
        .dp-rev-photos-strip[data-count="4"] {
            grid-template-columns: repeat(4, 1fr);
        }
        .dp-rev-photo-btn {
            display: block;
            padding: 0;
            margin: 0;
            border: 1px solid var(--border, #e8e8e8);
            border-radius: var(--radius, 2px);
            overflow: hidden;
            background: #f2f2ef;
            aspect-ratio: 4 / 3;
            cursor: zoom-in;
        }
        .dp-rev-photos-strip[data-count="1"] .dp-rev-photo-btn {
            aspect-ratio: 16 / 10;
            max-height: 220px;
            width: 100%;
        }
        .dp-rev-photo-btn img {
            width: 100%;
            height: 100%;
            display: block;
            object-fit: cover;
            transition: transform 320ms ease;
        }
        .dp-rev-photo-btn:hover img {
            transform: scale(1.04);
        }
        .dp-rev-photo-btn:focus-visible {
            outline: 2px solid var(--accent, #113939);
            outline-offset: 2px;
        }

        /* Lightbox overlay */
        .dp-rev-lightbox {
            position: fixed;
            inset: 0;
            z-index: 9999;
            background: rgba(14, 18, 18, 0.92);
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 24px;
            opacity: 0;
            pointer-events: none;
            transition: opacity 200ms ease;
        }
        .dp-rev-lightbox.is-open {
            opacity: 1;
            pointer-events: auto;
        }
        .dp-rev-lightbox-inner {
            position: relative;
            max-width: min(92vw, 1080px);
            max-height: 88vh;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 12px;
        }
        .dp-rev-lightbox-img {
            max-width: 100%;
            max-height: 78vh;
            object-fit: contain;
            border: 1px solid rgba(255, 255, 255, 0.16);
            border-radius: 2px;
            background: #111;
        }
        .dp-rev-lightbox-caption {
            color: rgba(255, 255, 255, 0.85);
            font-size: 0.85rem;
            text-align: center;
            letter-spacing: 0.02em;
        }
        .dp-rev-lightbox-close,
        .dp-rev-lightbox-prev,
        .dp-rev-lightbox-next {
            position: fixed;
            background: rgba(255, 255, 255, 0.08);
            border: 1px solid rgba(255, 255, 255, 0.25);
            color: #ffffff;
            width: 42px;
            height: 42px;
            border-radius: 2px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: background 180ms ease;
        }
        .dp-rev-lightbox-close:hover,
        .dp-rev-lightbox-prev:hover,
        .dp-rev-lightbox-next:hover {
            background: rgba(255, 255, 255, 0.2);
        }
        .dp-rev-lightbox-close {
            top: 20px;
            right: 20px;
        }
        .dp-rev-lightbox-prev {
            left: 18px;
            top: 50%;
            transform: translateY(-50%);
        }
        .dp-rev-lightbox-next {
            right: 18px;
            top: 50%;
            transform: translateY(-50%);
        }
        @media (max-width: 820px) {
            .dp-featured-stage {
                grid-template-columns: 1fr;
                gap: 22px;
            }
            .dp-featured-gallery[data-count="3"] .dp-featured-photo:first-child {
                min-height: 200px;
            }
            .dp-featured-head {
                flex-wrap: wrap;
                gap: 10px;
            }
            .dp-rev-photos-strip[data-count="4"] {
                grid-template-columns: repeat(2, 1fr);
            }
            .dp-rev-lightbox-prev { left: 8px; }
            .dp-rev-lightbox-next { right: 8px; }
        }
    `;
    document.head.appendChild(style);
}

// Accessible lightbox state
let lightboxState = { photos: [], index: 0, caption: '' };
let lightboxEl = null;

function ensureLightbox(copy) {
    if (lightboxEl) return lightboxEl;
    const el = document.createElement('div');
    el.className = 'dp-rev-lightbox';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', copy.photoAlt);
    el.innerHTML = `
        <button type="button" class="dp-rev-lightbox-close" aria-label="${escapeReviewText(copy.close)}">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
        <button type="button" class="dp-rev-lightbox-prev" aria-label="${escapeReviewText(copy.photoPrev)}">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        </button>
        <div class="dp-rev-lightbox-inner">
            <img class="dp-rev-lightbox-img" alt="${escapeReviewText(copy.photoAlt)}">
            <div class="dp-rev-lightbox-caption"></div>
        </div>
        <button type="button" class="dp-rev-lightbox-next" aria-label="${escapeReviewText(copy.photoNext)}">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
        </button>
    `;
    document.body.appendChild(el);

    const close = () => {
        el.classList.remove('is-open');
        document.body.style.overflow = '';
    };
    const step = (delta) => {
        if (lightboxState.photos.length <= 1) return;
        lightboxState.index = (lightboxState.index + delta + lightboxState.photos.length) % lightboxState.photos.length;
        renderLightboxContent();
    };

    el.querySelector('.dp-rev-lightbox-close').addEventListener('click', close);
    el.querySelector('.dp-rev-lightbox-prev').addEventListener('click', () => step(-1));
    el.querySelector('.dp-rev-lightbox-next').addEventListener('click', () => step(1));
    el.addEventListener('click', (e) => {
        if (e.target === el) close();
    });
    document.addEventListener('keydown', (e) => {
        if (!el.classList.contains('is-open')) return;
        if (e.key === 'Escape') close();
        if (e.key === 'ArrowLeft') step(-1);
        if (e.key === 'ArrowRight') step(1);
    });

    lightboxEl = el;
    return el;
}

function renderLightboxContent() {
    if (!lightboxEl) return;
    const img = lightboxEl.querySelector('.dp-rev-lightbox-img');
    const cap = lightboxEl.querySelector('.dp-rev-lightbox-caption');
    const prevBtn = lightboxEl.querySelector('.dp-rev-lightbox-prev');
    const nextBtn = lightboxEl.querySelector('.dp-rev-lightbox-next');
    const url = lightboxState.photos[lightboxState.index] || '';
    img.src = url;
    const multi = lightboxState.photos.length > 1;
    prevBtn.style.display = multi ? 'inline-flex' : 'none';
    nextBtn.style.display = multi ? 'inline-flex' : 'none';
    const counter = multi ? ` (${lightboxState.index + 1} / ${lightboxState.photos.length})` : '';
    cap.textContent = `${lightboxState.caption}${counter}`;
}

function openLightbox(photos, index, caption, copy) {
    if (!photos.length) return;
    lightboxState = { photos, index: Math.max(0, Math.min(index, photos.length - 1)), caption: caption || '' };
    const el = ensureLightbox(copy);
    renderLightboxContent();
    el.classList.add('is-open');
    document.body.style.overflow = 'hidden';
}

function starsSvgMarkup(count) {
    const filledCount = Math.max(1, Math.min(5, parseInt(count, 10) || 5));
    return Array.from({ length: 5 }, (_, i) => {
        const cls = i < filledCount ? '' : 'is-empty';
        return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;
    }).join('');
}

function initShowcase() {
    const lang = detectLang();
    const copy = LOCALE_COPY[lang] || LOCALE_COPY.lt;
    injectStyles();

    const isHome = Boolean(document.getElementById('home-reviews-container'));
    const isServices = Boolean(document.getElementById('reviews-grid'));
    const isTfp = Boolean(document.getElementById('tfp-reviews-grid'));

    if (!isHome && !isServices && !isTfp) return;

    let reviews = [];
    let visibleFlag = true;
    let snapshotReceived = false;
    let activeSlide = 0;
    let featuredEl = null;

    function getFeaturedHost() {
        if (!isHome) return null;
        const existing = document.getElementById('featured-reviews-top');
        if (existing) return existing;
        const section = document.createElement('section');
        section.id = 'featured-reviews-top';
        section.className = 'dp-featured-reviews';
        section.setAttribute('aria-label', copy.kicker);
        section.hidden = true;

        const targetAnchor = document.getElementById('collab-spotlight') || document.getElementById('services-overview');
        if (targetAnchor && targetAnchor.parentNode) {
            targetAnchor.parentNode.insertBefore(section, targetAnchor);
        } else {
            const main = document.querySelector('main.container') || document.querySelector('main');
            if (!main) return null;
            main.prepend(section);
        }
        return section;
    }

    function renderFeaturedTop() {
        if (!isHome) return;
        featuredEl = featuredEl || getFeaturedHost();
        if (!featuredEl) return;

        const featuredList = reviews
            .filter(r => r && r.visible === true && r.featured === true)
            .sort((a, b) => {
                const ao = typeof a.featuredOrder === 'number' ? a.featuredOrder : 999;
                const bo = typeof b.featuredOrder === 'number' ? b.featuredOrder : 999;
                if (ao !== bo) return ao - bo;
                return String(b.date || '').localeCompare(String(a.date || ''));
            });

        if (!visibleFlag || featuredList.length === 0) {
            featuredEl.hidden = true;
            featuredEl.innerHTML = '';
            return;
        }

        if (activeSlide >= featuredList.length) activeSlide = 0;
        const rev = featuredList[activeSlide];
        const photos = getPhotos(rev);
        const multi = featuredList.length > 1;
        const stars = Math.max(1, Math.min(5, parseInt(rev.rating, 10) || 5));
        const name = String(rev.clientName || '').trim() || 'DP';
        const initial = name.charAt(0).toUpperCase();
        const typeLabel = rev.type === 'tfp' ? copy.tfp : copy.service;
        const tag = String(rev.sessionTag || '').trim();
        const date = String(rev.date || '').trim();
        const subMeta = [tag || typeLabel, date].filter(Boolean).join(' · ');
        const safeLink = safeReviewLink(rev.reviewLink);
        const comment = String(rev.comment || rev.reviewText || '').trim();

        const controlsHtml = multi ? `
            <div class="dp-featured-controls">
                <button type="button" class="dp-featured-nav-btn" data-feat-prev aria-label="${escapeReviewText(copy.prev)}">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
                </button>
                <span class="dp-featured-counter">${String(activeSlide + 1).padStart(2, '0')} / ${String(featuredList.length).padStart(2, '0')}</span>
                <button type="button" class="dp-featured-nav-btn" data-feat-next aria-label="${escapeReviewText(copy.next)}">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                </button>
            </div>
        ` : '';

        const galleryHtml = photos.length ? `
            <div class="dp-featured-gallery" data-count="${photos.length}">
                ${photos.map((url, idx) => `
                    <button type="button" class="dp-featured-photo" data-feat-photo="${idx}" aria-label="${escapeReviewText(copy.openPhoto)} ${idx + 1}">
                        <img src="${escapeReviewText(url)}" alt="${escapeReviewText(copy.photoAlt)} — ${escapeReviewText(name)}" loading="lazy">
                    </button>
                `).join('')}
            </div>
        ` : '';

        const dotsHtml = multi ? `
            <div class="dp-featured-dots" role="tablist" aria-label="${escapeReviewText(copy.kicker)}">
                ${featuredList.map((_, idx) => `
                    <button type="button" class="dp-featured-dot ${idx === activeSlide ? 'is-active' : ''}" data-feat-dot="${idx}" aria-label="${idx + 1}"></button>
                `).join('')}
            </div>
        ` : '';

        featuredEl.hidden = false;
        featuredEl.innerHTML = `
            <div class="dp-featured-head">
                <span class="dp-featured-kicker">${escapeReviewText(copy.kicker)}</span>
                ${controlsHtml}
            </div>
            <div class="dp-featured-stage ${photos.length ? '' : 'dp-featured-stage--solo'}">
                <div class="dp-featured-copy">
                    <div class="dp-featured-meta">
                        <span class="dp-featured-stars" aria-label="${escapeReviewText(copy.starsLabel(stars))}">${starsSvgMarkup(stars)}</span>
                        <span class="dp-featured-type">${escapeReviewText(typeLabel)}</span>
                    </div>
                    <blockquote class="dp-featured-quote">„${escapeReviewText(comment)}“</blockquote>
                    <div class="dp-featured-footer">
                        <div class="dp-featured-author">
                            <div class="dp-featured-avatar" aria-hidden="true">${escapeReviewText(initial)}</div>
                            <div>
                                <span class="dp-featured-author-name">${escapeReviewText(name)}</span>
                                <span class="dp-featured-author-tag">${escapeReviewText(subMeta)}</span>
                            </div>
                        </div>
                        <div class="dp-featured-links">
                            ${safeLink ? `<a href="${escapeReviewText(safeLink)}" target="_blank" rel="noopener noreferrer" class="dp-featured-link">${escapeReviewText(copy.profileLink)} &rarr;</a>` : ''}
                            <a href="#reviews" class="dp-featured-link">${escapeReviewText(copy.allReviews)} &rarr;</a>
                        </div>
                    </div>
                </div>
                ${galleryHtml}
            </div>
            ${dotsHtml}
        `;

        featuredEl.querySelector('[data-feat-prev]')?.addEventListener('click', () => {
            activeSlide = (activeSlide - 1 + featuredList.length) % featuredList.length;
            renderFeaturedTop();
        });
        featuredEl.querySelector('[data-feat-next]')?.addEventListener('click', () => {
            activeSlide = (activeSlide + 1) % featuredList.length;
            renderFeaturedTop();
        });
        featuredEl.querySelectorAll('[data-feat-dot]').forEach(dot => {
            dot.addEventListener('click', () => {
                activeSlide = parseInt(dot.getAttribute('data-feat-dot'), 10) || 0;
                renderFeaturedTop();
            });
        });
        featuredEl.querySelectorAll('[data-feat-photo]').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.getAttribute('data-feat-photo'), 10) || 0;
                openLightbox(photos, idx, `${name} · ${subMeta}`, copy);
            });
        });
    }

    function enhanceReviewCards() {
        const cards = document.querySelectorAll('.review-card');
        if (!cards.length) return;

        // Build lookup map of visible reviews that have photos
        const withPhotos = reviews
            .filter(r => r && r.visible === true && getPhotos(r).length > 0)
            .map(r => ({
                rev: r,
                photos: getPhotos(r),
                normName: normalizeMatchText(r.clientName),
                normComment: normalizeMatchText(r.comment || r.reviewText || '').slice(0, 60)
            }));

        cards.forEach(card => {
            const existingStrip = card.querySelector('.dp-rev-photos-strip');
            const nameEl = card.querySelector('.review-author-name');
            const textEl = card.querySelector('.review-text');
            if (!nameEl || !textEl) return;

            const cardName = normalizeMatchText(nameEl.textContent);
            const cardComment = normalizeMatchText(textEl.textContent).slice(0, 60);

            const match = withPhotos.find(item =>
                item.normName && item.normName === cardName &&
                (!item.normComment || cardComment.includes(item.normComment.slice(0, 32)))
            );

            if (!match) {
                if (existingStrip) existingStrip.remove();
                return;
            }

            const sig = match.photos.join('|');
            if (existingStrip && existingStrip.dataset.photoSig === sig) return;
            if (existingStrip) existingStrip.remove();

            const strip = document.createElement('div');
            strip.className = 'dp-rev-photos-strip';
            strip.dataset.count = String(match.photos.length);
            strip.dataset.photoSig = sig;
            strip.innerHTML = match.photos.map((url, idx) => `
                <button type="button" class="dp-rev-photo-btn" data-idx="${idx}" aria-label="${escapeReviewText(copy.openPhoto)} ${idx + 1}">
                    <img src="${escapeReviewText(url)}" alt="${escapeReviewText(copy.photoAlt)} — ${escapeReviewText(match.rev.clientName || '')}" loading="lazy">
                </button>
            `).join('');

            strip.querySelectorAll('.dp-rev-photo-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const idx = parseInt(btn.getAttribute('data-idx'), 10) || 0;
                    const label = [match.rev.clientName || '', match.rev.sessionTag || ''].filter(Boolean).join(' · ');
                    openLightbox(match.photos, idx, label, copy);
                });
            });

            const authorBlock = card.querySelector('.review-author-block');
            if (authorBlock && authorBlock.parentNode === card) {
                card.insertBefore(strip, authorBlock);
            } else {
                card.appendChild(strip);
            }
        });
    }

    // Observe dynamic card renders from existing inline scripts
    const observeRoots = [
        document.getElementById('home-reviews-container'),
        document.getElementById('reviews-grid'),
        document.getElementById('tfp-reviews-grid')
    ].filter(Boolean);

    let enhanceQueued = false;
    const scheduleEnhance = () => {
        if (enhanceQueued) return;
        enhanceQueued = true;
        requestAnimationFrame(() => {
            enhanceQueued = false;
            enhanceReviewCards();
        });
    };

    const observer = new MutationObserver(scheduleEnhance);
    observeRoots.forEach(root => observer.observe(root, { childList: true, subtree: true }));

    // Visibility sync
    const visScope = isServices ? 'service' : (isTfp ? 'tfp' : undefined);
    subscribeReviewsVisibility((visible) => {
        visibleFlag = visible !== false;
        renderFeaturedTop();
        scheduleEnhance();
    }, visScope);

    // Fallback initial API fetch
    fetchReviewsList().then(list => {
        if (!snapshotReceived && Array.isArray(list)) {
            reviews = list.filter(r => r && r.visible === true);
            renderFeaturedTop();
            scheduleEnhance();
        }
    }).catch(() => {});

    // Real-time Firestore listener (bounded with limit)
    try {
        const q = query(collection(db, 'reviews'), where('visible', '==', true), limit(40));
        onSnapshot(q, (snapshot) => {
            snapshotReceived = true;
            const loaded = [];
            snapshot.forEach(docSnap => loaded.push({ id: docSnap.id, ...docSnap.data() }));
            reviews = loaded;
            renderFeaturedTop();
            scheduleEnhance();
        }, (err) => {
            console.warn('Reviews showcase listener fallback:', err);
        });
    } catch (err) {
        console.warn('Reviews showcase init error:', err);
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initShowcase, { once: true });
} else {
    initShowcase();
}
