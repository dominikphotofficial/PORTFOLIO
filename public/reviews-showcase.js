// Editorial reviews carousel, monograph photo grids, shareable review gallery viewer & card polish.
// Supports LT, EN, PL, RU, KR with real-time Firestore sync + API fallback.

import { db } from '/firebase-config.js';
import { collection, query, where, limit, onSnapshot, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { subscribeReviewsVisibility, fetchReviewsList } from '/reviews-manager.js';
import { escapeReviewText, safeReviewLink } from '/review-render-utils.js';

const AUTOPLAY_MS = 6500;
const QUOTE_PREVIEW_LIMIT = 260;

const LOCALE_COPY = {
    lt: {
        photoCount: (n) => n === 1 ? '1 nuotrauka' : `${n} nuotraukos`,
        sectionTitle: 'Klientų atsiliepimai',
        filterAll: 'Visi',
        filterService: 'Paslaugos',
        filterTfp: 'TFP',
        service: 'Mokama paslauga',
        tfp: 'TFP projektas',
        allReviews: 'Visi atsiliepimai',
        profileLink: 'Profilis',
        viewGallery: 'Nuotraukos',
        copyLink: 'Kopijuoti nuorodą',
        copied: 'Nuoroda nukopijuota',
        readMore: 'Skaityti daugiau',
        readLess: 'Suskleisti',
        prev: 'Ankstesnis atsiliepimas',
        next: 'Kitas atsiliepimas',
        close: 'Uždaryti',
        photoPrev: 'Ankstesnė nuotrauka',
        photoNext: 'Kita nuotrauka',
        photoAlt: 'Atsiliepimo nuotrauka',
        starsLabel: (n) => `${n} iš 5 žvaigždučių`,
        openPhoto: 'Atidaryti nuotraukų peržiūrą',
        intlLocale: 'lt-LT'
    },
    en: {
        photoCount: (n) => n === 1 ? '1 photo' : `${n} photos`,
        sectionTitle: 'Client reviews',
        filterAll: 'All',
        filterService: 'Services',
        filterTfp: 'TFP',
        service: 'Paid service',
        tfp: 'TFP project',
        allReviews: 'All reviews',
        profileLink: 'Profile',
        viewGallery: 'Gallery',
        copyLink: 'Copy link',
        copied: 'Link copied',
        readMore: 'Read more',
        readLess: 'Show less',
        prev: 'Previous review',
        next: 'Next review',
        close: 'Close',
        photoPrev: 'Previous photo',
        photoNext: 'Next photo',
        photoAlt: 'Review photo',
        starsLabel: (n) => `${n} out of 5 stars`,
        openPhoto: 'Open photo gallery',
        intlLocale: 'en-GB'
    },
    pl: {
        photoCount: (n) => n === 1 ? '1 zdjęcie' : `${n} zdjęcia`,
        sectionTitle: 'Opinie klientów',
        filterAll: 'Wszystkie',
        filterService: 'Usługi',
        filterTfp: 'TFP',
        service: 'Usługa płatna',
        tfp: 'Projekt TFP',
        allReviews: 'Wszystkie opinie',
        profileLink: 'Profil',
        viewGallery: 'Zdjęcia',
        copyLink: 'Kopiuj link',
        copied: 'Link skopiowany',
        readMore: 'Czytaj więcej',
        readLess: 'Zwiń',
        prev: 'Poprzednia opinia',
        next: 'Następna opinia',
        close: 'Zamknij',
        photoPrev: 'Poprzednie zdjęcie',
        photoNext: 'Następne zdjęcie',
        photoAlt: 'Zdjęcie z opinii',
        starsLabel: (n) => `${n} z 5 gwiazdek`,
        openPhoto: 'Otwórz galerię zdjęć',
        intlLocale: 'pl-PL'
    },
    ru: {
        photoCount: (n) => `${n} фото`,
        sectionTitle: 'Отзывы клиентов',
        filterAll: 'Все',
        filterService: 'Услуги',
        filterTfp: 'TFP',
        service: 'Платная услуга',
        tfp: 'TFP проект',
        allReviews: 'Все отзывы',
        profileLink: 'Профиль',
        viewGallery: 'Фото',
        copyLink: 'Скопировать ссылку',
        copied: 'Ссылка скопирована',
        readMore: 'Читать далее',
        readLess: 'Свернуть',
        prev: 'Предыдущий отзыв',
        next: 'Следующий отзыв',
        close: 'Закрыть',
        photoPrev: 'Предыдущее фото',
        photoNext: 'Следующее фото',
        photoAlt: 'Фотография к отзыву',
        starsLabel: (n) => `${n} из 5 звёзд`,
        openPhoto: 'Открыть галерею фото',
        intlLocale: 'ru-RU'
    },
    kr: {
        photoCount: (n) => `사진 ${n}장`,
        sectionTitle: '고객 후기',
        filterAll: '전체',
        filterService: '유료 촬영',
        filterTfp: 'TFP',
        service: '유료 촬영',
        tfp: 'TFP 프로젝트',
        allReviews: '전체 후기',
        profileLink: '프로필',
        viewGallery: '사진 보기',
        copyLink: '링크 복사',
        copied: '링크가 복사되었습니다',
        readMore: '더 보기',
        readLess: '접기',
        prev: '이전 후기',
        next: '다음 후기',
        close: '닫기',
        photoPrev: '이전 사진',
        photoNext: '다음 사진',
        photoAlt: '후기 사진',
        starsLabel: (n) => `5점 만점에 ${n}점`,
        openPhoto: '사진 갤러리 열기',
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

function buildShareUrl(reviewId) {
    const url = new URL(window.location.href);
    url.hash = '';
    url.searchParams.set('review', String(reviewId || ''));
    return url.toString();
}

function isValidReviewIdParam(id) {
    return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

function injectStyles() {
    if (document.getElementById('dp-reviews-showcase-styles')) return;
    const style = document.createElement('style');
    style.id = 'dp-reviews-showcase-styles';
    style.textContent = `
        /* Top-of-home editorial carousel */
        .dp-rev-carousel {
            position: relative;
            margin: clamp(24px, 4vw, 44px) 0 clamp(28px, 4.5vw, 52px);
            background: var(--bg-soft, #fafaf8);
            border: 1px solid var(--border, #e8e8e8);
            border-radius: var(--radius, 2px);
            overflow: hidden;
        }
        .dp-rev-carousel[hidden] { display: none !important; }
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
        .dp-rev-tab:hover { color: var(--text, #1a1a1a); }
        .dp-rev-tab.is-active {
            background: #ffffff;
            color: var(--accent, #113939);
            font-weight: 600;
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
        }
        .dp-rev-viewport.is-draggable { cursor: grab; }
        .dp-rev-viewport.is-dragging { cursor: grabbing; user-select: none; }
        .dp-rev-track {
            display: flex;
            align-items: stretch;
            will-change: transform;
            transition: transform 520ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .dp-rev-track.is-dragging { transition: none; }
        .dp-rev-slide {
            flex: 0 0 100%;
            min-width: 100%;
            box-sizing: border-box;
            padding: clamp(22px, 3.8vw, 40px) clamp(20px, 3.5vw, 36px);
            display: grid;
            grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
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
        .dp-rev-stars svg.is-empty { fill: none; opacity: 0.3; }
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
        .dp-rev-slide--solo .dp-rev-expand { align-self: center; }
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
            flex-wrap: wrap;
        }
        .dp-rev-link {
            font-size: 0.8rem;
            font-weight: 500;
            color: var(--accent, #113939);
            text-decoration: none;
            border: 0;
            background: transparent;
            cursor: pointer;
            padding: 0 0 1px;
            border-bottom: 1px solid transparent;
            white-space: nowrap;
            transition: border-color 160ms ease;
        }
        .dp-rev-link:hover { border-bottom-color: var(--accent, #113939); }

        /* Monograph photo spread inside featured slide */
        .dp-rev-gallery {
            display: grid;
            gap: 8px;
        }
        .dp-rev-gallery[data-count="1"] { grid-template-columns: 1fr; }
        .dp-rev-gallery[data-count="2"] { grid-template-columns: 1fr 1fr; }
        .dp-rev-gallery[data-count="3"] {
            grid-template-columns: 1.2fr 0.8fr;
            grid-template-rows: 1fr 1fr;
        }
        .dp-rev-gallery[data-count="3"] .dp-rev-photo-tile:first-child { grid-row: 1 / span 2; }
        .dp-rev-gallery[data-count="4"] { grid-template-columns: 1fr 1fr; }
        .dp-rev-photo-tile {
            position: relative;
            display: block;
            padding: 0;
            margin: 0;
            border: 1px solid #e4e2dc;
            border-radius: 2px;
            background: #efefeb;
            overflow: hidden;
            cursor: zoom-in;
            aspect-ratio: 4 / 5;
        }
        .dp-rev-gallery[data-count="1"] .dp-rev-photo-tile {
            aspect-ratio: 4 / 3;
            max-height: 340px;
            width: 100%;
        }
        .dp-rev-gallery[data-count="4"] .dp-rev-photo-tile {
            aspect-ratio: 4 / 3;
        }
        .dp-rev-gallery[data-count="3"] { aspect-ratio: 4 / 3; }
        .dp-rev-gallery[data-count="3"] .dp-rev-photo-tile { aspect-ratio: auto; min-height: 0; }
        .dp-rev-gallery[data-count="3"] img { position: absolute; inset: 0; }
        .dp-rev-photo-tile img,
        .dp-rev-photo-btn img {
            width: 100%;
            height: 100%;
            display: block;
            object-fit: cover;
            transition: transform 380ms cubic-bezier(0.2, 0.7, 0.2, 1);
        }
        .dp-rev-photo-tile:hover img,
        .dp-rev-photo-btn:hover img {
            transform: scale(1.035);
        }
        .dp-rev-photo-tile::after,
        .dp-rev-photo-btn::after {
            content: '';
            position: absolute;
            inset: 0;
            background: linear-gradient(to top, rgba(14, 18, 18, 0.28), transparent 45%);
            opacity: 0;
            transition: opacity 220ms ease;
            pointer-events: none;
        }
        .dp-rev-photo-tile:hover::after,
        .dp-rev-photo-btn:hover::after { opacity: 1; }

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
        .dp-rev-progress-fill.is-paused { animation-play-state: paused; }

        /* Editorial photo spread inside regular review cards (Home, Services, TFP) */
        .dp-rev-card-media {
            margin: 12px 0 4px;
            display: flex;
            flex-direction: column;
            gap: 6px;
        }
        .dp-rev-photos-strip {
            display: grid;
            gap: 6px;
        }
        .dp-rev-photos-strip[data-count="1"] { grid-template-columns: 1fr; }
        .dp-rev-photos-strip[data-count="2"] { grid-template-columns: 1fr 1fr; }
        .dp-rev-photos-strip[data-count="3"] {
            grid-template-columns: 1.25fr 0.75fr;
            grid-template-rows: 1fr 1fr;
        }
        .dp-rev-photos-strip[data-count="3"] .dp-rev-photo-btn:first-child {
            grid-row: 1 / span 2;
        }
        .dp-rev-photos-strip[data-count="3"] { aspect-ratio: 3 / 2; }
        .dp-rev-photos-strip[data-count="3"] .dp-rev-photo-btn { aspect-ratio: auto; min-height: 0; }
        .dp-rev-photos-strip[data-count="3"] img { position: absolute; inset: 0; }
        .dp-rev-photos-strip[data-count="4"] {
            grid-template-columns: 1fr 1fr;
        }
        .dp-rev-photo-btn {
            position: relative;
            display: block;
            padding: 0;
            margin: 0;
            border: 1px solid #e4e2dc;
            border-radius: 2px;
            overflow: hidden;
            background: #efefeb;
            aspect-ratio: 4 / 3;
            cursor: zoom-in;
        }
        .dp-rev-photos-strip[data-count="1"] .dp-rev-photo-btn {
            aspect-ratio: 16 / 10;
            max-height: 220px;
            width: 100%;
        }
        .dp-rev-card-media-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            font-size: 0.74rem;
            color: var(--text-muted, #6b6b6b);
            font-variant-numeric: tabular-nums;
        }
        .dp-rev-card-media-open {
            border: 0;
            background: transparent;
            padding: 0;
            color: var(--accent, #113939);
            font-size: 0.76rem;
            font-weight: 500;
            cursor: pointer;
            text-decoration: none;
            border-bottom: 1px solid transparent;
            transition: border-color 160ms ease;
        }
        .dp-rev-card-media-open:hover { border-bottom-color: var(--accent, #113939); }

        .review-session-note.is-redundant { display: none; }

        .dp-rev-carousel button,
        .dp-rev-card-media button,
        .dp-story-modal button { font-family: inherit; }
        .reviews-grid { align-items: start; }
        .reviews-section.is-covered-by-carousel { display: none !important; }

        /* Focus styles */
        .dp-rev-tab:focus-visible,
        .dp-rev-arrow:focus-visible,
        .dp-rev-dot:focus-visible,
        .dp-rev-expand:focus-visible,
        .dp-rev-photo-tile:focus-visible,
        .dp-rev-photo-btn:focus-visible,
        .dp-rev-card-media-open:focus-visible,
        .dp-rev-link:focus-visible,
        .dp-story-btn:focus-visible,
        .dp-story-thumb:focus-visible {
            outline: 2px solid var(--accent, #113939);
            outline-offset: 2px;
        }

        /* DP.PORTFOLIO Editorial Review Story Viewer (Fullscreen dark monograph) */
        .dp-story-modal {
            position: fixed;
            inset: 0;
            z-index: 10000;
            background: rgba(11, 15, 15, 0.96);
            color: #f4f3ef;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: clamp(14px, 3vw, 32px);
            opacity: 0;
            pointer-events: none;
            transition: opacity 220ms ease;
        }
        .dp-story-modal.is-open {
            opacity: 1;
            pointer-events: auto;
        }
        .dp-story-shell {
            width: 100%;
            max-width: 1220px;
            max-height: 92vh;
            display: grid;
            grid-template-columns: minmax(0, 1.5fr) minmax(290px, 0.85fr);
            border: 1px solid rgba(255, 255, 255, 0.14);
            border-radius: 2px;
            background: #101515;
            overflow: hidden;
        }
        .dp-story-shell--no-photos {
            grid-template-columns: minmax(0, 1fr);
            max-width: 680px;
        }
        .dp-story-stage {
            position: relative;
            background: #0a0d0d;
            display: flex;
            flex-direction: column;
            min-width: 0;
            min-height: 360px;
        }
        .dp-story-img-wrap {
            position: relative;
            flex: 1 1 auto;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 18px;
            min-height: 300px;
            max-height: 76vh;
            overflow: hidden;
        }
        .dp-story-img {
            max-width: 100%;
            max-height: 72vh;
            width: auto;
            height: auto;
            object-fit: contain;
            display: block;
            border-radius: 1px;
            transition: opacity 200ms ease;
        }
        .dp-story-nav {
            position: absolute;
            top: 50%;
            transform: translateY(-50%);
            width: 42px;
            height: 42px;
            border: 1px solid rgba(255, 255, 255, 0.24);
            border-radius: 2px;
            background: rgba(11, 15, 15, 0.65);
            color: #ffffff;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: background 160ms ease, border-color 160ms ease;
        }
        .dp-story-nav:hover {
            background: rgba(255, 255, 255, 0.16);
            border-color: rgba(255, 255, 255, 0.55);
        }
        .dp-story-nav--prev { left: 14px; }
        .dp-story-nav--next { right: 14px; }
        .dp-story-thumbs {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            padding: 12px 16px;
            border-top: 1px solid rgba(255, 255, 255, 0.1);
            background: #0d1212;
            overflow-x: auto;
        }
        .dp-story-thumb {
            width: 58px;
            height: 42px;
            padding: 0;
            border: 1px solid rgba(255, 255, 255, 0.18);
            border-radius: 2px;
            overflow: hidden;
            background: #171d1d;
            opacity: 0.5;
            cursor: pointer;
            flex-shrink: 0;
            transition: opacity 160ms ease, border-color 160ms ease;
        }
        .dp-story-thumb.is-active {
            opacity: 1;
            border-color: #b99e78;
        }
        .dp-story-thumb img {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: block;
        }
        .dp-story-aside {
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            gap: 20px;
            padding: clamp(22px, 3vw, 34px);
            border-left: 1px solid rgba(255, 255, 255, 0.12);
            overflow-y: auto;
            max-height: 92vh;
        }
        .dp-story-shell--no-photos .dp-story-aside { border-left: 0; }
        .dp-story-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            padding-bottom: 14px;
            border-bottom: 1px solid rgba(255, 255, 255, 0.12);
        }
        .dp-story-counter {
            font-size: 0.78rem;
            letter-spacing: 0.12em;
            color: rgba(244, 243, 239, 0.65);
            font-variant-numeric: tabular-nums;
        }
        .dp-story-close {
            width: 38px;
            height: 38px;
            border: 1px solid rgba(255, 255, 255, 0.22);
            border-radius: 2px;
            background: transparent;
            color: #ffffff;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: background 160ms ease;
        }
        .dp-story-close:hover { background: rgba(255, 255, 255, 0.14); }
        .dp-story-body {
            display: flex;
            flex-direction: column;
            gap: 16px;
        }
        .dp-story-stars {
            display: inline-flex;
            align-items: center;
            gap: 3px;
            color: #b99e78;
        }
        .dp-story-stars svg {
            width: 14px;
            height: 14px;
            fill: currentColor;
            stroke: currentColor;
        }
        .dp-story-stars svg.is-empty { fill: none; opacity: 0.3; }
        .dp-story-meta {
            font-size: 0.8rem;
            color: rgba(244, 243, 239, 0.68);
        }
        .dp-story-quote {
            margin: 0;
            font-family: var(--font-serif, "Cormorant Garamond", Georgia, serif);
            font-size: clamp(1.28rem, 1.9vw, 1.68rem);
            line-height: 1.45;
            font-weight: 400;
            color: #ffffff;
            overflow-wrap: anywhere;
        }
        .dp-story-author {
            display: flex;
            align-items: center;
            gap: 11px;
        }
        .dp-story-avatar {
            width: 38px;
            height: 38px;
            border-radius: 2px;
            background: #113939;
            border: 1px solid rgba(255, 255, 255, 0.2);
            color: #ffffff;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 0.85rem;
            font-weight: 600;
            flex-shrink: 0;
        }
        .dp-story-name {
            display: block;
            font-size: 0.94rem;
            font-weight: 600;
            color: #ffffff;
        }
        .dp-story-tag {
            display: block;
            font-size: 0.78rem;
            color: rgba(244, 243, 239, 0.65);
        }
        .dp-story-actions {
            display: flex;
            flex-wrap: wrap;
            gap: 10px;
            padding-top: 16px;
            border-top: 1px solid rgba(255, 255, 255, 0.12);
        }
        .dp-story-btn {
            display: inline-flex;
            align-items: center;
            gap: 7px;
            padding: 9px 15px;
            border: 1px solid rgba(255, 255, 255, 0.24);
            border-radius: 2px;
            background: transparent;
            color: #ffffff;
            font-size: 0.78rem;
            font-weight: 500;
            text-decoration: none;
            cursor: pointer;
            white-space: nowrap;
            transition: background 160ms ease, border-color 160ms ease;
        }
        .dp-story-btn:hover {
            background: rgba(255, 255, 255, 0.12);
            border-color: rgba(255, 255, 255, 0.5);
        }
        .dp-story-btn--primary {
            background: #113939;
            border-color: #1f5c5c;
        }
        .dp-story-btn--primary:hover { background: #1d5252; }

        @media (prefers-reduced-motion: reduce) {
            .dp-rev-track,
            .dp-rev-photo-tile img,
            .dp-rev-photo-btn img,
            .dp-rev-dot,
            .dp-story-modal {
                transition: none !important;
            }
            .dp-rev-progress { display: none !important; }
        }
        @media (max-width: 860px) {
            .dp-rev-slide {
                grid-template-columns: 1fr;
                gap: 20px;
            }
            .dp-story-shell {
                grid-template-columns: 1fr;
                max-height: 94vh;
                overflow-y: auto;
            }
            .dp-story-stage { min-height: 240px; }
            .dp-story-img-wrap { max-height: 52vh; padding: 12px; }
            .dp-story-img { max-height: 48vh; }
            .dp-story-aside {
                border-left: 0;
                border-top: 1px solid rgba(255, 255, 255, 0.12);
                max-height: none;
            }
            .dp-story-nav { width: 38px; height: 38px; }
        }
    `;
    document.head.appendChild(style);
}

function starsSvgMarkup(count) {
    const filledCount = Math.max(1, Math.min(5, parseInt(count, 10) || 5));
    return Array.from({ length: 5 }, (_, i) => {
        const cls = i < filledCount ? '' : 'is-empty';
        return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;
    }).join('');
}

// Fullscreen DP.PORTFOLIO Review Story & Photo Gallery Viewer
let storyModalEl = null;
let storyReturnFocus = null;
let storyState = { review: null, photos: [], index: 0, copy: LOCALE_COPY.lt };

function ensureStoryModal() {
    if (storyModalEl) return storyModalEl;
    const el = document.createElement('div');
    el.className = 'dp-story-modal';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    document.body.appendChild(el);

    el.addEventListener('click', (e) => {
        if (e.target === el) closeStoryModal();
    });
    document.addEventListener('keydown', (e) => {
        if (!el.classList.contains('is-open')) return;
        if (e.key === 'Escape') closeStoryModal();
        if (e.key === 'Tab') {
            const items = Array.from(el.querySelectorAll('button, a[href]'));
            const edge = e.shiftKey ? items[0] : items[items.length - 1];
            if (items.length && (document.activeElement === edge || !el.contains(document.activeElement))) {
                e.preventDefault();
                (e.shiftKey ? items[items.length - 1] : items[0]).focus();
            }
        }
        if (e.key === 'ArrowLeft' && storyState.photos.length > 1) stepStoryPhoto(-1);
        if (e.key === 'ArrowRight' && storyState.photos.length > 1) stepStoryPhoto(1);
    });

    storyModalEl = el;
    return el;
}

function closeStoryModal() {
    if (!storyModalEl) return;
    storyModalEl.classList.remove('is-open');
    document.body.style.overflow = '';
    storyReturnFocus?.focus?.({ preventScroll: true });
    storyReturnFocus = null;
    try {
        const url = new URL(window.location.href);
        if (url.searchParams.has('review')) {
            url.searchParams.delete('review');
            window.history.replaceState({}, '', url.pathname + url.search + url.hash);
        }
    } catch {
        // Ignore history errors
    }
}

function stepStoryPhoto(delta) {
    if (storyState.photos.length <= 1) return;
    storyState.index = (storyState.index + delta + storyState.photos.length) % storyState.photos.length;
    updateStoryActivePhoto();
}

function updateStoryActivePhoto() {
    if (!storyModalEl) return;
    const img = storyModalEl.querySelector('.dp-story-img');
    const counter = storyModalEl.querySelector('.dp-story-counter');
    if (img) img.src = storyState.photos[storyState.index] || '';
    if (counter && storyState.photos.length > 0) {
        counter.textContent = `${String(storyState.index + 1).padStart(2, '0')} / ${String(storyState.photos.length).padStart(2, '0')}`;
    }
    storyModalEl.querySelectorAll('.dp-story-thumb').forEach((btn, idx) => {
        btn.classList.toggle('is-active', idx === storyState.index);
        btn.setAttribute('aria-selected', idx === storyState.index ? 'true' : 'false');
    });
}

function openStoryModal(rev, startIndex, copy) {
    if (!rev) return;
    const photos = getPhotos(rev);
    storyState = {
        review: rev,
        photos,
        index: photos.length ? Math.max(0, Math.min(startIndex || 0, photos.length - 1)) : 0,
        copy
    };

    const el = ensureStoryModal();
    el.setAttribute('aria-label', copy.sectionTitle);
    storyReturnFocus = document.activeElement;
    const name = String(rev.clientName || '').trim() || 'DP';
    const initial = name.charAt(0).toUpperCase();
    const typeLabel = rev.type === 'tfp' ? copy.tfp : copy.service;
    const rawTag = String(rev.sessionTag || '').trim();
    const cleanTag = isRedundantTag(rawTag, rev.type) ? '' : rawTag;
    const cleanLocation = String(rev.location || '').trim();
    const niceDate = formatShortDate(rev.date, copy.intlLocale);
    const meta = [typeLabel, cleanLocation, niceDate].filter(Boolean).join(' · ');
    const socialNames = { facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok' };
    const profileLabel = socialNames[rev.socialNetwork] || copy.profileLink;
    const stars = Math.max(1, Math.min(5, parseInt(rev.rating, 10) || 5));
    const safeLink = safeReviewLink(rev.reviewLink);
    const comment = String(rev.comment || rev.reviewText || '').trim();
    const shareUrl = rev.id ? buildShareUrl(rev.id) : '';

    const stageHtml = photos.length ? `
        <div class="dp-story-stage">
            <div class="dp-story-img-wrap">
                <img class="dp-story-img" src="${escapeReviewText(photos[storyState.index])}" alt="${escapeReviewText(copy.photoAlt)} — ${escapeReviewText(name)}" referrerpolicy="no-referrer">
                ${photos.length > 1 ? `
                    <button type="button" class="dp-story-nav dp-story-nav--prev" aria-label="${escapeReviewText(copy.photoPrev)}">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
                    </button>
                    <button type="button" class="dp-story-nav dp-story-nav--next" aria-label="${escapeReviewText(copy.photoNext)}">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                    </button>
                ` : ''}
            </div>
            ${photos.length > 1 ? `
                <div class="dp-story-thumbs" role="tablist" aria-label="${escapeReviewText(copy.viewGallery)}">
                    ${photos.map((url, idx) => `
                        <button type="button" class="dp-story-thumb ${idx === storyState.index ? 'is-active' : ''}" data-thumb-idx="${idx}" role="tab" aria-selected="${idx === storyState.index}" aria-label="${idx + 1}">
                            <img src="${escapeReviewText(url)}" alt="${escapeReviewText(copy.photoAlt)} ${idx + 1}" loading="lazy" referrerpolicy="no-referrer">
                        </button>
                    `).join('')}
                </div>
            ` : ''}
        </div>
    ` : '';

    el.innerHTML = `
        <div class="dp-story-shell ${photos.length ? '' : 'dp-story-shell--no-photos'}">
            ${stageHtml}
            <aside class="dp-story-aside">
                <div class="dp-story-top">
                    <span class="dp-story-counter">${photos.length ? `${String(storyState.index + 1).padStart(2, '0')} / ${String(photos.length).padStart(2, '0')}` : escapeReviewText(copy.sectionTitle)}</span>
                    <button type="button" class="dp-story-close" aria-label="${escapeReviewText(copy.close)}">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    </button>
                </div>
                <div class="dp-story-body">
                    <div class="dp-story-stars" aria-label="${escapeReviewText(copy.starsLabel(stars))}">${starsSvgMarkup(stars)}</div>
                    <span class="dp-story-meta">${escapeReviewText(meta)}</span>
                    <blockquote class="dp-story-quote">„${escapeReviewText(comment)}“</blockquote>
                    <div class="dp-story-author">
                        <div class="dp-story-avatar" aria-hidden="true">${escapeReviewText(initial)}</div>
                        <div>
                            <span class="dp-story-name">${escapeReviewText(name)}</span>
                            ${cleanTag ? `<span class="dp-story-tag">${escapeReviewText(cleanTag)}</span>` : ''}
                        </div>
                    </div>
                </div>
                <div class="dp-story-actions">
                    ${shareUrl ? `<button type="button" class="dp-story-btn dp-story-btn--primary" data-copy-share>${escapeReviewText(copy.copyLink)}</button>` : ''}
                    ${safeLink ? `<a href="${escapeReviewText(safeLink)}" target="_blank" rel="noopener noreferrer" class="dp-story-btn">${escapeReviewText(profileLabel)} &rarr;</a>` : ''}
                </div>
            </aside>
        </div>
    `;

    el.querySelector('.dp-story-close')?.addEventListener('click', closeStoryModal);
    el.querySelector('.dp-story-nav--prev')?.addEventListener('click', () => stepStoryPhoto(-1));
    el.querySelector('.dp-story-nav--next')?.addEventListener('click', () => stepStoryPhoto(1));
    el.querySelectorAll('[data-thumb-idx]').forEach(btn => {
        btn.addEventListener('click', () => {
            storyState.index = parseInt(btn.getAttribute('data-thumb-idx'), 10) || 0;
            updateStoryActivePhoto();
        });
    });

    const copyBtn = el.querySelector('[data-copy-share]');
    if (copyBtn && shareUrl) {
        copyBtn.addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(shareUrl);
                copyBtn.textContent = copy.copied;
                setTimeout(() => { copyBtn.textContent = copy.copyLink; }, 2200);
            } catch {
                copyBtn.textContent = shareUrl;
            }
        });
    }

    // Touch swipe inside photo stage
    const imgWrap = el.querySelector('.dp-story-img-wrap');
    if (imgWrap && photos.length > 1) {
        let sx = 0;
        imgWrap.addEventListener('touchstart', (e) => { sx = e.touches[0]?.clientX || 0; }, { passive: true });
        imgWrap.addEventListener('touchend', (e) => {
            const dx = (e.changedTouches[0]?.clientX || 0) - sx;
            if (Math.abs(dx) > 45) stepStoryPhoto(dx < 0 ? 1 : -1);
        }, { passive: true });
    }

    el.classList.add('is-open');
    el.querySelector('.dp-story-close')?.focus({ preventScroll: true });
    document.body.style.overflow = 'hidden';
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
    let visibleFlag = false;
    let typeFlags = { service: true, tfp: true };
    let snapshotReceived = false;
    let activeFilter = 'all';
    let activeSlide = 0;
    let currentSlides = [];
    let featuredEl = null;
    let autoplayTimer = null;
    let isPaused = false;
    let isExpandedOpen = false;
    let deepLinkHandled = false;
    const expandedSet = new Set();

    function getApproved() {
        return reviews.filter(r => r && r.visible === true && typeFlags[r.type === 'tfp' ? 'tfp' : 'service']);
    }

    // The section lower on the home page only repeats the carousel while everything fits into it
    function syncLowerSection(covered) {
        document.getElementById('reviews')?.classList.toggle('is-covered-by-carousel', covered);
    }

    function getFeaturedPool() {
        const approved = getApproved();
        if (!approved.length) return [];
        const pinned = approved.filter(r => r.featured === true);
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
        featuredEl?.querySelector('.dp-rev-progress-fill')?.classList.add('is-paused');
    }

    function restartProgressBar() {
        const fill = featuredEl?.querySelector('.dp-rev-progress-fill');
        if (!fill) return;
        fill.classList.remove('is-running', 'is-paused');
        if (reducedMotion || currentSlides.length <= 1) return;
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

    // Off-screen slides must not take keyboard focus: that would scroll the track out of place
    function syncSlideAccess() {
        featuredEl?.querySelectorAll('.dp-rev-slide').forEach((slide, idx) => {
            slide.inert = idx !== activeSlide;
        });
    }

    function goToSlide(nextIndex) {
        if (!featuredEl || currentSlides.length === 0) return;
        activeSlide = (nextIndex + currentSlides.length) % currentSlides.length;
        const track = featuredEl.querySelector('.dp-rev-track');
        if (track) track.style.transform = `translate3d(-${activeSlide * 100}%, 0, 0)`;
        syncSlideAccess();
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

        const covered = visibleFlag && pool.length > 0 && pool.length === getApproved().length;
        syncLowerSection(covered);
        const allReviewsHref = lang === 'lt' ? '/reviews/' : (lang === 'en' ? '/en/reviews/' : (covered ? '' : '#reviews'));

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
            const cleanLocation = String(rev.location || '').trim();
            const niceDate = formatShortDate(rev.date, copy.intlLocale);
            const metaLine = [typeLabel, cleanLocation, niceDate].filter(Boolean).join(' · ');
            const socialNames = { facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok' };
            const profileLabel = socialNames[rev.socialNetwork] || copy.profileLink;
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
                            <blockquote class="dp-rev-quote">„${escapeReviewText(displayComment)}“</blockquote>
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
                                ${photos.length ? `<button type="button" class="dp-rev-link" data-open-story="${sIdx}">${escapeReviewText(copy.viewGallery)} (${photos.length}) &rarr;</button>` : ''}
                                ${safeLink ? `<a href="${escapeReviewText(safeLink)}" target="_blank" rel="noopener noreferrer" class="dp-rev-link">${escapeReviewText(profileLabel)} &rarr;</a>` : ''}
                            </div>
                        </div>
                    </div>
                    ${galleryHtml}
                </article>
            `;
        }).join('');

        const showAllLink = Boolean(allReviewsHref) && (multi || !covered);
        const footerNavHtml = multi || showAllLink ? `
            <div class="dp-rev-footer-nav">
                <div class="dp-rev-dots" role="tablist" aria-label="${escapeReviewText(copy.sectionTitle)}">
                    ${(multi ? currentSlides : []).map((_, idx) => `
                        <button type="button" class="dp-rev-dot ${idx === activeSlide ? 'is-active' : ''}" data-feat-dot="${idx}" role="tab" aria-selected="${idx === activeSlide}" aria-label="${idx + 1}"></button>
                    `).join('')}
                </div>
                ${showAllLink ? `<a href="${allReviewsHref}" class="dp-rev-link">${escapeReviewText(copy.allReviews)} &rarr;</a>` : ''}
            </div>
            ${multi ? '<div class="dp-rev-progress" aria-hidden="true"><div class="dp-rev-progress-fill"></div></div>' : ''}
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
        syncSlideAccess();

        featuredEl.querySelectorAll('[data-rev-tab]').forEach(tab => {
            tab.addEventListener('click', () => {
                activeFilter = tab.getAttribute('data-rev-tab') || 'all';
                activeSlide = 0;
                isExpandedOpen = false;
                renderFeaturedTop();
            });
        });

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

        featuredEl.querySelectorAll('[data-expand-key]').forEach(btn => {
            btn.addEventListener('click', () => {
                const key = btn.getAttribute('data-expand-key');
                if (expandedSet.has(key)) expandedSet.delete(key);
                else expandedSet.add(key);
                isExpandedOpen = expandedSet.size > 0;
                renderFeaturedTop();
            });
        });

        featuredEl.querySelectorAll('.dp-rev-photo-tile').forEach(btn => {
            btn.addEventListener('click', () => {
                const sIdx = parseInt(btn.getAttribute('data-slide-idx'), 10) || 0;
                const pIdx = parseInt(btn.getAttribute('data-photo-idx'), 10) || 0;
                const rev = currentSlides[sIdx];
                if (rev) openStoryModal(rev, pIdx, copy);
            });
        });
        featuredEl.querySelectorAll('[data-open-story]').forEach(btn => {
            btn.addEventListener('click', () => {
                const sIdx = parseInt(btn.getAttribute('data-open-story'), 10) || 0;
                const rev = currentSlides[sIdx];
                if (rev) openStoryModal(rev, 0, copy);
            });
        });

        featuredEl.onmouseenter = () => { isPaused = true; featuredEl?.querySelector('.dp-rev-progress-fill')?.classList.add('is-paused'); };
        featuredEl.onmouseleave = () => { isPaused = false; if (!isExpandedOpen) startAutoplay(); };
        featuredEl.onfocusin = () => { isPaused = true; featuredEl?.querySelector('.dp-rev-progress-fill')?.classList.add('is-paused'); };
        featuredEl.onfocusout = (e) => {
            if (!featuredEl.contains(e.relatedTarget)) {
                isPaused = false;
                if (!isExpandedOpen) startAutoplay();
            }
        };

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
            const noteEl = card.querySelector('.review-session-note');
            if (noteEl) {
                const badgeText = normalizeMatchText(card.querySelector('.review-badge')?.textContent || '');
                const noteText = noteEl.textContent || '';
                const redundant = isRedundantTag(noteText, card.getAttribute('data-review-type') || '')
                    || (badgeText && badgeText.includes(normalizeMatchText(noteText)));
                noteEl.classList.toggle('is-redundant', redundant);
            }

            const existingWrap = card.querySelector('.dp-rev-card-media');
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
                if (existingWrap) existingWrap.remove();
                return;
            }

            const sig = match.photos.join('|');
            if (existingWrap && existingWrap.dataset.photoSig === sig) return;
            if (existingWrap) existingWrap.remove();

            const wrap = document.createElement('div');
            wrap.className = 'dp-rev-card-media';
            wrap.dataset.photoSig = sig;
            wrap.innerHTML = `
                <div class="dp-rev-photos-strip" data-count="${match.photos.length}">
                    ${match.photos.map((url, idx) => `
                        <button type="button" class="dp-rev-photo-btn" data-idx="${idx}" aria-label="${escapeReviewText(copy.openPhoto)} ${idx + 1}">
                            <img src="${escapeReviewText(url)}" alt="${escapeReviewText(copy.photoAlt)} — ${escapeReviewText(match.rev.clientName || '')}" loading="lazy" referrerpolicy="no-referrer">
                        </button>
                    `).join('')}
                </div>
                <div class="dp-rev-card-media-bar">
                    <span>${escapeReviewText(copy.photoCount(match.photos.length))}</span>
                    <button type="button" class="dp-rev-card-media-open">${escapeReviewText(copy.viewGallery)} &rarr;</button>
                </div>
            `;

            wrap.querySelectorAll('.dp-rev-photo-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const idx = parseInt(btn.getAttribute('data-idx'), 10) || 0;
                    openStoryModal(match.rev, idx, copy);
                });
            });
            wrap.querySelector('.dp-rev-card-media-open')?.addEventListener('click', () => {
                openStoryModal(match.rev, 0, copy);
            });

            const authorBlock = card.querySelector('.review-author-block');
            if (authorBlock && authorBlock.parentNode === card) {
                card.insertBefore(wrap, authorBlock);
            } else {
                card.appendChild(wrap);
            }
        });
    }

    async function maybeOpenSharedReviewLink() {
        if (deepLinkHandled) return;
        const params = new URLSearchParams(window.location.search);
        const requestedId = (params.get('review') || '').trim();
        if (!isValidReviewIdParam(requestedId)) return;

        const match = reviews.find(r => r && r.id === requestedId && r.visible === true);
        if (match) {
            deepLinkHandled = true;
            openStoryModal(match, 0, copy);
            return;
        }
        try {
            const snap = await getDoc(doc(db, 'reviews', requestedId));
            if (snap.exists() && snap.data()?.visible === true) {
                deepLinkHandled = true;
                openStoryModal({ id: snap.id, ...snap.data() }, 0, copy);
            }
        } catch {
            // Silently ignore if review is hidden or missing
        }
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
    subscribeReviewsVisibility((visible, types) => {
        visibleFlag = visible !== false;
        if (types) typeFlags = types;
        renderFeaturedTop();
        scheduleEnhance();
    }, visScope);

    fetchReviewsList().then(list => {
        if (!snapshotReceived && Array.isArray(list)) {
            reviews = list.filter(r => r && r.visible === true);
            renderFeaturedTop();
            scheduleEnhance();
            maybeOpenSharedReviewLink();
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
            maybeOpenSharedReviewLink();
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
