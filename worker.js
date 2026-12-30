// ==============================================================================
// DP.PORTFOLIO - Cloudflare Worker Entry (Static Assets + Clean Redirects + Auth Proxy)
// Canonical domain: https://dominikphotofficial.lt (no www, no .html, LT at root)
// ==============================================================================

const CANONICAL_HOST = 'dominikphotofficial.lt';
const CANONICAL_ORIGIN = `https://${CANONICAL_HOST}`;
const LANG_SUBDOMAIN_RE = /^(en|pl|ru|kr)\.dominikphotofficial\.lt$/i;
const LANG_PREFIX_RE = /^\/(en|pl|ru|kr)(\/.*)?$/i;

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

function mapLegacyAlias(pathname) {
    const langMatch = pathname.match(LANG_PREFIX_RE);
    const prefix = langMatch ? `/${langMatch[1].toLowerCase()}` : '';
    const rest = langMatch ? (langMatch[2] || '/') : pathname;
    const lower = rest.replace(/\/+$/, '').toLowerCase();

    if (lower === '/service' || lower === '/service.html') return `${prefix}/services/`;
    if (lower === '/tfp' || lower === '/tfp.booking' || lower === '/tfp.booking.html') return `${prefix}/tfp-booking/`;
    if (lower === '/albums/frozen-time' || lower === '/album/frozen-time') return `${prefix}/frozen-time/`;
    if (lower.startsWith('/album/')) return `${prefix}/albums/${rest.slice('/album/'.length).replace(/\/+$/, '')}/`;
    return null;
}

// Addresses of the old Google Sites version that search engines still request
const OLD_SITE_PAGES = {
    '/apie-mus': '/about/',
    '/biografija': '/biography/',
    '/kontaktai': '/contacts/',
    '/technine-pagalba': '/contacts/',
    '/privatumo-politika': '/privacy-policy/'
};
const OLD_SITE_EVENTS = [
    ['cirkliskis', 'cirkliskis'],
    ['vdu-botanikos-sodas', 'vdu-sodas'],
    ['m-k-petrausku-namai', 'petrausku-namai'],
    ['moletu-observatorija', 'moletu-observatorija'],
    ['valdovu-rumai', 'valdovu-rumai'],
    ['sirvetos-region', 'sirvetos-parkas']
];

function mapOldSitePage(pathname) {
    const path = pathname.toLowerCase().replace(/[-/]+$/, '');
    if (Object.hasOwn(OLD_SITE_PAGES, path)) return OLD_SITE_PAGES[path];
    if (path.startsWith('/ivykiai/')) {
        const event = OLD_SITE_EVENTS.find(([oldSlug]) => path.startsWith(`/ivykiai/${oldSlug}`));
        if (event) return `/albums/${event[1]}/`;
    }
    // Album addresses are lowercase: /albums/Gandras/ -> /albums/gandras/
    if (/^\/(?:(?:en|pl|ru|kr)\/)?albums\/[a-z0-9-]+\/?$/i.test(pathname) && /[A-Z]/.test(pathname)) return `${path}/`;
    return null;
}

