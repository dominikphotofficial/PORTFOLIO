#!/usr/bin/env node
/**
 * DP.PORTFOLIO Automated Gemma Translation & SEO Sync Tool
 *
 * Source language: Lithuanian (lt) at /public/ (no /lt/ prefix, clean folder URLs).
 * Target languages: en (/en/), pl (/pl/), ru (/ru/), kr (/kr/ with html lang="ko").
 *
 * Usage:
 *   node scripts/translate-gemma.js                 # Translate only new/changed LT strings & pages
 *   node scripts/translate-gemma.js --check         # Dry-run report (no writes, no API key needed)
 *   node scripts/translate-gemma.js --seed-cache    # Warm translation-cache.json from existing aligned pages
 *   node scripts/translate-gemma.js --lang=en,pl    # Filter target languages
 *   node scripts/translate-gemma.js --page=services # Filter route (e.g. "/" or "albums/azuolynas")
 *   node scripts/translate-gemma.js --force         # Bypass cache and re-translate selected scope
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import * as cheerio from 'cheerio';
import { GoogleGenAI } from '@google/genai';

dotenv.config({ quiet: true });

export const PROJECT_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export const PUBLIC_DIR = path.join(PROJECT_ROOT, 'public');
export const GLOSSARY_PATH = path.join(PROJECT_ROOT, 'scripts', 'glossary.json');
export const CACHE_PATH = path.join(PROJECT_ROOT, 'scripts', 'translation-cache.json');
export const SCRIPT_JS_PATH = path.join(PUBLIC_DIR, 'script.js');
export const SITEMAP_PATH = path.join(PUBLIC_DIR, 'sitemap.xml');

export const TARGET_LANGS = ['en', 'pl', 'ru', 'kr'];
const EXCLUDED_TOP_DIRS = new Set(['en', 'pl', 'ru', 'kr', 'admin', 'client-gallery', 'form', 'assets']);
const NOINDEX_SITEMAP_ROUTES = new Set(['404', 'review', 'albums/collection', 'form']);
const PL_ONLY_ALBUM_ROUTE = 'albums/wania-honcharuk';

const BLOCK_DESCENDANT_SELECTOR = 'div, section, article, main, aside, header, footer, nav, ul, ol, dl, table, thead, tbody, tr, form, figure, picture, blockquote, h1, h2, h3, h4, h5, h6, p';
const TEXT_ELEMENT_SELECTOR = 'h1, h2, h3, h4, h5, h6, p, li, blockquote, figcaption, label, th, td, dt, dd, button, a, span, option, summary';
const TRANSLATABLE_ATTRS = ['alt', 'aria-label', 'title', 'placeholder', 'data-caption'];

const JSONLD_TEXT_KEYS = new Set([
    'name',
    'description',
    'headline',
    'caption',
    'award',
    'jobTitle',
    'serviceType',
    'text',
    'knowsAbout',
    'addressLocality',
]);

const JSONLD_NON_TRANSLATABLE_VALUES = new Set([
    'DP.PORTFOLIO',
    'Dominikphotofficial',
    'Dominik Šuškevič',
    'DP Corporation',
    'Wfolio',
    'FEST 2026',
    'Frozen Time: What If',
    'Wania Honcharuk',
    'Kaunas',
    'Švenčionėliai',
    'Cirkliškis',
    'Šventa',
    'Žeimenos Žirgai',
    'Ąžuolynas',
    'WINTER | CIRKLIŠKIS',
    'WINTER | ŠVENTA',
    'AUTOSHOW KAUNAS 09.05',
    'CAR MEET | KAUNAS MEGA',
    'NOKA Gathering',
    'BMW E36',
    'Rundāle Palace',
    'IMDb',
    'YouTube',
    'Instagram',
    'TikTok',
    'PayPal',
]);

const META_TRANSLATE_SELECTORS = [
    { type: 'title', selector: 'head > title', attr: null },
    { type: 'meta', selector: 'head > meta[name="description"]', attr: 'content' },
    { type: 'meta', selector: 'head > meta[name="keywords"]', attr: 'content' },
    { type: 'meta', selector: 'head > meta[property="og:title"]', attr: 'content' },
    { type: 'meta', selector: 'head > meta[property="og:description"]', attr: 'content' },
    { type: 'meta', selector: 'head > meta[property="og:image:alt"]', attr: 'content' },
    { type: 'meta', selector: 'head > meta[name="twitter:title"]', attr: 'content' },
    { type: 'meta', selector: 'head > meta[name="twitter:description"]', attr: 'content' },
    { type: 'meta', selector: 'head > meta[name="twitter:image:alt"]', attr: 'content' },
];

export function loadGlossary(glossaryPath = GLOSSARY_PATH) {
    return JSON.parse(fs.readFileSync(glossaryPath, 'utf8'));
}

export function sha256(text) {
    return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex');
}

export function makeCacheKey(sourceText, kind, targetLang, glossaryVersion = '1.0.0') {
    return `${targetLang}:${sha256(`${glossaryVersion}|${kind}|${sourceText}`)}`;
}

export function loadCache(cachePath = CACHE_PATH) {
    if (!fs.existsSync(cachePath)) {
        return { version: 1, updatedAt: null, pageHashes: {}, entries: {} };
    }
    try {
        const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
        return {
            version: parsed.version || 1,
            updatedAt: parsed.updatedAt || null,
            pageHashes: parsed.pageHashes && typeof parsed.pageHashes === 'object' ? parsed.pageHashes : {},
            entries: parsed.entries && typeof parsed.entries === 'object' ? parsed.entries : {},
        };
    } catch {
        return { version: 1, updatedAt: null, pageHashes: {}, entries: {} };
    }
}

export function saveCache(cache, cachePath = CACHE_PATH) {
    const orderedEntries = {};
    for (const key of Object.keys(cache.entries).sort()) {
        orderedEntries[key] = cache.entries[key];
    }
    const orderedPages = {};
    for (const key of Object.keys(cache.pageHashes).sort()) {
        orderedPages[key] = cache.pageHashes[key];
    }
    const payload = {
        version: 1,
        updatedAt: new Date().toISOString(),
        pageHashes: orderedPages,
        entries: orderedEntries,
    };
    fs.writeFileSync(cachePath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
}

/**
 * Discovers all Lithuanian source routes relative to public/.
 * Returns sorted route strings like '', 'about', 'albums/azuolynas', '404'.
 */
export function discoverLtRoutes(publicDir = PUBLIC_DIR) {
    const routes = [];

    function walk(relDir) {
        const absDir = path.join(publicDir, relDir);
        const entries = fs.readdirSync(absDir, { withFileTypes: true });
        for (const entry of entries) {
            if (entry.name.startsWith('.')) continue;
            if (relDir === '' && EXCLUDED_TOP_DIRS.has(entry.name)) continue;

            if (entry.isDirectory()) {
                const nextRel = relDir ? `${relDir}/${entry.name}` : entry.name;
                const indexFile = path.join(publicDir, nextRel, 'index.html');
                if (fs.existsSync(indexFile)) {
                    routes.push(nextRel);
                }
                walk(nextRel);
            }
        }
    }

    if (fs.existsSync(path.join(publicDir, 'index.html'))) {
        routes.push('');
    }
    walk('');

    return routes.sort((a, b) => {
        if (a === '') return -1;
        if (b === '') return 1;
        return a.localeCompare(b);
    });
}

