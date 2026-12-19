// Personalized editorial reviews carousel (top of homepage), card decluttering, photo galleries & lightbox.
// Supports LT, EN, PL, RU, KR with real-time Firestore sync + API fallback.

import { db } from '/firebase-config.js';
import { collection, query, where, limit, onSnapshot } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { subscribeReviewsVisibility, fetchReviewsList } from '/reviews-manager.js';
import { escapeReviewText, safeReviewLink } from '/review-render-utils.js';

const AUTOPLAY_MS = 6500;
const QUOTE_PREVIEW_LIMIT = 260;

const LOCALE_COPY = {
    lt: {
        sectionTitle: 'Klientų atsiliepimai',
        filterAll: 'Visi',
        filterService: 'Paslaugos',
        filterTfp: 'TFP',
        service: 'Mokama paslauga',
        tfp: 'TFP projektas',
        allReviews: 'Visi atsiliepimai',
        profileLink: 'Profilis',
        readMore: 'Skaityti daugiau',
        readLess: 'Suskleisti',
        prev: 'Ankstesnis atsiliepimas',
        next: 'Kitas atsiliepimas',
        close: 'Uždaryti',
        photoPrev: 'Ankstesnė nuotrauka',
        photoNext: 'Kita nuotrauka',
        photoAlt: 'Atsiliepimo nuotrauka',
        starsLabel: (n) => `${n} iš 5 žvaigždučių`,
        openPhoto: 'Atidaryti nuotrauką',
        intlLocale: 'lt-LT'
    },
    en: {
        sectionTitle: 'Client reviews',
        filterAll: 'All',
        filterService: 'Services',
        filterTfp: 'TFP',
        service: 'Paid service',
        tfp: 'TFP project',
        allReviews: 'All reviews',
        profileLink: 'Profile',
        readMore: 'Read more',
        readLess: 'Show less',
        prev: 'Previous review',
        next: 'Next review',
        close: 'Close',
        photoPrev: 'Previous photo',
        photoNext: 'Next photo',
        photoAlt: 'Review photo',
        starsLabel: (n) => `${n} out of 5 stars`,
        openPhoto: 'Open photo',
        intlLocale: 'en-GB'
    },
    pl: {
        sectionTitle: 'Opinie klientów',
        filterAll: 'Wszystkie',
        filterService: 'Usługi',
        filterTfp: 'TFP',
        service: 'Usługa płatna',
        tfp: 'Projekt TFP',
        allReviews: 'Wszystkie opinie',
        profileLink: 'Profil',
        readMore: 'Czytaj więcej',
        readLess: 'Zwiń',
        prev: 'Poprzednia opinia',
        next: 'Następna opinia',
        close: 'Zamknij',
        photoPrev: 'Poprzednie zdjęcie',
        photoNext: 'Następne zdjęcie',
        photoAlt: 'Zdjęcie z opinii',
        starsLabel: (n) => `${n} z 5 gwiazdek`,
        openPhoto: 'Otwórz zdjęcie',
        intlLocale: 'pl-PL'
    },
    ru: {
        sectionTitle: 'Отзывы клиентов',
        filterAll: 'Все',
        filterService: 'Услуги',
        filterTfp: 'TFP',
        service: 'Платная услуга',
        tfp: 'TFP проект',
        allReviews: 'Все отзывы',
        profileLink: 'Профиль',
        readMore: 'Читать далее',
        readLess: 'Свернуть',
        prev: 'Предыдущий отзыв',
        next: 'Следующий отзыв',
        close: 'Закрыть',
        photoPrev: 'Предыдущее фото',
        photoNext: 'Следующее фото',
        photoAlt: 'Фотография к отзыву',
        starsLabel: (n) => `${n} из 5 звёзд`,
        openPhoto: 'Открыть фото',
        intlLocale: 'ru-RU'
    },
    kr: {
        sectionTitle: '고객 후기',
        filterAll: '전체',
        filterService: '유료 촬영',
        filterTfp: 'TFP',
        service: '유료 촬영',
        tfp: 'TFP 프로젝트',
        allReviews: '전체 후기',
        profileLink: '프로필',
        readMore: '더 보기',
        readLess: '접기',
        prev: '이전 후기',
        next: '다음 후기',
        close: '닫기',
        photoPrev: '이전 사진',
        photoNext: '다음 사진',
        photoAlt: '후기 사진',
        starsLabel: (n) => `5점 만점에 ${n}점`,
        openPhoto: '사진 크게 보기',
        intlLocale: 'ko-KR'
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

function isRedundantTag(tag, type) {
    const norm = normalizeMatchText(tag);
    if (!norm || norm === '-') return true;
    const generic = new Set([
        'tfp', 'tfp projektas', 'tfp fotosesija', 'tfp project', 'tfp session',
        'projekt tfp', 'sesja tfp', 'tfp проект', 'tfp фотосессия', 'tfp 프로젝트',
        'mokama paslauga', 'individuali fotosesija', 'fotosesija', 'paid service',
        'usługa płatna', 'платная услуга', '유료 촬영'
    ]);
    if (generic.has(norm)) return true;
    if (type === 'tfp' && norm.startsWith('tfp') && norm.length < 18) return true;
    return false;
}

function formatShortDate(rawDate, intlLocale) {
    const str = String(rawDate || '').trim();
    if (!str) return '';
    const m = str.match(/^(\d{4})-(\d{2})(?:-\d{2})?$/);
    if (!m) return str;
    try {
        const dt = new Date(Number(m[1]), Number(m[2]) - 1, 1);
        return new Intl.DateTimeFormat(intlLocale, { year: 'numeric', month: 'short' }).format(dt);
    } catch {
        return `${m[1]}-${m[2]}`;
    }
}

function getReviewTimestamp(rev) {
    if (rev?.createdAt?.toDate) return rev.createdAt.toDate().getTime();
    const t = Date.parse(rev?.createdAt || rev?.date || '');
    return Number.isFinite(t) ? t : 0;
}

function sortCurated(list) {
    return [...list].sort((a, b) => {
        const aFeat = a.featured === true ? 1 : 0;
        const bFeat = b.featured === true ? 1 : 0;
        if (aFeat !== bFeat) return bFeat - aFeat;
        const ao = typeof a.featuredOrder === 'number' ? a.featuredOrder : 999;
        const bo = typeof b.featuredOrder === 'number' ? b.featuredOrder : 999;
        if (ao !== bo) return ao - bo;
        const aPhoto = getPhotos(a).length > 0 ? 1 : 0;
        const bPhoto = getPhotos(b).length > 0 ? 1 : 0;
        if (aPhoto !== bPhoto) return bPhoto - aPhoto;
        const aRate = parseInt(a.rating, 10) || 5;
        const bRate = parseInt(b.rating, 10) || 5;
        if (aRate !== bRate) return bRate - aRate;
        return getReviewTimestamp(b) - getReviewTimestamp(a);
    });
}

function injectStyles() {
    if (document.getElementById('dp-reviews-showcase-styles')) return;
    const style = document.createElement('style');
    style.id = 'dp-reviews-showcase-styles';
    style.textContent = `
        .dp-rev-carousel {
            position: relative;
            margin: clamp(24px, 4vw, 44px) 0 clamp(28px, 4.5vw, 52px);
            background: var(--bg-soft, #fafaf8);
            border: 1px solid var(--border, #e8e8e8);
            border-radius: var(--radius, 2px);
            overflow: hidden;
        }
        .dp-rev-carousel[hidden] {
            display: none !important;
        }
        .dp-rev-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 12px 20px;
            padding: 14px clamp(20px, 3.5vw, 36px);
            border-bottom: 1px solid var(--border, #e8e8e8);
            background: var(--bg, #ffffff);
        }
        .dp-rev-bar-left {
            display: flex;
            align-items: center;
            gap: 14px;
            flex-wrap: wrap;
            min-width: 0;
        }
        .dp-rev-title {
            font-size: 0.92rem;
            font-weight: 600;
            color: var(--text, #1a1a1a);
            letter-spacing: -0.01em;
            white-space: nowrap;
        }
        .dp-rev-summary {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            font-size: 0.82rem;
            color: var(--text-muted, #6b6b6b);
            font-variant-numeric: tabular-nums;
            white-space: nowrap;
        }
        .dp-rev-summary svg {
            width: 13px;
            height: 13px;
            color: var(--accent, #113939);
            fill: currentColor;
        }
        .dp-rev-bar-right {
            display: flex;
            align-items: center;
            gap: 12px;
            flex-wrap: wrap;
        }
        .dp-rev-tabs {
            display: inline-flex;
            align-items: center;
            padding: 2px;
            background: #f1f2f0;
            border-radius: 2px;
            gap: 2px;
        }
        .dp-rev-tab {
            border: 0;
            background: transparent;
            color: var(--text-muted, #6b6b6b);
            font-size: 0.78rem;
            font-weight: 500;
            padding: 5px 11px;
            border-radius: 2px;
            cursor: pointer;
            white-space: nowrap;
            transition: background 160ms ease, color 160ms ease;
        }
        .dp-rev-tab:hover {
            color: var(--text, #1a1a1a);
        }
        .dp-rev-tab.is-active {
            background: #ffffff;
            color: var(--accent, #113939);
            font-weight: 600;
        }
        .dp-rev-tab:focus-visible,
        .dp-rev-arrow:focus-visible,
        .dp-rev-dot:focus-visible,
        .dp-rev-expand:focus-visible,
        .dp-rev-photo-tile:focus-visible,
        .dp-rev-photo-btn:focus-visible {
            outline: 2px solid var(--accent, #113939);
            outline-offset: 2px;
        }
        .dp-rev-arrows {
            display: inline-flex;
            align-items: center;
            gap: 6px;
        }
        .dp-rev-arrow {
            width: 34px;
            height: 34px;
            border: 1px solid var(--border, #e8e8e8);
            border-radius: 2px;
            background: var(--bg, #ffffff);
            color: var(--text, #1a1a1a);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: border-color 160ms ease, background 160ms ease, color 160ms ease;
        }
        .dp-rev-arrow:hover {
            border-color: var(--accent, #113939);
            background: var(--accent, #113939);
            color: #ffffff;
        }
        .dp-rev-viewport {
            overflow: hidden;
            touch-action: pan-y;
            cursor: default;
        }
        .dp-rev-viewport.is-draggable {
            cursor: grab;
        }
        .dp-rev-viewport.is-dragging {
            cursor: grabbing;
            user-select: none;
        }
        .dp-rev-track {
            display: flex;
            align-items: stretch;
            will-change: transform;
            transition: transform 520ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .dp-rev-track.is-dragging {
            transition: none;
        }
        .dp-rev-slide {
            flex: 0 0 100%;
            min-width: 100%;
            box-sizing: border-box;
            padding: clamp(22px, 3.8vw, 40px) clamp(20px, 3.5vw, 36px);
            display: grid;
            grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
            gap: clamp(20px, 3.6vw, 44px);
            align-items: center;
        }
        .dp-rev-slide--solo {
            grid-template-columns: minmax(0, 1fr);
            text-align: center;
        }
        .dp-rev-slide--solo .dp-rev-slide-copy {
            max-width: 780px;
            margin: 0 auto;
            align-items: center;
        }
        .dp-rev-slide--solo .dp-rev-slide-meta,
        .dp-rev-slide--solo .dp-rev-slide-foot,
        .dp-rev-slide--solo .dp-rev-author {
            justify-content: center;
        }
        .dp-rev-slide-copy {
            display: flex;
            flex-direction: column;
            gap: 16px;
            min-width: 0;
        }
        .dp-rev-slide-meta {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 8px 12px;
            font-size: 0.8rem;
            color: var(--text-muted, #6b6b6b);
        }
        .dp-rev-stars {
            display: inline-flex;
            align-items: center;
            gap: 2px;
            color: var(--accent, #113939);
        }
        .dp-rev-stars svg {
            width: 14px;
            height: 14px;
            fill: currentColor;
            stroke: currentColor;
            stroke-width: 1;
        }
        .dp-rev-stars svg.is-empty {
            fill: none;
            opacity: 0.3;
        }
        .dp-rev-quote-wrap {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        .dp-rev-quote {
            margin: 0;
            font-family: var(--font-serif, "Cormorant Garamond", Georgia, serif);
            font-size: clamp(1.32rem, 2.25vw, 1.92rem);
            line-height: 1.4;
            font-weight: 500;
            color: var(--text, #1a1a1a);
            overflow-wrap: anywhere;
        }
        .dp-rev-expand {
            align-self: flex-start;
            border: 0;
            background: transparent;
            padding: 0;
            font-size: 0.8rem;
            font-weight: 600;
            color: var(--accent, #113939);
            cursor: pointer;
            text-decoration: underline;
            text-underline-offset: 3px;
        }
        .dp-rev-slide--solo .dp-rev-expand {
            align-self: center;
        }
        .dp-rev-slide-foot {
            display: flex;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            gap: 12px 20px;
            padding-top: 14px;
            border-top: 1px solid var(--border, #e8e8e8);
            width: 100%;
        }
        .dp-rev-author {
            display: flex;
            align-items: center;
            gap: 11px;
        }
        .dp-rev-avatar {
            width: 36px;
            height: 36px;
            border-radius: 2px;
            background: var(--accent, #113939);
            color: #ffffff;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 0.82rem;
            font-weight: 600;
            flex-shrink: 0;
        }
        .dp-rev-author-name {
            display: block;
            font-size: 0.9rem;
            font-weight: 600;
            color: var(--text, #1a1a1a);
            line-height: 1.25;
        }
        .dp-rev-author-sub {
            display: block;
            font-size: 0.78rem;
            color: var(--text-muted, #6b6b6b);
            line-height: 1.3;
        }
        .dp-rev-links {
            display: inline-flex;
            align-items: center;
            gap: 16px;
        }
        .dp-rev-link {
            font-size: 0.8rem;
            font-weight: 500;
            color: var(--accent, #113939);
            text-decoration: none;
            border-bottom: 1px solid transparent;
            padding-bottom: 1px;
            white-space: nowrap;
            transition: border-color 160ms ease;
        }
        .dp-rev-link:hover {
            border-bottom-color: var(--accent, #113939);
        }
        .dp-rev-gallery {
            display: grid;
            gap: 8px;
        }
        .dp-rev-gallery[data-count="1"] {
            grid-template-columns: 1fr;
        }
        .dp-rev-gallery[data-count="2"] {
            grid-template-columns: 1fr 1fr;
        }
        .dp-rev-gallery[data-count="3"] {
            grid-template-columns: 1.15fr 0.85fr;
            grid-template-rows: 1fr 1fr;
        }
        .dp-rev-gallery[data-count="3"] .dp-rev-photo-tile:first-child {
            grid-row: 1 / span 2;
        }
        .dp-rev-gallery[data-count="4"] {
            grid-template-columns: 1fr 1fr;
        }
        .dp-rev-photo-tile {
            display: block;
            padding: 0;
            margin: 0;
            border: 1px solid var(--border, #e8e8e8);
            border-radius: 2px;
            background: #efefeb;
            overflow: hidden;
            cursor: zoom-in;
            aspect-ratio: 4 / 5;
        }
        .dp-rev-gallery[data-count="1"] .dp-rev-photo-tile {
            aspect-ratio: 4 / 3;
            max-height: 320px;
            width: 100%;
        }
        .dp-rev-gallery[data-count="3"] .dp-rev-photo-tile:not(:first-child),
        .dp-rev-gallery[data-count="4"] .dp-rev-photo-tile {
            aspect-ratio: 4 / 3;
        }
        .dp-rev-gallery[data-count="3"] .dp-rev-photo-tile:first-child {
            aspect-ratio: auto;
            height: 100%;
            min-height: 220px;
        }
        .dp-rev-photo-tile img {
            width: 100%;
            height: 100%;
            display: block;
            object-fit: cover;
            transition: transform 360ms ease;
        }
        .dp-rev-photo-tile:hover img {
            transform: scale(1.035);
        }
        .dp-rev-footer-nav {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            padding: 0 clamp(20px, 3.5vw, 36px) 16px;
        }
        .dp-rev-dots {
            display: inline-flex;
            align-items: center;
            gap: 7px;
        }
        .dp-rev-dot {
            width: 16px;
            height: 2px;
            padding: 0;
            border: 0;
            background: #d5d2ca;
            cursor: pointer;
            transition: width 220ms ease, background 220ms ease;
        }
        .dp-rev-dot.is-active {
            width: 30px;
            background: var(--accent, #113939);
        }
        .dp-rev-progress {
            height: 2px;
            width: 100%;
            background: rgba(17, 57, 57, 0.08);
            overflow: hidden;
        }
        .dp-rev-progress-fill {
            height: 100%;
            width: 100%;
            background: var(--accent, #113939);
            transform-origin: left center;
            transform: scaleX(0);
        }
        @keyframes dpRevProgress {
            from { transform: scaleX(0); }
            to { transform: scaleX(1); }
        }
        .dp-rev-progress-fill.is-running {
            animation: dpRevProgress ${AUTOPLAY_MS}ms linear forwards;
        }
        .dp-rev-progress-fill.is-paused {
            animation-play-state: paused;
        }

        /* Review card photo strip (Home, Services, TFP cards) */
        .dp-rev-photos-strip {
            display: grid;
            gap: 6px;
            margin: 10px 0 2px;
        }
        .dp-rev-photos-strip[data-count="1"] { grid-template-columns: 1fr; }
        .dp-rev-photos-strip[data-count="2"] { grid-template-columns: repeat(2, 1fr); }
        .dp-rev-photos-strip[data-count="3"] { grid-template-columns: repeat(3, 1fr); }
        .dp-rev-photos-strip[data-count="4"] { grid-template-columns: repeat(4, 1fr); }
        .dp-rev-photo-btn {
            display: block;
            padding: 0;
            margin: 0;
            border: 1px solid var(--border, #e8e8e8);
            border-radius: 2px;
            overflow: hidden;
            background: #efefeb;
            aspect-ratio: 4 / 3;
            cursor: zoom-in;
        }
        .dp-rev-photos-strip[data-count="1"] .dp-rev-photo-btn {
            aspect-ratio: 16 / 10;
            max-height: 200px;
            width: 100%;
        }
        .dp-rev-photo-btn img {
            width: 100%;
            height: 100%;
            display: block;
            object-fit: cover;
            transition: transform 280ms ease;
        }
        .dp-rev-photo-btn:hover img {
            transform: scale(1.04);
        }

        /* Hide redundant duplicate session note injected by existing inline scripts */
        .review-session-note.is-redundant {
            display: none;
        }

        /* Lightbox */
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
            transition: background 160ms ease;
        }
        .dp-rev-lightbox-close:hover,
        .dp-rev-lightbox-prev:hover,
        .dp-rev-lightbox-next:hover {
            background: rgba(255, 255, 255, 0.2);
        }
        .dp-rev-lightbox-close { top: 20px; right: 20px; }
        .dp-rev-lightbox-prev { left: 18px; top: 50%; transform: translateY(-50%); }
        .dp-rev-lightbox-next { right: 18px; top: 50%; transform: translateY(-50%); }

        @media (prefers-reduced-motion: reduce) {
            .dp-rev-track,
            .dp-rev-photo-tile img,
            .dp-rev-photo-btn img,
            .dp-rev-dot {
                transition: none !important;
            }
            .dp-rev-progress {
                display: none !important;
            }
        }
        @media (max-width: 820px) {
            .dp-rev-slide {
                grid-template-columns: 1fr;
                gap: 20px;
            }
            .dp-rev-gallery[data-count="3"] .dp-rev-photo-tile:first-child {
                min-height: 180px;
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

// Accessible lightbox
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
    el.addEventListener('click', (e) => { if (e.target === el) close(); });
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
    img.src = lightboxState.photos[lightboxState.index] || '';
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
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    injectStyles();

    const isHome = Boolean(document.getElementById('home-reviews-container'));
    const isServices = Boolean(document.getElementById('reviews-grid'));
    const isTfp = Boolean(document.getElementById('tfp-reviews-grid'));
    if (!isHome && !isServices && !isTfp) return;

    let reviews = [];
    let visibleFlag = true;
    let snapshotReceived = false;
    let activeFilter = 'all';
    let activeSlide = 0;
    let currentSlides = [];
    let featuredEl = null;
    let autoplayTimer = null;
    let isPaused = false;
    let isExpandedOpen = false;
    let expandedSet = new Set();

    function getFeaturedPool() {
        const approved = reviews.filter(r => r && r.visible === true);
        if (!approved.length) return [];
        const pinned = approved.filter(r => r.featured === true);
        // Logical personalization: use curated pinned reviews if admin selected any;
        // otherwise surface up to 6 best published reviews so the top carousel works seamlessly.
        const base = pinned.length > 0 ? pinned : approved;
        return sortCurated(base).slice(0, 8);
    }

    function getFilteredSlides(pool) {
        if (activeFilter === 'service') return pool.filter(r => r.type !== 'tfp');
        if (activeFilter === 'tfp') return pool.filter(r => r.type === 'tfp');
        return pool;
    }

    function getFeaturedHost() {
        if (!isHome) return null;
        const existing = document.getElementById('featured-reviews-top');
        if (existing) return existing;
        const section = document.createElement('section');
        section.id = 'featured-reviews-top';
        section.className = 'dp-rev-carousel';
        section.setAttribute('aria-label', copy.sectionTitle);
        section.setAttribute('aria-roledescription', 'carousel');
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

    function stopAutoplay() {
        if (autoplayTimer) {
            clearInterval(autoplayTimer);
            autoplayTimer = null;
        }
        const fill = featuredEl?.querySelector('.dp-rev-progress-fill');
        if (fill) fill.classList.add('is-paused');
    }

    function restartProgressBar() {
        const fill = featuredEl?.querySelector('.dp-rev-progress-fill');
        if (!fill) return;
        fill.classList.remove('is-running', 'is-paused');
        if (reducedMotion || currentSlides.length <= 1) return;
        // Restart animation cleanly
        void fill.offsetWidth;
        fill.classList.add('is-running');
        if (isPaused || isExpandedOpen) fill.classList.add('is-paused');
    }

    function startAutoplay() {
        stopAutoplay();
        if (reducedMotion || isPaused || isExpandedOpen || currentSlides.length <= 1) return;
        restartProgressBar();
        autoplayTimer = setInterval(() => {
            if (document.hidden || isPaused || isExpandedOpen || currentSlides.length <= 1) return;
            goToSlide(activeSlide + 1);
        }, AUTOPLAY_MS);
    }

    function goToSlide(nextIndex) {
        if (!featuredEl || currentSlides.length === 0) return;
        activeSlide = (nextIndex + currentSlides.length) % currentSlides.length;
        const track = featuredEl.querySelector('.dp-rev-track');
        if (track) {
            track.style.transform = `translate3d(-${activeSlide * 100}%, 0, 0)`;
        }
        featuredEl.querySelectorAll('.dp-rev-dot').forEach((dot, idx) => {
            dot.classList.toggle('is-active', idx === activeSlide);
            dot.setAttribute('aria-selected', idx === activeSlide ? 'true' : 'false');
        });
        restartProgressBar();
    }

    function renderFeaturedTop() {
        if (!isHome) return;
        featuredEl = featuredEl || getFeaturedHost();
        if (!featuredEl) return;

        stopAutoplay();
        const pool = getFeaturedPool();

        if (!visibleFlag || pool.length === 0) {
            featuredEl.hidden = true;
            featuredEl.innerHTML = '';
            currentSlides = [];
            return;
        }

        const hasService = pool.some(r => r.type !== 'tfp');
        const hasTfp = pool.some(r => r.type === 'tfp');
        const showTabs = hasService && hasTfp;
        if (!showTabs) activeFilter = 'all';

        currentSlides = getFilteredSlides(pool);
        if (!currentSlides.length) {
            activeFilter = 'all';
            currentSlides = pool;
        }
        if (activeSlide >= currentSlides.length) activeSlide = 0;

        // Average rating summary (only when >= 2 reviews)
        const rated = pool.map(r => parseInt(r.rating, 10)).filter(n => n >= 1 && n <= 5);
        const avg = rated.length ? (rated.reduce((s, n) => s + n, 0) / rated.length).toFixed(1).replace('.', lang === 'lt' || lang === 'pl' || lang === 'ru' ? ',' : '.') : '';
        const summaryHtml = pool.length >= 2 && avg ? `
            <span class="dp-rev-summary">
                <svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
                ${escapeReviewText(avg)} &middot; ${pool.length}
            </span>
        ` : '';

        const tabsHtml = showTabs ? `
            <div class="dp-rev-tabs" role="tablist" aria-label="${escapeReviewText(copy.sectionTitle)}">
                <button type="button" class="dp-rev-tab ${activeFilter === 'all' ? 'is-active' : ''}" data-rev-tab="all" role="tab" aria-selected="${activeFilter === 'all'}">${escapeReviewText(copy.filterAll)}</button>
                <button type="button" class="dp-rev-tab ${activeFilter === 'service' ? 'is-active' : ''}" data-rev-tab="service" role="tab" aria-selected="${activeFilter === 'service'}">${escapeReviewText(copy.filterService)}</button>
                <button type="button" class="dp-rev-tab ${activeFilter === 'tfp' ? 'is-active' : ''}" data-rev-tab="tfp" role="tab" aria-selected="${activeFilter === 'tfp'}">${escapeReviewText(copy.filterTfp)}</button>
            </div>
        ` : '';

        const multi = currentSlides.length > 1;
        const arrowsHtml = multi ? `
            <div class="dp-rev-arrows">
                <button type="button" class="dp-rev-arrow" data-feat-prev aria-label="${escapeReviewText(copy.prev)}">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
                </button>
                <button type="button" class="dp-rev-arrow" data-feat-next aria-label="${escapeReviewText(copy.next)}">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                </button>
            </div>
        ` : '';

        const slidesHtml = currentSlides.map((rev, sIdx) => {
            const photos = getPhotos(rev);
            const stars = Math.max(1, Math.min(5, parseInt(rev.rating, 10) || 5));
            const name = String(rev.clientName || '').trim() || 'DP';
            const initial = name.charAt(0).toUpperCase();
            const typeLabel = rev.type === 'tfp' ? copy.tfp : copy.service;
            const rawTag = String(rev.sessionTag || '').trim();
            const cleanTag = isRedundantTag(rawTag, rev.type) ? '' : rawTag;
            const niceDate = formatShortDate(rev.date, copy.intlLocale);
            const metaLine = [typeLabel, niceDate].filter(Boolean).join(' · ');
            const safeLink = safeReviewLink(rev.reviewLink);
            const fullComment = String(rev.comment || rev.reviewText || '').trim();
            const key = rev.id || `${name}_${sIdx}`;
            const isLong = fullComment.length > QUOTE_PREVIEW_LIMIT;
            const expanded = expandedSet.has(key);
            const displayComment = (isLong && !expanded)
                ? fullComment.slice(0, QUOTE_PREVIEW_LIMIT).replace(/\s+\S*$/, '') + '…'
                : fullComment;

            const galleryHtml = photos.length ? `
                <div class="dp-rev-gallery" data-count="${photos.length}">
                    ${photos.map((url, pIdx) => `
                        <button type="button" class="dp-rev-photo-tile" data-slide-idx="${sIdx}" data-photo-idx="${pIdx}" aria-label="${escapeReviewText(copy.openPhoto)} ${pIdx + 1}">
                            <img src="${escapeReviewText(url)}" alt="${escapeReviewText(copy.photoAlt)} — ${escapeReviewText(name)}" loading="${sIdx === 0 ? 'eager' : 'lazy'}" referrerpolicy="no-referrer">
                        </button>
                    `).join('')}
                </div>
            ` : '';

            return `
                <article class="dp-rev-slide ${photos.length ? '' : 'dp-rev-slide--solo'}" data-slide-key="${escapeReviewText(key)}">
                    <div class="dp-rev-slide-copy">
                        <div class="dp-rev-slide-meta">
                            <span class="dp-rev-stars" aria-label="${escapeReviewText(copy.starsLabel(stars))}">${starsSvgMarkup(stars)}</span>
                            <span>${escapeReviewText(metaLine)}</span>
                        </div>
                        <div class="dp-rev-quote-wrap">
                            <blockquote class="dp-rev-quote" data-full="${escapeReviewText(fullComment)}">„${escapeReviewText(displayComment)}“</blockquote>
                            ${isLong ? `<button type="button" class="dp-rev-expand" data-expand-key="${escapeReviewText(key)}">${escapeReviewText(expanded ? copy.readLess : copy.readMore)}</button>` : ''}
                        </div>
                        <div class="dp-rev-slide-foot">
                            <div class="dp-rev-author">
                                <div class="dp-rev-avatar" aria-hidden="true">${escapeReviewText(initial)}</div>
                                <div>
                                    <span class="dp-rev-author-name">${escapeReviewText(name)}</span>
                                    ${cleanTag ? `<span class="dp-rev-author-sub">${escapeReviewText(cleanTag)}</span>` : ''}
                                </div>
                            </div>
                            <div class="dp-rev-links">
                                ${safeLink ? `<a href="${escapeReviewText(safeLink)}" target="_blank" rel="noopener noreferrer" class="dp-rev-link">${escapeReviewText(copy.profileLink)} &rarr;</a>` : ''}
                            </div>
                        </div>
                    </div>
                    ${galleryHtml}
                </article>
            `;
        }).join('');

        const footerNavHtml = multi ? `
            <div class="dp-rev-footer-nav">
                <div class="dp-rev-dots" role="tablist" aria-label="${escapeReviewText(copy.sectionTitle)}">
                    ${currentSlides.map((_, idx) => `
                        <button type="button" class="dp-rev-dot ${idx === activeSlide ? 'is-active' : ''}" data-feat-dot="${idx}" role="tab" aria-selected="${idx === activeSlide}" aria-label="${idx + 1}"></button>
                    `).join('')}
                </div>
                <a href="#reviews" class="dp-rev-link">${escapeReviewText(copy.allReviews)} &rarr;</a>
            </div>
            <div class="dp-rev-progress" aria-hidden="true"><div class="dp-rev-progress-fill"></div></div>
        ` : '';

        featuredEl.hidden = false;
        featuredEl.innerHTML = `
            <div class="dp-rev-bar">
                <div class="dp-rev-bar-left">
                    <span class="dp-rev-title">${escapeReviewText(copy.sectionTitle)}</span>
                    ${summaryHtml}
                </div>
                <div class="dp-rev-bar-right">
                    ${tabsHtml}
                    ${arrowsHtml}
                </div>
            </div>
            <div class="dp-rev-viewport ${multi ? 'is-draggable' : ''}">
                <div class="dp-rev-track" style="transform: translate3d(-${activeSlide * 100}%, 0, 0);">
                    ${slidesHtml}
                </div>
            </div>
            ${footerNavHtml}
        `;

        // Bind tab filters
        featuredEl.querySelectorAll('[data-rev-tab]').forEach(tab => {
            tab.addEventListener('click', () => {
                activeFilter = tab.getAttribute('data-rev-tab') || 'all';
                activeSlide = 0;
                isExpandedOpen = false;
                renderFeaturedTop();
            });
        });

        // Bind arrows & dots
        featuredEl.querySelector('[data-feat-prev]')?.addEventListener('click', () => {
            isExpandedOpen = false;
            goToSlide(activeSlide - 1);
            startAutoplay();
        });
        featuredEl.querySelector('[data-feat-next]')?.addEventListener('click', () => {
            isExpandedOpen = false;
            goToSlide(activeSlide + 1);
            startAutoplay();
        });
        featuredEl.querySelectorAll('[data-feat-dot]').forEach(dot => {
            dot.addEventListener('click', () => {
                isExpandedOpen = false;
                goToSlide(parseInt(dot.getAttribute('data-feat-dot'), 10) || 0);
                startAutoplay();
            });
        });

        // Bind expand/collapse long quotes
        featuredEl.querySelectorAll('[data-expand-key]').forEach(btn => {
            btn.addEventListener('click', () => {
                const key = btn.getAttribute('data-expand-key');
                if (expandedSet.has(key)) {
                    expandedSet.delete(key);
                } else {
                    expandedSet.add(key);
                }
                isExpandedOpen = expandedSet.size > 0;
                renderFeaturedTop();
            });
        });

        // Bind photo lightbox clicks
        featuredEl.querySelectorAll('.dp-rev-photo-tile').forEach(btn => {
            btn.addEventListener('click', () => {
                const sIdx = parseInt(btn.getAttribute('data-slide-idx'), 10) || 0;
                const pIdx = parseInt(btn.getAttribute('data-photo-idx'), 10) || 0;
                const rev = currentSlides[sIdx];
                if (!rev) return;
                const photos = getPhotos(rev);
                const label = [rev.clientName || '', formatShortDate(rev.date, copy.intlLocale)].filter(Boolean).join(' · ');
                openLightbox(photos, pIdx, label, copy);
            });
        });

        // Bind hover/focus pause
        featuredEl.onmouseenter = () => { isPaused = true; featuredEl?.querySelector('.dp-rev-progress-fill')?.classList.add('is-paused'); };
        featuredEl.onmouseleave = () => { isPaused = false; if (!isExpandedOpen) startAutoplay(); };
        featuredEl.onfocusin = () => { isPaused = true; featuredEl?.querySelector('.dp-rev-progress-fill')?.classList.add('is-paused'); };
        featuredEl.onfocusout = (e) => {
            if (!featuredEl.contains(e.relatedTarget)) {
                isPaused = false;
                if (!isExpandedOpen) startAutoplay();
            }
        };

        // Bind touch / pointer swipe on viewport
        if (multi) {
            const viewport = featuredEl.querySelector('.dp-rev-viewport');
            const track = featuredEl.querySelector('.dp-rev-track');
            let startX = 0;
            let deltaX = 0;
            let dragging = false;

            viewport.addEventListener('pointerdown', (e) => {
                if (e.target.closest('button, a')) return;
                dragging = true;
                startX = e.clientX;
                deltaX = 0;
                viewport.classList.add('is-dragging');
                track.classList.add('is-dragging');
                stopAutoplay();
            });
            viewport.addEventListener('pointermove', (e) => {
                if (!dragging) return;
                deltaX = e.clientX - startX;
                const pct = (deltaX / Math.max(1, viewport.offsetWidth)) * 100;
                track.style.transform = `translate3d(${-activeSlide * 100 + pct}%, 0, 0)`;
            });
            const endDrag = () => {
                if (!dragging) return;
                dragging = false;
                viewport.classList.remove('is-dragging');
                track.classList.remove('is-dragging');
                const threshold = Math.min(80, viewport.offsetWidth * 0.16);
                if (deltaX < -threshold) goToSlide(activeSlide + 1);
                else if (deltaX > threshold) goToSlide(activeSlide - 1);
                else goToSlide(activeSlide);
                startAutoplay();
            };
            viewport.addEventListener('pointerup', endDrag);
            viewport.addEventListener('pointercancel', endDrag);
            viewport.addEventListener('pointerleave', endDrag);
        }

        // Keyboard arrow navigation when focused inside carousel
        featuredEl.onkeydown = (e) => {
            if (!multi) return;
            if (e.key === 'ArrowLeft') { e.preventDefault(); goToSlide(activeSlide - 1); startAutoplay(); }
            if (e.key === 'ArrowRight') { e.preventDefault(); goToSlide(activeSlide + 1); startAutoplay(); }
        };

        startAutoplay();
    }

    function enhanceReviewCards() {
        const cards = document.querySelectorAll('.review-card');
        if (!cards.length) return;

        const withPhotos = reviews
            .filter(r => r && r.visible === true && getPhotos(r).length > 0)
            .map(r => ({
                rev: r,
                photos: getPhotos(r),
                normName: normalizeMatchText(r.clientName),
                normComment: normalizeMatchText(r.comment || r.reviewText || '').slice(0, 60)
            }));

        cards.forEach(card => {
            // 1. Declutter redundant session note (e.g. "TFP projektas" repeated under "TFP projektas" badge)
            const noteEl = card.querySelector('.review-session-note');
            if (noteEl) {
                const badgeText = normalizeMatchText(card.querySelector('.review-badge')?.textContent || '');
                const noteText = noteEl.textContent || '';
                const redundant = isRedundantTag(noteText, card.getAttribute('data-review-type') || '')
                    || (badgeText && badgeText.includes(normalizeMatchText(noteText)));
                noteEl.classList.toggle('is-redundant', redundant);
            }

            // 2. Attach uploaded photo gallery thumbnails with lightbox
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
                    <img src="${escapeReviewText(url)}" alt="${escapeReviewText(copy.photoAlt)} — ${escapeReviewText(match.rev.clientName || '')}" loading="lazy" referrerpolicy="no-referrer">
                </button>
            `).join('');

            strip.querySelectorAll('.dp-rev-photo-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const idx = parseInt(btn.getAttribute('data-idx'), 10) || 0;
                    const label = [match.rev.clientName || '', formatShortDate(match.rev.date, copy.intlLocale)].filter(Boolean).join(' · ');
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

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) stopAutoplay();
        else if (!isPaused && !isExpandedOpen) startAutoplay();
    });

    const visScope = isServices ? 'service' : (isTfp ? 'tfp' : undefined);
    subscribeReviewsVisibility((visible) => {
        visibleFlag = visible !== false;
        renderFeaturedTop();
        scheduleEnhance();
    }, visScope);

    fetchReviewsList().then(list => {
        if (!snapshotReceived && Array.isArray(list)) {
            reviews = list.filter(r => r && r.visible === true);
            renderFeaturedTop();
            scheduleEnhance();
        }
    }).catch(() => {});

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