const site = {
    async fetch(request, env) {
        const url = new URL(request.url);
        const host = url.hostname.toLowerCase();
        const pathname = url.pathname;

        // 1. Proxy Firebase Auth endpoints (/__/auth/* and /_/auth/*)
        if (pathname.startsWith('/__/auth/') || pathname.startsWith('/_/auth/')) {
            const targetPath = pathname.startsWith('/_/auth/') ? '/__' + pathname.slice(2) : pathname;
            const targetUrl = `https://tfp-form.firebaseapp.com${targetPath}${url.search}`;
            const proxyHeaders = new Headers(request.headers);
            proxyHeaders.set('host', 'tfp-form.firebaseapp.com');
            proxyHeaders.set('x-forwarded-host', host.includes(CANONICAL_HOST) ? CANONICAL_HOST : 'tfp-form.firebaseapp.com');
            proxyHeaders.set('x-forwarded-proto', 'https');
            return fetch(targetUrl, {
                method: request.method,
                headers: proxyHeaders,
                body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body
            });
        }

        // 2. Canonical host enforcement: www / portfolio / lang subdomains -> https://dominikphotofficial.lt (301)
        if (host.endsWith(CANONICAL_HOST) && host !== CANONICAL_HOST) {
            const langSub = host.match(LANG_SUBDOMAIN_RE);
            let targetPath = toCleanUrlPath(pathname);
            if (langSub && !LANG_PREFIX_RE.test(targetPath)) {
                const langCode = langSub[1].toLowerCase();
                targetPath = `/${langCode}${targetPath === '/' ? '/' : targetPath}`;
            }
            return Response.redirect(`${CANONICAL_ORIGIN}${targetPath}${url.search}`, 301);
        }

        // 3. Block private local files if requested directly
        if (pathname === '/reviews.json' || pathname === '/reviews-visibility.json' || pathname.startsWith('/assets/aistudio')) {
            return new Response('Not Found', { status: 404 });
        }

        // 4. Redirect /lt/* -> root without /lt/ prefix (301)
        if (pathname === '/lt' || pathname === '/lt/' || pathname.startsWith('/lt/')) {
            const clean = toCleanUrlPath(pathname);
            return Response.redirect(`${url.origin}${clean}${url.search}`, 301);
        }

        // 5. Redirect legacy shorthand aliases (301)
        const aliasTarget = mapLegacyAlias(pathname) || mapOldSitePage(pathname);
        if (aliasTarget) {
            return Response.redirect(`${url.origin}${aliasTarget}${url.search}`, 301);
        }

        // 6. Redirect legacy .html URLs -> clean directory trailing-slash URLs (301)
        if (/\.html$/i.test(pathname)) {
            const clean = toCleanUrlPath(pathname);
            return Response.redirect(`${url.origin}${clean}${url.search}`, 301);
        }

        // 7. Handle bare /albums/ and /<lang>/albums/ cleanly
        const bareAlbumsMatch = pathname.match(/^(?:\/(en|pl|ru|kr))?\/albums?\/?$/i);
        if (bareAlbumsMatch) {
            const langPart = bareAlbumsMatch[1] ? `/${bareAlbumsMatch[1].toLowerCase()}/` : '/';
            return Response.redirect(`${url.origin}${langPart}#work-showcase`, 302);
        }

        // 7b. Dynamic client/model form route: /form/<token> -> /form/index.html (200, noindex)
        const isFormRoute = /^\/form(?:\/[a-zA-Z0-9_-]{8,128})?\/?$/.test(pathname);
        if (isFormRoute) {
            const formRes = await env.ASSETS.fetch(new Request(new URL('/form/', request.url), {
                method: 'GET',
                headers: request.headers
            }));
            if (formRes.ok) {
                const headers = new Headers(formRes.headers);
                headers.set('content-type', 'text/html; charset=utf-8');
                headers.set('X-Robots-Tag', 'noindex, nofollow');
                headers.set('Cache-Control', 'no-store');
                return new Response(formRes.body, { status: 200, headers });
            }
        }

        // 8. Delegate to Cloudflare Static Assets (handles /<page>/ -> /<page>/index.html cleanly)
        const assetRes = await env.ASSETS.fetch(request);
        if (assetRes.status === 307 && assetRes.headers.has('location')) {
            // Static Assets adds the trailing slash with a temporary 307; make it permanent for search engines
            const target = new URL(assetRes.headers.get('location'), url);
            if (target.origin === url.origin) return Response.redirect(target.href, 301);
        }
        if (assetRes.status !== 404) {
            const isPrivateUtility = /^\/(?:admin|client-gallery|form)(?:\/|$)/i.test(pathname)
                || /^\/(?:(?:en|pl|ru|kr)\/)?review(?:\/|$)/i.test(pathname);
            if (isPrivateUtility) {
                const headers = new Headers(assetRes.headers);
                headers.set('X-Robots-Tag', 'noindex, nofollow');
                return new Response(assetRes.body, { status: assetRes.status, headers });
            }
            return assetRes;
        }

        const langMatch = pathname.match(LANG_PREFIX_RE);
        const notFoundPath = langMatch ? `/${langMatch[1].toLowerCase()}/404/` : '/404/';
        const notFoundRes = await env.ASSETS.fetch(new Request(new URL(notFoundPath, request.url), {
            method: 'GET',
            headers: request.headers
        }));
        if (notFoundRes.ok) {
            return new Response(notFoundRes.body, {
                status: 404,
                headers: {
                    'content-type': 'text/html; charset=utf-8',
                    'X-Robots-Tag': 'noindex, nofollow'
                }
            });
        }

        return new Response('Puslapis nerastas (404)', {
            status: 404,
            headers: {
                'content-type': 'text/plain; charset=utf-8',
                'X-Robots-Tag': 'noindex, nofollow'
            }
        });
    }
};

// Copies of the site on other hosts (*.workers.dev, preview URLs) stay usable, but only
// https://dominikphotofficial.lt may appear in search results.
export default {
    async fetch(request, env) {
        const response = await site.fetch(request, env);
        const isRedirect = response.status >= 300 && response.status < 400;
        if (isRedirect || new URL(request.url).hostname.toLowerCase() === CANONICAL_HOST) return response;
        const headers = new Headers(response.headers);
        headers.set('X-Robots-Tag', 'noindex, nofollow');
        return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }
};