export function routeToFilePath(route, lang = 'lt', publicDir = PUBLIC_DIR) {
    const clean = normalizeRoute(route);
    if (lang === 'lt') {
        return clean ? path.join(publicDir, clean, 'index.html') : path.join(publicDir, 'index.html');
    }
    return clean ? path.join(publicDir, lang, clean, 'index.html') : path.join(publicDir, lang, 'index.html');
}

export function normalizeRoute(route) {
    return String(route || '')
        .replace(/^\/+|\/+$/g, '')
        .replace(/\/index\.html$/i, '')
        .replace(/^index\.html$/i, '');
}

export function buildCanonicalUrl(route, lang = 'lt', domain = 'https://dominikphotofficial.lt') {
    const clean = normalizeRoute(route);
    const base = domain.replace(/\/+$/, '');
    if (lang === 'lt') {
        return clean ? `${base}/${clean}/` : `${base}/`;
    }
    return clean ? `${base}/${lang}/${clean}/` : `${base}/${lang}/`;
}

export function buildRelativeLangPath(route, lang = 'lt') {
    const clean = normalizeRoute(route);
    if (lang === 'lt') {
        return clean ? `/${clean}/` : '/';
    }
    return clean ? `/${lang}/${clean}/` : `/${lang}/`;
}

/**
 * Checks whether a string actually contains human words worth translating.
 */
export function isTranslatableText(raw, glossary) {
    if (typeof raw !== 'string') return false;
    const trimmed = raw.trim();
    if (!trimmed) return false;
    if (trimmed.length === 1 && !/[a-zA-ZąčęėįšųūžĄČĘĖĮŠŲŪŽ]/.test(trimmed)) return false;

    const protectedSet = new Set((glossary?.protectedTerms || []).map((t) => t.trim()));
    if (protectedSet.has(trimmed)) return false;

    // Strip inline placeholders when inspecting content
    const withoutPlaceholders = trimmed
        .replace(/\[\[\/?[a-z]+\d+\]\]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    if (!withoutPlaceholders) return false;
    if (protectedSet.has(withoutPlaceholders)) return false;

    // Emails, handles, URLs, pure numeric counters (e.g. "01 / 05", "15 €", "+370 623 37615", "4K", "16:9")
    if (/^(mailto:|tel:|https?:\/\/|@[\w.-]+$|[\w.+-]+@[\w.-]+\.[a-z]{2,}$)/i.test(withoutPlaceholders)) return false;
    if (/^[+\d\s.,:/|·•×&\-–—()€$%#]+$/.test(withoutPlaceholders)) return false;
    if (/^\d+\s*[Kpx€$%]$/i.test(withoutPlaceholders)) return false;
    if (/^\d+\s*\/\s*\d+$/.test(withoutPlaceholders)) return false;
    if (/^(LT|EN|PL|RU|KR)$/i.test(withoutPlaceholders)) return false;

    // Must contain at least two alphabetic characters or any Lithuanian/Latin word
    return /[a-zA-ZąčęėįšųūžĄČĘĖĮŠŲŪŽ]{2,}/.test(withoutPlaceholders);
}

/**
 * Masks nested inline tags inside a cheerio element as [[t0]]...[[/t0]] or [[v0]]
 * so Gemma can naturally reorder text while keeping exact HTML attributes/links intact.
 */
export function extractMaskedInlineHtml($, $el) {
    const tokens = [];

    function serializeNodes(contents) {
        let out = '';
        contents.each((_, node) => {
            if (node.type === 'text') {
                out += node.data || '';
            } else if (node.type === 'tag') {
                const tagName = (node.name || '').toLowerCase();
                if (tagName === 'svg') {
                    const idx = tokens.length;
                    tokens.push({ type: 'void', html: $.html(node) });
                    out += `[[v${idx}]]`;
                } else if (tagName === 'br' || tagName === 'hr' || tagName === 'img') {
                    const idx = tokens.length;
                    tokens.push({ type: 'void', html: $.html(node) });
                    out += `[[v${idx}]]`;
                } else {
                    const inner = serializeNodes($(node).contents());
                    const attribs = { ...(node.attribs || {}) };
                    const idx = tokens.length;
                    tokens.push({ type: 'wrap', tagName, attribs });
                    out += `[[t${idx}]]${inner}[[/t${idx}]]`;
                }
            }
        });
        return out;
    }

    const raw = serializeNodes($el.contents());
    const leadingMatch = raw.match(/^\s*/);
    const trailingMatch = raw.match(/\s*$/);
    const leadingWs = leadingMatch ? leadingMatch[0] : '';
    const trailingWs = trailingMatch ? trailingMatch[0] : '';
    const core = raw.trim().replace(/[ \t\r\n]+/g, ' ');

    return { core, tokens, leadingWs, trailingWs };
}

function escapeHtmlAttr(val) {
    return String(val)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function escapeHtmlText(val) {
    return String(val)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/**
 * Rewrites masked [[tN]]...[[/tN]] and [[vN]] back to HTML, localizing internal hrefs.
 */
export function restoreMaskedInlineHtml(translatedCore, tokens, lang, glossary, leadingWs = '', trailingWs = '') {
    let html = escapeHtmlText(translatedCore);

    // Build lookup for void and wrap tokens
    for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i];
        if (tok.type === 'void') {
            html = html.split(`[[v${i}]]`).join(tok.html);
        } else {
            const localizedAttribs = { ...tok.attribs };
            if (tok.tagName === 'a' && localizedAttribs.href) {
                localizedAttribs.href = rewriteUrlForLang(localizedAttribs.href, lang, glossary);
            }
            const attrStr = Object.entries(localizedAttribs)
                .map(([k, v]) => ` ${k}="${escapeHtmlAttr(v)}"`)
                .join('');
            html = html
                .split(`[[t${i}]]`).join(`<${tok.tagName}${attrStr}>`)
                .split(`[[/t${i}]]`).join(`</${tok.tagName}>`);
        }
    }

    // Strip any stray unreplaced placeholder tokens if a model dropped a pair
    html = html.replace(/\[\[\/?(?:t|v)\d+\]\]/g, '');
    return `${leadingWs}${html}${trailingWs}`;
}

export function rewriteUrlForLang(rawHref, lang, glossary) {
    if (!rawHref || typeof rawHref !== 'string') return rawHref;
    const href = rawHref.trim();
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) {
        return href;
    }

    // Handle winter location film links on films.dominikphotofficial.lt
    if (href.includes('films.dominikphotofficial.lt/')) {
        if (lang === 'lt') {
            return href.replace(
                /https?:\/\/films\.dominikphotofficial\.lt\/(?:en|pl|ru|kr)\/filmografija\//i,
                'https://films.dominikphotofficial.lt/lt/filmografija/'
            );
        }
        return href.replace(
            /https?:\/\/films\.dominikphotofficial\.lt\/lt\/filmografija\//i,
            'https://films.dominikphotofficial.lt/en/filmografija/'
        );
    }

    // Handle absolute canonical domain links
    if (/^https?:\/\/(?:www\.)?dominikphotofficial\.lt(\/|$)/i.test(href)) {
        const u = new URL(href.replace(/^https?:\/\/www\.dominikphotofficial\.lt/i, 'https://dominikphotofficial.lt'));
        if (/\.(?:jpg|jpeg|png|webp|gif|svg|css|js|json|xml|txt|webmanifest|pdf|ico)$/i.test(u.pathname) || u.pathname.startsWith('/assets/')) {
            return `https://dominikphotofficial.lt${u.pathname}${u.search}${u.hash}`;
        }
        const strippedPath = u.pathname.replace(/^\/(?:en|pl|ru|kr)(?=\/|$)/i, '') || '/';
        if (lang === 'lt') {
            return `https://dominikphotofficial.lt${strippedPath}${u.search}${u.hash}`;
        }
        const prefixed = strippedPath === '/' ? `/${lang}/` : `/${lang}${strippedPath}`;
        return `https://dominikphotofficial.lt${prefixed}${u.search}${u.hash}`;
    }

    // External URLs remain untouched
    if (/^https?:\/\//i.test(href)) return href;

    // Internal root-relative link
    if (href.startsWith('/')) {
        if (/\.(?:jpg|jpeg|png|webp|gif|svg|css|js|json|xml|txt|webmanifest|pdf|ico)$/i.test(href.split(/[?#]/)[0]) || href.startsWith('/assets/')) {
            return href;
        }
        const match = href.match(/^([^?#]*)(.*)$/);
        const cleanPath = (match ? match[1] : href).replace(/^\/(?:en|pl|ru|kr)(?=\/|$)/i, '') || '/';
        const suffix = match ? match[2] : '';
        if (lang === 'lt') {
            return `${cleanPath}${suffix}`;
        }
        return `${cleanPath === '/' ? `/${lang}/` : `/${lang}${cleanPath}`}${suffix}`;
    }

    return href;
}

/**
 * Finds all translatable leaf elements in body without descending into skipped regions.
 */
function findBodyTextElements($) {
    const selected = [];
    const seen = new Set();

    $('body')
        .find(TEXT_ELEMENT_SELECTOR)
        .each((_, el) => {
            const $el = $(el);
            if ($el.closest('script, style, noscript, svg, .nav-panel-langs, .footer-min-langs').length > 0) return;
            const idAttr = $el.attr('id') || '';
            if (idAttr === 'lightbox-counter' || idAttr === 'hero-slide-counter') return;

            // Skip elements that contain block-level descendants or other translatable leaf siblings
            if ($el.find(BLOCK_DESCENDANT_SELECTOR).length > 0) return;

            // If an anchor/button/label contains child spans, buttons, or links, let those inner elements be translated individually
            const tag = (el.name || '').toLowerCase();
            if (tag === 'a' || tag === 'button' || tag === 'label') {
                if ($el.find('span, a, button').length > 0) return;
            } else if ($el.find('a, button, span').length > 0) {
                const hasOnlyInlineRichChildren = $el.children().toArray().every((ch) => {
                    const cn = (ch.name || '').toLowerCase();
                    return cn === 'em' || cn === 'strong' || cn === 'b' || cn === 'i' || cn === 'a' || cn === 'br' || cn === 'svg' || cn === 'small' || cn === 'sup' || cn === 'sub' || cn === 'mark';
                });
                if (!['p', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'figcaption', 'td', 'th', 'dt', 'dd', 'summary'].includes(tag) || !hasOnlyInlineRichChildren) {
                    return;
                }
            }

            // Do not translate child inline nodes if an ancestor rich-text container is already selected
            let ancestor = el.parent;
            while (ancestor && ancestor.name !== 'body') {
                if (seen.has(ancestor)) return;
                ancestor = ancestor.parent;
            }

            seen.add(el);
            selected.push(el);
        });

    return selected;
}

/**
 * Extracts deterministic translatable segments from an LT HTML document.
 * Returns { $, segments } where each segment has:
 *   { id, kind, sourceText, apply(translated), tokens?, leadingWs?, trailingWs?, seedLookup? }
 */
export function extractSegmentsFromHtml(html, glossary, targetLang = null) {
    const $ = cheerio.load(html);
    const segments = [];

    // 1. Head meta segments
    for (const metaSpec of META_TRANSLATE_SELECTORS) {
        const $el = $(metaSpec.selector).first();
        if (!$el.length) continue;
        const val = metaSpec.attr ? $el.attr(metaSpec.attr) : $el.text();
        if (isTranslatableText(val, glossary)) {
            const cleanVal = String(val).trim().replace(/\s+/g, ' ');
            segments.push({
                id: `head:${metaSpec.selector}`,
                kind: 'meta',
                sourceText: cleanVal,
                apply: (translated) => {
                    if (metaSpec.attr) $el.attr(metaSpec.attr, translated);
                    else $el.text(translated);
                },
                readFromTarget: ($t) => {
                    const $tel = $t(metaSpec.selector).first();
                    if (!$tel.length) return null;
                    const tv = metaSpec.attr ? $tel.attr(metaSpec.attr) : $tel.text();
                    return tv ? String(tv).trim().replace(/\s+/g, ' ') : null;
                },
            });
        }
    }

    // 2. Body visible rich-text / leaf elements
    const bodyEls = findBodyTextElements($);
    bodyEls.forEach((el, idx) => {
        const $el = $(el);
        const { core, tokens, leadingWs, trailingWs } = extractMaskedInlineHtml($, $el);
        if (!isTranslatableText(core, glossary)) return;

        const copyKey = $el.attr('data-copy');
        const elId = $el.attr('id');
        const tagName = (el.name || '').toLowerCase();
        const cls = ($el.attr('class') || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.');

        segments.push({
            id: `body:${idx}:${tagName}${cls ? '.' + cls : ''}`,
            kind: tokens.length ? 'html-inline' : 'text',
            sourceText: core,
            tokens,
            leadingWs,
            trailingWs,
            copyKey,
            elId,
            tagName,
            apply: (translated, lang) => {
                if (tokens.length > 0) {
                    $el.html(restoreMaskedInlineHtml(translated, tokens, lang, glossary, leadingWs, trailingWs));
                } else {
                    $el.text(`${leadingWs}${translated}${trailingWs}`);
                }
            },
        });
    });

    // 3. Translatable attributes across elements (alt, aria-label, title, placeholder, data-caption)
    $('*').each((_, el) => {
        const $el = $(el);
        if ($el.closest('script, style, noscript, svg').length > 0) return;
        for (const attr of TRANSLATABLE_ATTRS) {
            const val = $el.attr(attr);
            if (!val) continue;
            const cleanVal = String(val).trim().replace(/\s+/g, ' ');
            if (!isTranslatableText(cleanVal, glossary)) continue;
            // Skip gallery "Cirkliskis 1" style generic photo frame tags if numeric-suffix-only alt? No, keep "Nuotraukos peržiūra" etc. translated,
            // Actually numeric frame alts like "Cirkliskis 1" or "NOKA 3" — translate only if words are LT/translatable, or let cache handle them cleanly!
            segments.push({
                id: `attr:${attr}:${segments.length}`,
                kind: 'attr',
                sourceText: cleanVal,
                apply: (translated) => {
                    $el.attr(attr, translated);
                },
            });
        }
    });

    // 4. JSON-LD textual properties
    $('script[type="application/ld+json"]').each((scriptIdx, scriptEl) => {
        const rawJson = $(scriptEl).html();
        if (!rawJson || !rawJson.trim()) return;
        let parsed;
        try {
            parsed = JSON.parse(rawJson);
        } catch {
            return;
        }

        const refs = [];
        function walkJson(node, keyName = '') {
            if (Array.isArray(node)) {
                node.forEach((item, i) => {
                    if (typeof item === 'string' && keyName === 'knowsAbout' && isTranslatableText(item, glossary)) {
                        refs.push({ parent: node, key: i, value: item.trim() });
                    } else if (item && typeof item === 'object') {
                        walkJson(item, keyName);
                    }
                });
                return;
            }
            if (!node || typeof node !== 'object') return;

            for (const [k, v] of Object.entries(node)) {
                if (typeof v === 'string') {
                    if (
                        JSONLD_TEXT_KEYS.has(k) &&
                        !JSONLD_NON_TRANSLATABLE_VALUES.has(v.trim()) &&
                        isTranslatableText(v, glossary)
                    ) {
                        refs.push({ parent: node, key: k, value: v.trim() });
                    }
                } else if (v && typeof v === 'object') {
                    walkJson(v, k);
                }
            }
        }
        walkJson(parsed);

        refs.forEach((ref, refIdx) => {
            segments.push({
                id: `jsonld:${scriptIdx}:${refIdx}:${ref.key}`,
                kind: 'jsonld',
                sourceText: ref.value,
                apply: (translated) => {
                    ref.parent[ref.key] = translated;
                },
            });
        });

        // Attach finalizer hook on cheerio element via property stored on scriptEl
        scriptEl.__dpParsedJsonLd = parsed;
    });

    // 5. Also ensure any target URL rewriting can run in a separate structural pass
    void targetLang;
    return { $, segments };
}

/**
 * Rewrites HTML structural metadata, SEO tags, canonical, hreflang, language switchers,
 * internal links, winter film links, and JSON-LD URLs/inLanguage for targetLang.
 */
export function applyStructuralLocalization($, route, targetLang, glossary, existingTargetHtml = null) {
    const langCfg = glossary.languages[targetLang];
    const domain = glossary.domain;
    const canonicalUrl = buildCanonicalUrl(route, targetLang, domain);
    const cleanRoute = normalizeRoute(route);

    // 1. <html lang="...">
    $('html').attr('lang', langCfg.htmlLang);

    // 2. Canonical & og:url
    const $canonical = $('head > link[rel="canonical"]').first();
    if ($canonical.length) {
        $canonical.attr('href', canonicalUrl);
    }
    const $ogUrl = $('head > meta[property="og:url"]').first();
    if ($ogUrl.length) {
        $ogUrl.attr('content', canonicalUrl);
    }

    // 2b. Sitemap discovery link (only on indexable pages)
    const robotsMeta = ($('head > meta[name="robots"]').attr('content') || '').toLowerCase();
    if (!robotsMeta.includes('noindex')) {
        const sitemapUrl = `${domain}/sitemap.xml`;
        const $sitemap = $('head > link[rel="sitemap"]').first();
        if ($sitemap.length) {
            $sitemap.attr('type', 'application/xml').attr('title', 'Sitemap').attr('href', sitemapUrl);
        } else if ($canonical.length) {
            $canonical.after(`\n    <link rel="sitemap" type="application/xml" title="Sitemap" href="${sitemapUrl}">`);
        } else {
            $('head').append(`\n    <link rel="sitemap" type="application/xml" title="Sitemap" href="${sitemapUrl}">\n`);
        }
    }

    // 3. hreflang alternates (skip if page has noindex & no alternates like 404, unless alternates already exist)
    const $alternates = $('head > link[rel="alternate"][hreflang]');
    if ($alternates.length > 0) {
        $alternates.each((_, el) => {
            const $link = $(el);
            const hl = ($link.attr('hreflang') || '').toLowerCase();
            if (hl === 'x-default' || hl === 'lt') {
                $link.attr('href', buildCanonicalUrl(route, 'lt', domain));
            } else if (hl === 'ko') {
                $link.attr('href', buildCanonicalUrl(route, 'kr', domain));
            } else if (glossary.languages[hl]) {
                $link.attr('href', buildCanonicalUrl(route, hl, domain));
            }
        });
    }

    // 4. og:locale & og:locale:alternate
    const $ogLocale = $('head > meta[property="og:locale"]').first();
    if ($ogLocale.length) {
        $ogLocale.attr('content', langCfg.ogLocale);
    }
    const $ogAltLocales = $('head > meta[property="og:locale:alternate"]');
    if ($ogAltLocales.length > 0) {
        const otherLocales = Object.values(glossary.languages)
            .filter((cfg) => cfg.code !== targetLang)
            .map((cfg) => cfg.ogLocale);
        $ogAltLocales.each((idx, el) => {
            if (otherLocales[idx]) $(el).attr('content', otherLocales[idx]);
        });
    }

    // 5. Language switchers (.nav-panel-langs and .footer-min-langs)
    $('.nav-panel-langs a, .footer-min-langs a').each((_, el) => {
        const $a = $(el);
        const label = $a.text().trim().toUpperCase();
        const code = label === 'KO' ? 'kr' : label.toLowerCase();
        if (glossary.languages[code]) {
            $a.attr('href', buildRelativeLangPath(route, code));
            if (code === targetLang) $a.addClass('active');
            else $a.removeClass('active');
        }
    });

    // 6. Rewrite remaining links across body (internal pages + films.dominikphotofficial.lt)
    $('a[href]').each((_, el) => {
        const $a = $(el);
        if ($a.closest('.nav-panel-langs, .footer-min-langs').length > 0) return;
        const href = $a.attr('href');
        if (!href) return;
        $a.attr('href', rewriteUrlForLang(href, targetLang, glossary));
    });

    // 7. Update JSON-LD parsed structures (inLanguage, URLs) and write back formatted JSON
    $('script[type="application/ld+json"]').each((_, scriptEl) => {
        const parsed = scriptEl.__dpParsedJsonLd;
        if (!parsed) return;

        function localizeJsonUrls(node) {
            if (Array.isArray(node)) {
                node.forEach(localizeJsonUrls);
                return;
            }
            if (!node || typeof node !== 'object') return;

            if (typeof node.inLanguage === 'string') {
                node.inLanguage = langCfg.htmlLang;
            }

            for (const key of ['@id', 'url', 'item']) {
                if (typeof node[key] !== 'string') continue;
                const val = node[key];
                // Keep global IDs (#website, #organization, the author) identical in every language
                if ([`${domain}/#website`, `${domain}/#organization`, `${domain}/biography/#dominik`].includes(val)) continue;
                if (val.startsWith(domain)) {
                    node[key] = rewriteUrlForLang(val, targetLang, glossary);
                }
            }

            for (const v of Object.values(node)) {
                if (v && typeof v === 'object') localizeJsonUrls(v);
            }
        }

        localizeJsonUrls(parsed);
        $(scriptEl).text(`\n    ${JSON.stringify(parsed, null, 4).split('\n').join('\n    ')}\n    `);
    });

    // 8. Preserve Polish-only "Wania Honcharuk | Warszawa" collaboration tab & section on /pl/index.html
    if (targetLang === 'pl' && cleanRoute === '' && existingTargetHtml) {
        preservePolishCollabBlock($, existingTargetHtml);
    }

    // 9. Preserve separate film link row on EN/PL/RU/KR winter-cirkliskis / winter-sventa if existingTargetHtml has it and LT didn't
    if (
        targetLang !== 'lt' &&
        (cleanRoute === 'albums/winter-cirkliskis' || cleanRoute === 'albums/winter-sventa')
    ) {
        ensureWinterFilmUrls($, targetLang);
    }
}

function ensureWinterFilmUrls($, targetLang) {
    const prefix = targetLang === 'lt' ? '/lt/filmografija/' : '/en/filmografija/';
    $('a[href*="films.dominikphotofficial.lt/"]').each((_, el) => {
        const $a = $(el);
        const href = $a.attr('href') || '';
        $a.attr(
            'href',
            href.replace(/https?:\/\/films\.dominikphotofficial\.lt\/(?:lt|en|pl|ru|kr)\/filmografija\//i, `https://films.dominikphotofficial.lt${prefix}`)
        );
    });
}

function preservePolishCollabBlock($, existingPlHtml) {
    const $existing = cheerio.load(existingPlHtml);
    const $existingSpotlight = $existing('#collab-spotlight').first();
    const $existingTab = $existing('.works-filter-btn[data-works-filter="collab"]').first();
    const $existingSection = $existing('#collab-series').first();

    if ($existingSpotlight.length && $('#collab-spotlight').length === 0) {
        const $servicesOverview = $('#services-overview').first();
        const $tfp = $('#tfp').first();
        if ($servicesOverview.length && $tfp.length) {
            $servicesOverview.replaceWith($existing.html($existingSpotlight));
            $tfp.after(`\n\n        ${$.html($servicesOverview)}`);
        } else if ($servicesOverview.length) {
            $servicesOverview.before(`${$existing.html($existingSpotlight)}\n\n        `);
        }
    }

    if ($existingTab.length && $('.works-filter-btn[data-works-filter="collab"]').length === 0) {
        const $bar = $('.works-filter-bar').first();
        if ($bar.length) {
            $bar.append(`\n                    ${$existing.html($existingTab)}`);
            const $allBtn = $bar.find('[data-works-filter="all"]').first();
            if ($allBtn.length) {
                $allBtn.text($allBtn.text().replace('(20)', '(21)'));
            }
            const $headingDesc = $('.works-showcase-heading p').first();
            if ($headingDesc.length) {
                $headingDesc.text($headingDesc.text().replace(/\b20\b/, '21'));
            }
        }
    }

    if ($existingSection.length && $('#collab-series').length === 0) {
        const $heritage = $('#heritage-series').first();
        if ($heritage.length) {
            $heritage.after(`\n\n        ${$existing.html($existingSection)}`);
        }
    }
}

/**
 * Protects critical personal/brand names from accidental alteration by AI translation.
 */
export function enforceProtectedTerms(translated, sourceText, glossary) {
    if (typeof translated !== 'string') return translated;
    let result = translated;

    // Never allow Lithuanianization or inflection of Dominik Šuškevič
    result = result.replace(/Dominik(?:as|o|ui|ą)?\s+Šuškevič(?:ius|iaus|iui|ių|iumi)?/gi, 'Dominik Šuškevič');
    result = result.replace(/Доминик[а-я]*\s+Шушкевич[а-я]*/gi, 'Dominik Šuškevič');

    // Enforce exact casing on brand tokens present in source
    for (const term of ['DP.PORTFOLIO', 'dominikphotofficial', 'DP Corporation', 'GTM-WMWJWNML', 'FEST 2026', 'Frozen Time: What If', 'Wania Honcharuk', 'Wfolio']) {
        if (sourceText.includes(term)) {
            const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const ciRe = new RegExp(escaped, 'gi');
            result = result.replace(ciRe, term);
        }
    }

    return result.trim();
}

/**
 * Translates a batch of unique source strings via Google GenAI Interactions API (Gemma / Gemini)
 * OR via custom GEMMA_API_ENDPOINT (Ollama / vLLM / OpenAI-compatible / REST).
 */
export async function translateBatch({
    items,
    targetLang,
    glossary,
    apiKey,
    model,
    endpoint,
    maxRetries = 4,
}) {
    if (!items.length) return [];

    const langCfg = glossary.languages[targetLang];
    const termsMap = glossary.terms?.[targetLang] || {};
    const styleRules = [
        ...(glossary.styleRules?.general || []),
        glossary.styleRules?.[targetLang] || '',
    ].filter(Boolean);

    const systemInstruction = [
        `You are a professional literary and photography website translator translating from Lithuanian (lt) to ${langCfg.nativeName} (${targetLang}, HTML lang="${langCfg.htmlLang}").`,
        'Style rules:',
        ...styleRules.map((r) => `- ${r}`),
        `Protected terms (NEVER alter or translate): ${(glossary.protectedTerms || []).join(', ')}`,
        'Domain glossary:',
        ...Object.entries(termsMap).map(([src, dst]) => `- "${src}" => "${dst}"`),
        'Placeholder rules:',
        '- Input strings may contain markup tokens like [[t0]]...[[/t0]] or [[v0]]. Preserve ALL [[tN]], [[/tN]], and [[vN]] tokens verbatim in the right grammatical position.',
        '- Output ONLY a valid JSON array of strings matching the exact length and order of the input array. No markdown fences, no commentary.',
    ].join('\n');

    const inputList = items.map((item) => item.sourceText);
    const userPrompt = `Translate each Lithuanian string in this JSON array into natural ${langCfg.nativeName} (${langCfg.htmlLang}) and return ONLY a JSON array of ${inputList.length} translated strings in identical order:\n${JSON.stringify(inputList, null, 2)}`;

    let lastErr;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            const rawText = endpoint
                ? await callCustomEndpoint({ endpoint, apiKey, model, systemInstruction, userPrompt })
                : await callGoogleGenAi({ apiKey, model, systemInstruction, userPrompt });

            const parsed = parseJsonArrayResponse(rawText, inputList.length);
            return parsed.map((val, idx) => enforceProtectedTerms(String(val), inputList[idx], glossary));
        } catch (err) {
            lastErr = err;
            const retryable = isRetryableError(err);
            if (!retryable || attempt === maxRetries) {
                break;
            }
            const delayMs = Math.min(20000, 1200 * Math.pow(2, attempt) + Math.floor(Math.random() * 400));
            await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
    }

    throw lastErr;
}

function isRetryableError(err) {
    const status = err?.status || err?.statusCode || err?.code;
    if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) return true;
    const msg = String(err?.message || err || '').toLowerCase();
    return (
        msg.includes('429') ||
        msg.includes('rate limit') ||
        msg.includes('quota') ||
        msg.includes('timeout') ||
        msg.includes('econnreset') ||
        msg.includes('etimedout') ||
        msg.includes('temporarily') ||
        msg.includes('json array length mismatch') ||
        msg.includes('invalid json')
    );
}

export function parseJsonArrayResponse(rawText, expectedLength) {
    let cleaned = String(rawText || '').trim();
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

    let parsed;
    try {
        parsed = JSON.parse(cleaned);
    } catch {
        const start = cleaned.indexOf('[');
        const end = cleaned.lastIndexOf(']');
        if (start !== -1 && end > start) {
            try {
                parsed = JSON.parse(cleaned.slice(start, end + 1));
            } catch (e2) {
                throw new Error(`Invalid JSON from Gemma response: ${e2.message}`);
            }
        } else {
            throw new Error(`Invalid JSON from Gemma response (no JSON array found)`);
        }
    }

    if (parsed && !Array.isArray(parsed) && Array.isArray(parsed.translations)) {
        parsed = parsed.translations;
    }

    if (!Array.isArray(parsed)) {
        throw new Error('Invalid JSON from Gemma response: expected array');
    }
    if (parsed.length !== expectedLength) {
        throw new Error(`JSON array length mismatch: expected ${expectedLength}, got ${parsed.length}`);
    }
    return parsed;
}

async function callGoogleGenAi({ apiKey, model, systemInstruction, userPrompt }) {
    const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const schema = {
        type: 'object',
        properties: {
            translations: {
                type: 'array',
                items: { type: 'string' },
            },
        },
        required: ['translations'],
    };

    try {
        const interaction = await ai.interactions.create({
            model,
            input: userPrompt,
            system_instruction: systemInstruction,
            response_format: schema,
            store: false,
        });
        return extractInteractionText(interaction);
    } catch (err) {
        const msg = String(err?.message || '').toLowerCase();
        // Gemma models on Google GenAI may reject system_instruction or JSON response_format on v1beta;
        // cleanly retry via standard interactions.create prompt embedding instructions.
        if (
            err?.status === 400 ||
            msg.includes('developer instruction') ||
            msg.includes('system_instruction') ||
            msg.includes('response_format') ||
            msg.includes('json mode') ||
            msg.includes('not enabled')
        ) {
            const fallback = await ai.interactions.create({
                model,
                input: `${systemInstruction}\n\n${userPrompt}`,
                store: false,
            });
            return extractInteractionText(fallback);
        }
        throw err;
    }
}

function extractInteractionText(interaction) {
    if (!interaction) return '';
    if (typeof interaction.text === 'string' && interaction.text.trim()) return interaction.text;
    const outputs = interaction.outputs || [];
    for (let i = outputs.length - 1; i >= 0; i--) {
        if (outputs[i]?.type === 'text' && typeof outputs[i].text === 'string') {
            return outputs[i].text;
        }
        if (typeof outputs[i]?.content === 'string') {
            return outputs[i].content;
        }
    }
    return '';
}

async function callCustomEndpoint({ endpoint, apiKey, model, systemInstruction, userPrompt }) {
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) {
        headers.Authorization = `Bearer ${apiKey}`;
    }

    let body;
    if (/\/api\/generate\/?$/i.test(endpoint)) {
        // Ollama native API
        body = {
            model,
            system: systemInstruction,
            prompt: userPrompt,
            stream: false,
            options: { temperature: 0.2 },
        };
    } else if (/generateContent/i.test(endpoint)) {
        // Direct REST generateContent endpoint
        if (apiKey) headers['x-goog-api-key'] = apiKey;
        body = {
            contents: [{ role: 'user', parts: [{ text: `${systemInstruction}\n\n${userPrompt}` }] }],
            generationConfig: { temperature: 0.2 },
        };
    } else {
        // OpenAI-compatible (/v1/chat/completions for vLLM, Ollama /v1, LM Studio, HuggingFace Router, etc.)
        body = {
            model,
            temperature: 0.2,
            messages: [
                { role: 'system', content: systemInstruction },
                { role: 'user', content: userPrompt },
            ],
        };
    }

    const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
    });

    if (!res.ok) {
        const text = await res.text().catch(() => '');
        const err = new Error(`Gemma endpoint HTTP ${res.status}: ${text.slice(0, 300)}`);
        err.status = res.status;
        throw err;
    }

    const data = await res.json();
    if (typeof data?.response === 'string') return data.response;
    if (typeof data?.choices?.[0]?.message?.content === 'string') return data.choices[0].message.content;
    if (typeof data?.candidates?.[0]?.content?.parts?.[0]?.text === 'string') return data.candidates[0].content.parts[0].text;
    if (typeof data?.text === 'string') return data.text;
    if (typeof data?.output === 'string') return data.output;
    throw new Error('Unexpected response format from GEMMA_API_ENDPOINT');
}

/**
 * Seeds scripts/translation-cache.json from already aligned existing target HTML pages
 * so unchanged existing pages and strings do not trigger redundant API calls.
 */
export function seedCacheFromExistingPages({
    routes,
    langs = TARGET_LANGS,
    glossary,
    cache,
    publicDir = PUBLIC_DIR,
    scriptJsPath = SCRIPT_JS_PATH,
}) {
    let seededStrings = 0;
    let seededPages = 0;

    for (const route of routes) {
        const ltPath = routeToFilePath(route, 'lt', publicDir);
        if (!fs.existsSync(ltPath)) continue;
        const ltHtml = fs.readFileSync(ltPath, 'utf8');
        const ltHash = sha256(ltHtml);
        const { segments: ltSegs } = extractSegmentsFromHtml(ltHtml, glossary);

        let allLangsPresent = true;
        for (const lang of langs) {
            const tPath = routeToFilePath(route, lang, publicDir);
            if (!fs.existsSync(tPath)) {
                allLangsPresent = false;
                continue;
            }
            const tHtml = fs.readFileSync(tPath, 'utf8');
            const { $: $t, segments: tSegs } = extractSegmentsFromHtml(tHtml, glossary, lang);

            // 1. Seed head meta deterministically by exact selector match
            for (const seg of ltSegs) {
                if (seg.kind === 'meta' && seg.readFromTarget) {
                    const targetVal = seg.readFromTarget($t);
                    if (targetVal) {
                        const key = makeCacheKey(seg.sourceText, seg.kind, lang, glossary.version);
                        if (!cache.entries[key]) {
                            cache.entries[key] = targetVal;
                            seededStrings++;
                        }
                    }
                }
            }

            // 2. Seed body/attr/jsonld segments when counts by kind align cleanly
            for (const kindGroup of [['text', 'html-inline'], ['attr'], ['jsonld']]) {
                const ltGroup = ltSegs.filter((s) => kindGroup.includes(s.kind));
                const tGroup = tSegs.filter((s) => kindGroup.includes(s.kind));
                if (ltGroup.length > 0 && ltGroup.length === tGroup.length) {
                    for (let i = 0; i < ltGroup.length; i++) {
                        const s = ltGroup[i];
                        const tv = tGroup[i].sourceText;
                        if (!tv) continue;
                        const key = makeCacheKey(s.sourceText, s.kind, lang, glossary.version);
                        if (!cache.entries[key]) {
                            cache.entries[key] = tv;
                            seededStrings++;
                        }
                    }
                }
            }
        }

        if (allLangsPresent) {
            cache.pageHashes[normalizeRoute(route) || '/'] = ltHash;
            seededPages++;
        }
    }

    // Also seed cookie consent COPY entries from public/script.js
    if (fs.existsSync(scriptJsPath)) {
        const scriptContent = fs.readFileSync(scriptJsPath, 'utf8');
        const copyData = parseCookieCopyBlock(scriptContent);
        if (copyData?.lt) {
            for (const lang of langs) {
                if (!copyData[lang]) continue;
                for (const [field, ltVal] of Object.entries(copyData.lt)) {
                    const targetVal = copyData[lang][field];
                    if (ltVal && targetVal) {
                        const key = makeCacheKey(ltVal, 'cookie-copy', lang, glossary.version);
                        if (!cache.entries[key]) {
                            cache.entries[key] = targetVal;
                            seededStrings++;
                        }
                    }
                }
            }
        }
    }

    return { seededStrings, seededPages };
}

/**
 * Extracts COPY.{lt,en,pl,ru,kr} object from public/script.js for cookie consent translation sync.
 */
export function parseCookieCopyBlock(scriptContent) {
    const match = scriptContent.match(/const COPY = (\{[\s\S]*?\n\s{4}\});/);
    if (!match) return null;
    try {
        // Parse safe static object literal using Function without executing anything outside object literal
        const obj = new Function(`"use strict"; return (${match[1]});`)();
        return obj && obj.lt ? obj : null;
    } catch {
        return null;
    }
}

export function updateCookieCopyInScript(scriptContent, newCopyObj) {
    const match = scriptContent.match(/(const COPY = )(\{[\s\S]*?\n\s{4}\})(;)/);
    if (!match) return scriptContent;

    const formatLangBlock = (lang, entries) => {
        const lines = Object.entries(entries).map(([k, v]) => {
            const escaped = String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            return `            ${k}: '${escaped}'`;
        });
        return `        ${lang}: {\n${lines.join(',\n')}\n        }`;
    };

    const langBlocks = ['lt', 'en', 'pl', 'ru', 'kr']
        .filter((l) => newCopyObj[l])
        .map((l) => formatLangBlock(l, newCopyObj[l]));

    const replacement = `${match[1]}{\n${langBlocks.join(',\n')}\n    }${match[3]}`;
    return scriptContent.replace(match[0], replacement);
}

/**
 * Regenerates public/sitemap.xml cleanly without www. and without .html extensions.
 * Preserves Polish-only /pl/albums/wania-honcharuk/ and excludes noindex/admin routes.
 */
export function generateSitemapXml(publicDir = PUBLIC_DIR, glossary = loadGlossary(), today = null) {
    const dateStr = today || new Date().toISOString().slice(0, 10);
    const domain = glossary.domain;
    const routes = discoverLtRoutes(publicDir).filter((r) => !NOINDEX_SITEMAP_ROUTES.has(normalizeRoute(r)));
    const allLangs = ['lt', 'en', 'pl', 'ru', 'kr'];

    const getPriorityAndFreq = (route) => {
        const clean = normalizeRoute(route);
        if (!clean) return { changefreq: 'weekly', priority: '1.0' };
        if (clean === 'services' || clean === 'tfp-booking') return { changefreq: 'monthly', priority: '0.9' };
        if (['biography', 'about', 'contacts', 'frozen-time', 'faq'].includes(clean)) return { changefreq: 'monthly', priority: '0.8' };
        if (['privacy-policy', 'terms-of-service'].includes(clean)) return { changefreq: 'yearly', priority: '0.3' };
        return { changefreq: 'monthly', priority: '0.7' };
    };

    const urlBlocks = [];

    for (const route of routes) {
        const { changefreq, priority } = getPriorityAndFreq(route);
        const existingLangs = allLangs.filter((lang) => fs.existsSync(routeToFilePath(route, lang, publicDir)));
        if (!existingLangs.length) continue;

        const alternates = existingLangs
            .map((lang) => {
                const hl = glossary.languages[lang].hreflang;
                return `        <xhtml:link rel="alternate" hreflang="${hl}" href="${buildCanonicalUrl(route, lang, domain)}" />`;
            })
            .concat([`        <xhtml:link rel="alternate" hreflang="x-default" href="${buildCanonicalUrl(route, 'lt', domain)}" />`])
            .join('\n');

        for (const lang of existingLangs) {
            urlBlocks.push([
                '    <url>',
                `        <loc>${buildCanonicalUrl(route, lang, domain)}</loc>`,
                `        <lastmod>${dateStr}</lastmod>`,
                `        <changefreq>${changefreq}</changefreq>`,
                `        <priority>${priority}</priority>`,
                alternates,
                '    </url>',
            ].join('\n'));
        }
    }

    // Preserve PL-only album (/pl/albums/wania-honcharuk/)
    if (fs.existsSync(routeToFilePath(PL_ONLY_ALBUM_ROUTE, 'pl', publicDir))) {
        const plUrl = buildCanonicalUrl(PL_ONLY_ALBUM_ROUTE, 'pl', domain);
        urlBlocks.push([
            '    <url>',
            `        <loc>${plUrl}</loc>`,
            `        <lastmod>${dateStr}</lastmod>`,
            '        <changefreq>monthly</changefreq>',
            '        <priority>0.7</priority>',
            `        <xhtml:link rel="alternate" hreflang="pl" href="${plUrl}" />`,
            `        <xhtml:link rel="alternate" hreflang="x-default" href="${plUrl}" />`,
            '    </url>',
        ].join('\n'));
    }

    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
        '        xmlns:xhtml="http://www.w3.org/1999/xhtml">',
        ...urlBlocks,
        '</urlset>',
        '',
    ].join('\n');
}

export function parseCliArgs(argv = process.argv.slice(2)) {
    const opts = {
        check: false,
        seedCache: false,
        force: false,
        langs: [...TARGET_LANGS],
        page: null,
        batchSize: 20,
    };

    for (const arg of argv) {
        if (arg === '--check') opts.check = true;
        else if (arg === '--seed-cache') opts.seedCache = true;
        else if (arg === '--force') opts.force = true;
        else if (arg.startsWith('--lang=')) {
            opts.langs = arg
                .slice('--lang='.length)
                .split(',')
                .map((s) => s.trim().toLowerCase())
                .filter((s) => TARGET_LANGS.includes(s));
        } else if (arg.startsWith('--page=')) {
            opts.page = normalizeRoute(arg.slice('--page='.length));
        } else if (arg.startsWith('--batch-size=')) {
            const n = Number.parseInt(arg.slice('--batch-size='.length), 10);
            if (Number.isFinite(n) && n > 0) opts.batchSize = n;
        }
    }
    return opts;
}

export async function runTranslationPipeline(options = {}) {
    const {
        check = false,
        seedCache = false,
        force = false,
        langs = TARGET_LANGS,
        page = null,
        batchSize = 20,
        publicDir = PUBLIC_DIR,
        glossaryPath = GLOSSARY_PATH,
        cachePath = CACHE_PATH,
        scriptJsPath = SCRIPT_JS_PATH,
        sitemapPath = SITEMAP_PATH,
        translatorFn = translateBatch,
        logger = console,
    } = options;

    const glossary = loadGlossary(glossaryPath);
    const cache = loadCache(cachePath);
    const allRoutes = discoverLtRoutes(publicDir);
    const selectedRoutes = page !== null ? allRoutes.filter((r) => normalizeRoute(r) === normalizeRoute(page)) : allRoutes;

    if (selectedRoutes.length === 0) {
        throw new Error(`No matching Lithuanian route found for --page=${page}`);
    }

    if (seedCache) {
        const res = seedCacheFromExistingPages({
            routes: selectedRoutes,
            langs,
            glossary,
            cache,
            publicDir,
            scriptJsPath,
        });
        saveCache(cache, cachePath);
        logger.log(`Cache seeded: ${res.seededStrings} string translations across ${res.seededPages} pages saved to ${path.relative(PROJECT_ROOT, cachePath)}.`);
        return { mode: 'seed-cache', ...res };
    }

    // Collect dirty pages (new LT page, edited LT page hash, missing target file, or --force)
    const pagesToProcess = [];
    for (const route of selectedRoutes) {
        const ltPath = routeToFilePath(route, 'lt', publicDir);
        const ltHtml = fs.readFileSync(ltPath, 'utf8');
        const ltHash = sha256(ltHtml);
        const routeKey = normalizeRoute(route) || '/';
        const prevHash = cache.pageHashes[routeKey];

        const dirtyLangs = langs.filter((lang) => {
            if (force) return true;
            const targetPath = routeToFilePath(route, lang, publicDir);
            if (!fs.existsSync(targetPath)) return true;
            return prevHash !== ltHash;
        });

        if (dirtyLangs.length > 0) {
            pagesToProcess.push({ route, routeKey, ltHtml, ltHash, dirtyLangs });
        }
    }

    // Collect unique uncached segments per language across dirty pages + cookie COPY
    const cookieContent = fs.existsSync(scriptJsPath) ? fs.readFileSync(scriptJsPath, 'utf8') : '';
    const cookieCopy = cookieContent ? parseCookieCopyBlock(cookieContent) : null;

    const extractedByRoute = new Map();
    const pendingByLang = Object.fromEntries(langs.map((l) => [l, new Map()]));
    let totalCachedHits = 0;

    for (const pageJob of pagesToProcess) {
        const { segments } = extractSegmentsFromHtml(pageJob.ltHtml, glossary);
        extractedByRoute.set(pageJob.routeKey, segments);

        for (const lang of pageJob.dirtyLangs) {
            for (const seg of segments) {
                const cKey = makeCacheKey(seg.sourceText, seg.kind, lang, glossary.version);
                if (!force && cache.entries[cKey]) {
                    totalCachedHits++;
                } else if (!pendingByLang[lang].has(cKey)) {
                    pendingByLang[lang].set(cKey, {
                        cacheKey: cKey,
                        kind: seg.kind,
                        sourceText: seg.sourceText,
                    });
                }
            }
        }
    }

    if (cookieCopy?.lt) {
        for (const lang of langs) {
            for (const [field, ltVal] of Object.entries(cookieCopy.lt)) {
                const cKey = makeCacheKey(ltVal, 'cookie-copy', lang, glossary.version);
                const hasExistingCopy = Boolean(cookieCopy[lang] && cookieCopy[lang][field]);
                const hasCache = Boolean(cache.entries[cKey]);
                if ((force || (!hasCache && !hasExistingCopy)) && !pendingByLang[lang].has(cKey)) {
                    pendingByLang[lang].set(cKey, {
                        cacheKey: cKey,
                        kind: 'cookie-copy',
                        sourceText: ltVal,
                    });
                }
            }
        }
    }

    const missingCounts = Object.fromEntries(langs.map((l) => [l, pendingByLang[l].size]));
    const totalToTranslate = Object.values(missingCounts).reduce((a, b) => a + b, 0);

    if (check) {
        logger.log('=== DP.PORTFOLIO Gemma Translation Check (--check) ===');
        logger.log(`LT source routes scanned : ${selectedRoutes.length}`);
        logger.log(`Pages needing sync       : ${pagesToProcess.length}`);
        logger.log(`Cache entries stored     : ${Object.keys(cache.entries).length}`);
        for (const lang of langs) {
            logger.log(`  [${lang.toUpperCase()}] New/changed strings to translate: ${missingCounts[lang]}`);
        }
        if (pagesToProcess.length > 0) {
            logger.log(`Routes pending update: ${pagesToProcess.map((p) => p.routeKey).join(', ')}`);
        } else {
            logger.log('All target language pages are up to date with Lithuanian source.');
        }
        return {
            mode: 'check',
            routesScanned: selectedRoutes.length,
            dirtyPages: pagesToProcess.length,
            missingCounts,
            totalToTranslate,
            cachedHits: totalCachedHits,
        };
    }

    const apiKey = process.env.GEMMA_API_KEY || process.env.GEMINI_API_KEY || '';
    const model = process.env.GEMMA_MODEL || 'gemma-3-27b-it';
    const endpoint = process.env.GEMMA_API_ENDPOINT || '';

    if (totalToTranslate > 0 && !apiKey && !endpoint) {
        throw new Error(
            'Missing translation credentials: set GEMMA_API_KEY (or GEMINI_API_KEY) or GEMMA_API_ENDPOINT in your .env file before running npm run translate.'
        );
    }

    let apiCalls = 0;
    let translatedStrings = 0;

    for (const lang of langs) {
        const missingItems = Array.from(pendingByLang[lang].values());
        for (let i = 0; i < missingItems.length; i += batchSize) {
            const batch = missingItems.slice(i, i + batchSize);
            apiCalls++;
            const results = await translatorFn({
                items: batch,
                targetLang: lang,
                glossary,
                apiKey,
                model,
                endpoint,
            });
            batch.forEach((item, idx) => {
                cache.entries[item.cacheKey] = results[idx];
                translatedStrings++;
            });
        }
    }

    // Apply cached/translated segments and write target HTML pages
    let writtenPages = 0;
    for (const pageJob of pagesToProcess) {
        for (const lang of pageJob.dirtyLangs) {
            const targetPath = routeToFilePath(pageJob.route, lang, publicDir);
            const existingTargetHtml = fs.existsSync(targetPath) ? fs.readFileSync(targetPath, 'utf8') : null;
            const { $, segments } = extractSegmentsFromHtml(pageJob.ltHtml, glossary, lang);

            for (const seg of segments) {
                const cKey = makeCacheKey(seg.sourceText, seg.kind, lang, glossary.version);
                const translated = cache.entries[cKey] || seg.sourceText;
                seg.apply(translated, lang);
            }

            applyStructuralLocalization($, pageJob.route, lang, glossary, existingTargetHtml);

            fs.mkdirSync(path.dirname(targetPath), { recursive: true });
            fs.writeFileSync(targetPath, $.html(), 'utf8');
            writtenPages++;
        }

        if (pageJob.dirtyLangs.length === langs.length) {
            cache.pageHashes[pageJob.routeKey] = pageJob.ltHash;
        }
    }

    // Update cookie consent COPY in public/script.js if needed
    if (cookieCopy?.lt && fs.existsSync(scriptJsPath)) {
        const updatedCopy = { ...cookieCopy };
        let changed = false;
        for (const lang of langs) {
            updatedCopy[lang] = { ...(updatedCopy[lang] || {}) };
            for (const [field, ltVal] of Object.entries(cookieCopy.lt)) {
                const cKey = makeCacheKey(ltVal, 'cookie-copy', lang, glossary.version);
                if (cache.entries[cKey] && updatedCopy[lang][field] !== cache.entries[cKey]) {
                    updatedCopy[lang][field] = cache.entries[cKey];
                    changed = true;
                }
            }
        }
        if (changed) {
            fs.writeFileSync(scriptJsPath, updateCookieCopyInScript(cookieContent, updatedCopy), 'utf8');
        }
    }

    // Regenerate sitemap.xml cleanly when full or page updates ran
    if (writtenPages > 0 || force) {
        const sitemapXml = generateSitemapXml(publicDir, glossary);
        fs.writeFileSync(sitemapPath, sitemapXml, 'utf8');
    }

    saveCache(cache, cachePath);

    logger.log(
        `Translation complete: ${writtenPages} pages written, ${translatedStrings} new strings translated (${apiCalls} API batches), ${totalCachedHits} cache hits.`
    );

    return {
        mode: 'translate',
        writtenPages,
        translatedStrings,
        apiCalls,
        cachedHits: totalCachedHits,
    };
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isDirectRun) {
    const opts = parseCliArgs(process.argv.slice(2));
    runTranslationPipeline(opts).catch((err) => {
        console.error(`[translate-gemma] Error: ${err.message}`);
        process.exit(1);
    });
}
