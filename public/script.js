// Global error handler to catch cross-origin script errors gracefully
window.addEventListener('error', (event) => {
    if (event.message === 'Script error.' && !event.filename) {
        event.preventDefault();
    }
});

// ==============================================================================
// Firebase Auth Configuration & Initialization Diagnostic Logger
// ==============================================================================
(function runFirebaseAuthDiagnostics() {
    if (typeof window === 'undefined') return;

    window.logFirebaseAuthDiagnostics = function() {
        fetch('/firebase-applet-config.json')
            .then(res => res.json())
            .then(config => {
                const initConfig = window.__FIREBASE_INITIALIZED_CONFIG__ || {};
                const isMatching = initConfig.authDomain === config.authDomain;
                const isDefaultFallback = initConfig.authDomain && initConfig.authDomain.includes('firebaseapp.com');

                const diag = {
                    loadedFromFile: 'firebase-applet-config.json',
                    configAuthDomain: config.authDomain,
                    activeSdkAuthDomain: initConfig.authDomain || 'Loading...',
                    isSynchronized: isMatching,
                    isUsingCachedOrFallback: isDefaultFallback,
                    projectId: config.projectId,
                    targetRedirectUri: `https://${config.authDomain}/__/auth/handler`,
                    targetIframeUri: `https://${config.authDomain}/__/auth/iframe`,
                    targetActionUri: `https://${config.authDomain}/__/auth/action`,
                    oAuthClientId: config.oAuthClientId,
                    windowHostname: window.location.hostname,
                    windowHref: window.location.href,
                    isCanonicalApex: window.location.hostname === 'dominikphotofficial.lt',
                    isLegacyWww: window.location.hostname === 'www.dominikphotofficial.lt',
                    isPrefixSubdomain: window.location.hostname.startsWith('portfolio.'),
                    cachedStorageSession: localStorage.getItem('dp_admin_session') ? 'Active' : 'None',
                    timestamp: new Date().toISOString()
                };

                window.__FIREBASE_ACTIVE_CONFIG__ = diag;
                console.group('%c[Firebase Auth Environment & Config Diagnostics]', 'color: #113939; font-weight: bold; font-size: 13px;');
                console.log('Project ID:', diag.projectId);
                console.log('Config authDomain (File):', diag.configAuthDomain);
                console.log('Active SDK authDomain (Runtime):', diag.activeSdkAuthDomain);
                console.log('Status Synchronized:', isMatching ? 'TAIP (Sutampa)' : 'NE (Nesutampa)');
                console.log('Uses Default/Fallback:', isDefaultFallback ? 'Taip (.firebaseapp.com)' : 'Ne');
                console.log('Auth Redirect URI:', diag.targetRedirectUri);
                console.log('Current Hostname:', diag.windowHostname);
                console.log('Is Canonical Apex:', diag.isCanonicalApex);
                console.groupEnd();
                return diag;
            })
            .catch(err => {
                console.warn('[Firebase Auth Diagnostics] Config fetch notice:', err);
            });
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', window.logFirebaseAuthDiagnostics);
    } else {
        window.logFirebaseAuthDiagnostics();
    }
})();

// ==============================================================================
// Firebase Authentication & Firestore Diagnostic Wrapper
// ==============================================================================
(function installFirebaseAuthDiagnosticWrapper() {
    if (typeof window === 'undefined') return;

    window.wrapAuthCall = async function(actionName, authFn, contextData = {}) {
        const activeDomain = window.__FIREBASE_ACTIVE_CONFIG__?.authDomain ||
                             window.__FIREBASE_INITIALIZED_CONFIG__?.authDomain ||
                             'dominikphotofficial.lt';

        console.group(`%c[Auth Diagnostic Call: ${actionName}]`, 'color: #113939; font-weight: bold; font-size: 12px;');
        console.log('Action:', actionName);
        console.log('Active authDomain:', activeDomain);
        console.log('Current Host:', window.location.hostname);
        console.log('Context Data:', contextData);
        console.groupEnd();

        try {
            const result = await authFn();
            console.info(`%c[Auth Success: ${actionName}]`, 'color: #2E7D32; font-weight: bold;', result);
            return result;
        } catch (err) {
            const errCode = err?.code || 'unknown_code';
            const errMsg = err?.message || String(err);
            const isPermissionError = errMsg.toLowerCase().includes('permission') || errCode.includes('permission');

            console.group(`%c[Auth Diagnostic Error in: ${actionName}]`, 'color: #C62828; font-weight: bold; font-size: 13px;');
            console.error('Error Code:', errCode);
            console.error('Error Message:', errMsg);
            console.error('Active authDomain at failure:', activeDomain);
            console.error('Is Permission Error:', isPermissionError ? 'TAIP' : 'Ne');
            console.error('Full Error Object:', err);
            console.groupEnd();
            throw err;
        }
    };

    window.addEventListener('unhandledrejection', (event) => {
        const reason = event.reason;
        const msg = (reason?.message || String(reason) || '').toLowerCase();
        const code = (reason?.code || '').toLowerCase();

        if (msg.includes('insufficient permissions') || msg.includes('permission-denied') || code.includes('permission-denied')) {
            const activeDomain = window.__FIREBASE_ACTIVE_CONFIG__?.authDomain || 'dominikphotofficial.lt';
            console.group('%c[Firestore Permission Error Intercepted]', 'color: #D32F2F; font-weight: bold; font-size: 13px;');
            console.error('Error Code:', reason?.code || 'permission-denied');
            console.error('Error Message:', reason?.message || reason);
            console.error('Active authDomain:', activeDomain);
            console.groupEnd();
        }
    });

    window.interceptFirebaseError = function(context, err) {
        const activeDomain = window.__FIREBASE_ACTIVE_CONFIG__?.authDomain || 'dominikphotofficial.lt';
        console.group(`%c[Firebase Error in: ${context}]`, 'color: #C62828; font-weight: bold;');
        console.error('Message:', err?.message || err);
        console.error('Code:', err?.code || 'N/A');
        console.error('Active authDomain:', activeDomain);
        console.error('Full Error:', err);
        console.groupEnd();
    };

    window.logPreWriteState = function(operationName, collectionName, payload = {}) {
        let storedSession = null;
        try {
            const raw = localStorage.getItem('dp_admin_session');
            storedSession = raw ? JSON.parse(raw) : null;
        } catch(e) {}

        const currentFirebaseUser = window.firebaseAuthInstance?.currentUser || null;

        const authState = {
            hasLiveFirebaseUser: Boolean(currentFirebaseUser),
            firebaseUid: currentFirebaseUser?.uid || 'None',
            firebaseEmail: currentFirebaseUser?.email || 'None',
            isAnonymous: currentFirebaseUser?.isAnonymous || false,
            storedAdminEmail: storedSession?.email || 'None',
            storedAdminRole: storedSession?.role || 'None',
            effectiveIdentity: currentFirebaseUser?.email || storedSession?.email || 'Anonymous/Unauthenticated'
        };

        const dbStatus = {
            databaseId: 'ai-studio-dpportfoliolt-0d398e5b-e665-43c2-8ab2-94507a3cbbce',
            targetCollection: collectionName,
            operation: operationName,
            isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
            activeAuthDomain: window.__FIREBASE_ACTIVE_CONFIG__?.authDomain || 'dominikphotofficial.lt'
        };

        console.group(`%c[Firestore Pre-Write State Verification: ${operationName}]`, 'color: #113939; font-weight: bold; font-size: 12px;');
        console.log('Target Collection:', collectionName);
        console.log('Effective User Identity:', authState.effectiveIdentity);
        console.log('Live Firebase Auth State (auth.currentUser):', authState);
        console.log('Database Connection Info:', dbStatus);
        console.log('Operation Payload Summary:', payload);
        console.groupEnd();

        return { authState, dbStatus };
    };

    window.__DIAGNOSTIC_OPERATIONS__ = [];
    window.recordDiagnosticOperation = function(name, status, details = {}) {
        const entry = {
            id: Date.now() + Math.random().toString(36).substring(2, 6),
            time: new Date().toLocaleTimeString('lt-LT'),
            timestamp: Date.now(),
            name: name,
            status: status,
            details: details
        };
        window.__DIAGNOSTIC_OPERATIONS__.unshift(entry);
        if (window.__DIAGNOSTIC_OPERATIONS__.length > 5) {
            window.__DIAGNOSTIC_OPERATIONS__.pop();
        }
        if (typeof window.updateDiagnosticDashboardUI === 'function') {
            window.updateDiagnosticDashboardUI();
        }
        return entry;
    };
})();

// Unified Album Footer dynamic loader
(function loadGlobalHelpers() {
    if (!window.mountAlbumFooter && !document.getElementById('dp-album-footer-script')) {
        const scFooter = document.createElement('script');
        scFooter.id = 'dp-album-footer-script';
        scFooter.src = '/album-footer.js';
        scFooter.async = true;
        document.head.appendChild(scFooter);
    }
})();

// The DOM is ready at "interactive", before deferred modules finish loading.
function onDocumentParsed(init) {
    if (document.readyState === "loading") {
        document.addEventListener("readystatechange", init, { once: true });
    } else {
        init();
    }
}

onDocumentParsed(() => {
    const header = document.getElementById("main-header") || document.querySelector("header");
    const heroScroll = document.querySelector(".hero-scroll");
    const heroProgress = document.querySelector(".hero-progress");
    const prefersReducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Wrap hero descriptor words cleanly for sequential 120ms load stagger
    const heroDesc = document.querySelector(".hero-descriptors");
    if (heroDesc && !heroDesc.querySelector(".hero-word")) {
        const parts = heroDesc.textContent.split("·").map(s => s.trim()).filter(Boolean);
        if (parts.length > 1) {
            heroDesc.textContent = "";
            parts.forEach((word, idx) => {
                const span = document.createElement("span");
                span.className = `hero-word hero-word-${idx + 1}`;
                span.textContent = word;
                heroDesc.appendChild(span);
                if (idx < parts.length - 1) {
                    const sep = document.createElement("span");
                    sep.className = `hero-sep hero-sep-${idx + 1}`;
                    sep.setAttribute("aria-hidden", "true");
                    sep.textContent = "·";
                    heroDesc.appendChild(sep);
                }
            });
        }
    }

    let lastScrollY = window.scrollY || window.pageYOffset || 0;
    const handleScroll = () => {
        const y = window.scrollY || window.pageYOffset || 0;
        const delta = y - lastScrollY;
        if (header) {
            header.classList.toggle("scrolled", y > 80);
            if (y <= 80 || document.body.classList.contains("menu-open")) {
                header.classList.remove("header-hidden");
            } else if (y > 120 && delta > 6) {
                header.classList.add("header-hidden");
            } else if (delta < -4) {
                header.classList.remove("header-hidden");
            }
        }
        if (heroScroll) {
            heroScroll.classList.toggle("hidden", y > 40);
        }
        if (heroProgress) {
            heroProgress.classList.toggle("hidden", y > 40);
        }
        lastScrollY = y;
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();

    // Unified Header Drawer Menu
    const burger = document.getElementById("burger-menu") || document.querySelector(".burger");
    const navOverlay = document.getElementById("nav-overlay") || document.querySelector(".nav-overlay");
    const navClose = document.getElementById("nav-close") || document.querySelector(".nav-close");

    const openMenu = () => {
        if (!burger || !navOverlay) return;
        if (header) header.classList.remove("header-hidden");
        burger.classList.add("active");
        burger.setAttribute("aria-expanded", "true");
        navOverlay.classList.add("active");
        navOverlay.setAttribute("aria-hidden", "false");
        document.body.classList.add("menu-open");
    };

    const closeMenu = () => {
        if (!burger || !navOverlay) return;
        burger.classList.remove("active");
        burger.setAttribute("aria-expanded", "false");
        navOverlay.classList.remove("active");
        navOverlay.setAttribute("aria-hidden", "true");
        document.body.classList.remove("menu-open");
    };

    if (burger && navOverlay) {
        burger.addEventListener("click", () => {
            if (navOverlay.classList.contains("active")) {
                closeMenu();
            } else {
                openMenu();
            }
        });
    }

    if (navClose) {
        navClose.addEventListener("click", closeMenu);
    }

    if (navOverlay) {
        navOverlay.addEventListener("click", (e) => {
            if (e.target === navOverlay) closeMenu();
        });
        navOverlay.querySelectorAll(".nav-link").forEach(link => {
            link.addEventListener("click", closeMenu);
        });
    }

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && navOverlay && navOverlay.classList.contains("active")) {
            closeMenu();
        }
    });

    // Subtle 200ms page fade-out on same-origin internal links
    if (!prefersReducedMotion) {
        window.addEventListener("pageshow", () => {
            document.body.classList.remove("page-leaving");
        });
        document.querySelectorAll("a[href]").forEach(link => {
            const href = link.getAttribute("href");
            if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:") || link.target === "_blank") return;
            try {
                const url = new URL(link.href, window.location.href);
                if (url.origin !== window.location.origin) return;
                if (url.pathname === window.location.pathname && url.hash) return;
                link.addEventListener("click", (e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                    e.preventDefault();
                    document.body.classList.add("page-leaving");
                    setTimeout(() => {
                        window.location.href = link.href;
                    }, 200);
                });
            } catch (err) {}
        });
    }

    // Lightbox Photo Viewer: FLIP open/close, directional crossfade+slide, swipe inertia & cursor UI fade
    const albumGalleryImages = document.querySelectorAll(".gallery-item img");
    const galleryImages = albumGalleryImages.length > 0 ? albumGalleryImages : document.querySelectorAll(".dp-carousel-slide img");
    const lightbox = document.getElementById("lightbox");

    if (galleryImages.length > 0 && lightbox) {
        const lightboxImg = document.getElementById("lightbox-img");
        const lightboxCaption = document.getElementById("lightbox-caption");
        const lightboxCounter = document.getElementById("lightbox-counter");
        const closeBtn = document.querySelector(".lightbox-close");
        const prevBtn = document.querySelector(".lightbox-prev");
        const nextBtn = document.querySelector(".lightbox-next");

        let progressBar = lightbox.querySelector(".lightbox-progress-bar");
        if (!progressBar) {
            const progressWrap = document.createElement("div");
            progressWrap.className = "lightbox-progress";
            progressBar = document.createElement("div");
            progressBar.className = "lightbox-progress-bar";
            progressWrap.appendChild(progressBar);
            lightbox.appendChild(progressWrap);
        }

        let currentIndex = 0;
        let animToken = 0;
        let uiIdleTimer = null;
        const imageArray = [];

        const padTwo = (n) => String(n).padStart(2, "0");

        const preloadAdjacent = (idx) => {
            const len = imageArray.length;
            if (len < 2) return;
            [imageArray[(idx - 1 + len) % len], imageArray[(idx + 1) % len]].forEach(src => {
                const img = new Image();
                img.src = src;
            });
        };

        const renderLightboxMeta = (idx) => {
            if (lightboxCounter) {
                lightboxCounter.textContent = `${padTwo(idx + 1)} / ${padTwo(imageArray.length)}`;
            }
            if (lightboxCaption) {
                const srcEl = galleryImages[idx];
                const captionText = (srcEl && (srcEl.getAttribute("data-caption") || "")) || "";
                lightboxCaption.textContent = captionText;
            }
            if (progressBar) {
                progressBar.style.width = `${((idx + 1) / imageArray.length) * 100}%`;
            }
            preloadAdjacent(idx);
        };

        const wakeLightboxUI = () => {
            lightbox.classList.remove("ui-idle");
            clearTimeout(uiIdleTimer);
            if (!prefersReducedMotion && lightbox.classList.contains("active")) {
                uiIdleTimer = setTimeout(() => {
                    const focusedInside = lightbox.querySelector(":hover, :focus");
                    if (!focusedInside) lightbox.classList.add("ui-idle");
                }, 2200);
            }
        };

        const clearImgInlineMotion = () => {
            lightboxImg.style.transition = "";
            lightboxImg.style.transform = "";
            lightboxImg.style.opacity = "";
            lightboxImg.style.willChange = "";
        };

        const openLightboxAt = (index, sourceImg) => {
            const token = ++animToken;
            currentIndex = index;
            const firstRect = sourceImg.getBoundingClientRect();

            clearImgInlineMotion();
            lightboxImg.src = imageArray[currentIndex];
            lightboxImg.alt = sourceImg.alt || "";
            renderLightboxMeta(currentIndex);
            document.body.style.overflow = "hidden";
            lightbox.classList.add("active");
            lightbox.setAttribute("aria-hidden", "false");
            wakeLightboxUI();

            if (prefersReducedMotion || !firstRect.width) return;

            const runFlipIn = () => {
                if (token !== animToken || !lightbox.classList.contains("active")) return;
                const lastRect = lightboxImg.getBoundingClientRect();
                if (!lastRect.width || !lastRect.height) return;

                const dx = (firstRect.left + firstRect.width / 2) - (lastRect.left + lastRect.width / 2);
                const dy = (firstRect.top + firstRect.height / 2) - (lastRect.top + lastRect.height / 2);
                const scale = Math.min(firstRect.width / lastRect.width, firstRect.height / lastRect.height);

                lightboxImg.style.willChange = "transform";
                lightboxImg.style.transition = "none";
                lightboxImg.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`;
                lightboxImg.getBoundingClientRect();

                requestAnimationFrame(() => {
                    if (token !== animToken) return;
                    lightboxImg.style.transition = "transform 400ms var(--ease), opacity 350ms var(--ease)";
                    lightboxImg.style.transform = "translate3d(0, 0, 0) scale(1)";
                    setTimeout(() => {
                        if (token === animToken) clearImgInlineMotion();
                    }, 420);
                });
            };

            if (lightboxImg.complete && lightboxImg.naturalWidth > 0) {
                runFlipIn();
            } else {
                lightboxImg.addEventListener("load", runFlipIn, { once: true });
            }
        };

        const switchPhoto = (direction) => {
            if (!imageArray.length) return;
            const token = ++animToken;
            currentIndex = (currentIndex + direction + imageArray.length) % imageArray.length;
            wakeLightboxUI();

            if (prefersReducedMotion) {
                lightboxImg.src = imageArray[currentIndex];
                lightboxImg.alt = galleryImages[currentIndex]?.alt || "";
                renderLightboxMeta(currentIndex);
                return;
            }

            const outOffset = direction > 0 ? -28 : 28;
            const inOffset = direction > 0 ? 28 : -28;
            lightboxImg.style.willChange = "transform, opacity";
            lightboxImg.style.transition = "transform 170ms var(--ease), opacity 170ms var(--ease)";
            lightboxImg.style.opacity = "0";
            lightboxImg.style.transform = `translate3d(${outOffset}px, 0, 0)`;

            setTimeout(() => {
                if (token !== animToken) return;
                const finishSwap = () => {
                    if (token !== animToken) return;
                    lightboxImg.style.transition = "none";
                    lightboxImg.style.opacity = "0";
                    lightboxImg.style.transform = `translate3d(${inOffset}px, 0, 0)`;
                    lightboxImg.getBoundingClientRect();
                    requestAnimationFrame(() => {
                        if (token !== animToken) return;
                        lightboxImg.style.transition = "transform 350ms var(--ease), opacity 350ms var(--ease)";
                        lightboxImg.style.opacity = "1";
                        lightboxImg.style.transform = "translate3d(0, 0, 0)";
                        setTimeout(() => {
                            if (token === animToken) clearImgInlineMotion();
                        }, 370);
                    });
                };

                lightboxImg.src = imageArray[currentIndex];
                lightboxImg.alt = galleryImages[currentIndex]?.alt || "";
                renderLightboxMeta(currentIndex);

                if (lightboxImg.complete && lightboxImg.naturalWidth > 0) {
                    finishSwap();
                } else {
                    lightboxImg.addEventListener("load", finishSwap, { once: true });
                }
            }, 160);
        };

        const closeL = () => {
            const token = ++animToken;
            clearTimeout(uiIdleTimer);
            const thumb = galleryImages[currentIndex];
            const thumbSlide = thumb ? thumb.closest(".dp-carousel-slide") : null;
            const thumbRect = thumb ? thumb.getBoundingClientRect() : null;
            const currentRect = lightboxImg.getBoundingClientRect();
            const thumbVisible = Boolean(
                thumbRect &&
                (!thumbSlide || thumbSlide.classList.contains("is-active")) &&
                thumbRect.width > 0 &&
                thumbRect.bottom > -80 &&
                thumbRect.top < window.innerHeight + 80
            );

            if (!prefersReducedMotion && thumbVisible && currentRect.width > 0) {
                const dx = (thumbRect.left + thumbRect.width / 2) - (currentRect.left + currentRect.width / 2);
                const dy = (thumbRect.top + thumbRect.height / 2) - (currentRect.top + currentRect.height / 2);
                const scale = Math.min(thumbRect.width / currentRect.width, thumbRect.height / currentRect.height);

                lightboxImg.style.willChange = "transform";
                lightboxImg.style.transition = "transform 400ms var(--ease), opacity 350ms var(--ease)";
                lightboxImg.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`;
            }

            lightbox.classList.remove("active");
            lightbox.classList.remove("ui-idle");
            lightbox.setAttribute("aria-hidden", "true");

            setTimeout(() => {
                if (token !== animToken) return;
                document.body.style.overflow = "";
                clearImgInlineMotion();
            }, prefersReducedMotion ? 180 : 400);
        };

        galleryImages.forEach((img, index) => {
            imageArray.push(img.src);
            img.addEventListener("click", () => openLightboxAt(index, img));
        });

        if (closeBtn) closeBtn.addEventListener("click", closeL);
        lightbox.addEventListener("click", (e) => {
            if (e.target === lightbox) closeL();
        });
        lightbox.addEventListener("mousemove", wakeLightboxUI, { passive: true });
        lightbox.addEventListener("pointerdown", wakeLightboxUI, { passive: true });

        if (nextBtn) nextBtn.addEventListener("click", () => switchPhoto(1));
        if (prevBtn) prevBtn.addEventListener("click", () => switchPhoto(-1));

        document.addEventListener("keydown", (e) => {
            if (!lightbox.classList.contains("active")) return;
            wakeLightboxUI();
            if (e.key === "Escape") closeL();
            if (e.key === "ArrowRight") switchPhoto(1);
            if (e.key === "ArrowLeft") switchPhoto(-1);
        });

        // Mobile swipe with drag feedback & velocity inertia
        let touchStartX = 0;
        let touchStartY = 0;
        let touchStartTime = 0;
        let touchDeltaX = 0;
        let isDraggingX = false;

        lightbox.addEventListener("touchstart", (e) => {
            if (!lightbox.classList.contains("active") || e.touches.length !== 1) return;
            touchStartX = e.touches[0].clientX;
            touchStartY = e.touches[0].clientY;
            touchStartTime = Date.now();
            touchDeltaX = 0;
            isDraggingX = false;
            wakeLightboxUI();
        }, { passive: true });

        lightbox.addEventListener("touchmove", (e) => {
            if (!lightbox.classList.contains("active") || e.touches.length !== 1) return;
            const dx = e.touches[0].clientX - touchStartX;
            const dy = e.touches[0].clientY - touchStartY;
            if (!isDraggingX) {
                if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
                    isDraggingX = true;
                    lightboxImg.style.willChange = "transform, opacity";
                    lightboxImg.style.transition = "none";
                } else {
                    return;
                }
            }
            touchDeltaX = dx;
            lightboxImg.style.transform = `translate3d(${dx}px, 0, 0)`;
            lightboxImg.style.opacity = String(Math.max(0.45, 1 - Math.abs(dx) / 480));
        }, { passive: true });

        lightbox.addEventListener("touchend", () => {
            if (!isDraggingX) return;
            isDraggingX = false;
            const dt = Math.max(16, Date.now() - touchStartTime);
            const velocity = touchDeltaX / dt;
            const projected = touchDeltaX + velocity * 120;

            if (Math.abs(projected) > 65) {
                switchPhoto(projected < 0 ? 1 : -1);
            } else {
                lightboxImg.style.transition = "transform 300ms var(--ease), opacity 300ms var(--ease)";
                lightboxImg.style.transform = "translate3d(0, 0, 0)";
                lightboxImg.style.opacity = "1";
                setTimeout(clearImgInlineMotion, 310);
            }
        }, { passive: true });
    }

    // Hero Photo Slideshow (5s auto-advance, interactive thumbnails, zero layout jump, pause on hover)
    const heroSection = document.querySelector(".hero");
    const heroSlides = document.querySelectorAll(".hero-slide");
    const progressLines = document.querySelectorAll(".hero-progress-line");
    const heroThumbs = document.querySelectorAll(".hero-thumb");
    const heroCaptionEl = document.getElementById("hero-slide-caption");
    const heroCounterEl = document.getElementById("hero-slide-counter");
    const heroPrevBtn = document.querySelector(".hero-prev");
    const heroNextBtn = document.querySelector(".hero-next");
    const heroStageEl = document.querySelector(".hero-stage");
    const heroViewportEl = document.querySelector(".hero-slideshow-viewport");

    if (heroSlides.length > 1) {
        let heroIdx = 0;
        let heroTimer = null;

        const getSlideImg = (slide) => (slide && slide.tagName === "IMG" ? slide : slide?.querySelector("img"));

        const syncHeroStageGeometry = (slide, activeIndex) => {
            if (!heroSection || !slide) return;
            const imgEl = getSlideImg(slide);
            const natW = Number(imgEl?.getAttribute("width")) || imgEl?.naturalWidth || 1200;
            const natH = Number(imgEl?.getAttribute("height")) || imgEl?.naturalHeight || 800;
            heroSection.setAttribute("data-layout", natW / natH < 1 ? "portrait" : "landscape");
            heroSection.style.setProperty("--hero-progress", String((activeIndex + 1) / heroSlides.length));
        };

        const preloadHeroSlide = (idx) => {
            const slide = heroSlides[idx % heroSlides.length];
            const imgEl = getSlideImg(slide);
            if (!imgEl) return;
            const src = imgEl.currentSrc || imgEl.getAttribute("src");
            if (!src) return;
            const pre = new Image();
            pre.src = src;
            if (typeof pre.decode === "function") pre.decode().catch(() => {});
        };

        const restartActiveLineAnim = (nextIdx) => {
            progressLines.forEach((line, i) => {
                line.classList.remove("active");
                if (i === (nextIdx % progressLines.length)) {
                    void line.offsetWidth;
                    line.classList.add("active");
                }
            });
            heroThumbs.forEach((thumb, i) => {
                thumb.classList.toggle("active", i === (nextIdx % heroThumbs.length));
            });
        };

        const animateMetaSwap = (el, newText) => {
            if (!el) return;
            el.classList.remove("is-swapping");
            el.textContent = newText;
            void el.offsetWidth;
            el.classList.add("is-swapping");
        };

        const setHeroSlide = (rawIdx) => {
            const nextIdx = (rawIdx + heroSlides.length) % heroSlides.length;
            if (nextIdx === heroIdx) return;
            const prevIdx = heroIdx;
            heroSlides.forEach(s => s.classList.remove("was-active", "is-entering"));
            heroSlides[prevIdx].classList.remove("active");
            heroSlides[prevIdx].classList.add("was-active");

            heroIdx = nextIdx;
            syncHeroStageGeometry(heroSlides[nextIdx], nextIdx);

            const nextSlide = heroSlides[nextIdx];
            nextSlide.classList.add("active", "is-entering");
            restartActiveLineAnim(nextIdx);

            animateMetaSwap(heroCounterEl, `${String(nextIdx + 1).padStart(2, "0")} / ${String(heroSlides.length).padStart(2, "0")}`);
            animateMetaSwap(heroCaptionEl, nextSlide.getAttribute("data-caption") || "");

            preloadHeroSlide(nextIdx + 1);
        };

        const startHeroTimer = () => {
            if (heroStageEl) heroStageEl.classList.remove("is-paused");
            if (prefersReducedMotion) return;
            if (heroTimer) clearInterval(heroTimer);
            heroTimer = setInterval(() => {
                setHeroSlide(heroIdx + 1);
            }, 5000);
        };

        const stopHeroTimer = () => {
            if (heroStageEl) heroStageEl.classList.add("is-paused");
            if (heroTimer) {
                clearInterval(heroTimer);
                heroTimer = null;
            }
        };

        progressLines.forEach((btn, idx) => {
            btn.addEventListener("click", () => {
                setHeroSlide(idx);
                startHeroTimer();
            });
        });
        heroThumbs.forEach((btn, idx) => {
            btn.addEventListener("click", () => {
                setHeroSlide(idx);
                startHeroTimer();
            });
        });
        if (heroViewportEl) {
            heroViewportEl.addEventListener("click", () => {
                if (window.innerWidth >= 960) {
                    setHeroSlide(heroIdx + 1);
                    startHeroTimer();
                }
            });
        }
        if (heroPrevBtn) {
            heroPrevBtn.addEventListener("click", () => {
                setHeroSlide(heroIdx - 1);
                startHeroTimer();
            });
        }
        if (heroNextBtn) {
            heroNextBtn.addEventListener("click", () => {
                setHeroSlide(heroIdx + 1);
                startHeroTimer();
            });
        }
        if (heroStageEl) {
            heroStageEl.addEventListener("mouseenter", stopHeroTimer);
            heroStageEl.addEventListener("mouseleave", startHeroTimer);
        }

        syncHeroStageGeometry(heroSlides[0], 0);
        preloadHeroSlide(1);

        // Hold the entrance (see "Home Hero Entrance" in style.css) until the first photo
        // has arrived, so it never plays over an empty frame. Capped so it cannot get stuck.
        const firstHeroImg = getSlideImg(heroSlides[0]);
        if (heroSection && firstHeroImg && !firstHeroImg.complete && !prefersReducedMotion) {
            const releaseHeroEntrance = () => {
                if (!heroSection.classList.contains("is-photo-pending")) return;
                heroSection.classList.remove("is-photo-pending");
                if (heroTimer) startHeroTimer();
            };
            heroSection.classList.add("is-photo-pending");
            firstHeroImg.addEventListener("load", releaseHeroEntrance, { once: true });
            firstHeroImg.addEventListener("error", releaseHeroEntrance, { once: true });
            setTimeout(releaseHeroEntrance, 4000);
        }
        startHeroTimer();
    }

    // Soft Fade-In for Lazy-Loaded Portfolio & Album Images
    const lazyImages = document.querySelectorAll("img[loading='lazy']");
    lazyImages.forEach(img => {
        if (img.classList.contains("hero-slide") || img.closest(".hero-slide") || img.closest(".dp-carousel")) return;
        if (!img.hasAttribute("decoding")) img.setAttribute("decoding", "async");
        if (img.complete && img.naturalWidth > 0) {
            img.classList.add("img-loaded");
            return;
        }
        img.classList.add("dp-lazy");
        const markLoaded = () => img.classList.add("img-loaded");
        img.addEventListener("load", markLoaded, { once: true });
        img.addEventListener("error", markLoaded, { once: true });
    });
    setTimeout(() => {
        document.querySelectorAll("img.dp-lazy:not(.img-loaded)").forEach(img => {
            if (img.complete) img.classList.add("img-loaded");
        });
    }, 1500);

    // Leave content visible by default. Only animate offscreen, measurable elements.
    if (!prefersReducedMotion && 'IntersectionObserver' in window) {
        const observer = new IntersectionObserver((entries, obs) => {
            let cardStep = 0;
            entries.filter(entry => entry.isIntersecting).forEach(({ target: el }) => {
                const isGridUnit = el.classList.contains("album-card") || el.classList.contains("gallery-item");
                if (isGridUnit) {
                    el.style.transitionDelay = `${Math.min(cardStep++, 3) * 80}ms`;
                    setTimeout(() => { el.style.transitionDelay = ""; }, 900);
                }
                el.classList.remove("reveal-pending");
                obs.unobserve(el);
            });
        });

        const targets = ".fade-in-up, .reveal, main .page-section, main .card-surface, main .section-heading-group";
        document.querySelectorAll(targets).forEach(el => {
            if (el.classList.contains("visible")) return;
            const rect = el.getBoundingClientRect();
            if (rect.height > 0 && rect.top >= window.innerHeight) {
                observer.observe(el);
                el.classList.add("reveal-pending");
            }
        });
    }

    // Single-Stage Auto-Changing Photo Carousels with One-Line Thumbnail Strip (TFP & Mano darbai)
    document.querySelectorAll(".dp-carousel").forEach(carousel => {
        const viewport = carousel.querySelector(".dp-carousel-viewport");
        const slides = Array.from(carousel.querySelectorAll(".dp-carousel-slide"));
        const prevBtn = carousel.querySelector(".dp-carousel-prev");
        const nextBtn = carousel.querySelector(".dp-carousel-next");
        const footer = carousel.querySelector(".dp-carousel-footer");
        if (!viewport || slides.length === 0) return;

        const AUTO_INTERVAL_MS = 4500;
        let activeIndex = 0;
        let autoTimer = null;
        let isHovered = false;
        let isFocused = false;
        let isInView = true;
        let pausedUntil = 0;

        // Ensure counter & hairline progress indicator inside stage
        let counterEl = viewport.querySelector(".dp-carousel-counter");
        if (!counterEl) {
            counterEl = document.createElement("div");
            counterEl.className = "dp-carousel-counter";
            counterEl.setAttribute("aria-live", "polite");
            viewport.appendChild(counterEl);
        }

        let progressFill = viewport.querySelector(".dp-carousel-progress-fill");
        if (!progressFill) {
            const progressWrap = document.createElement("div");
            progressWrap.className = "dp-carousel-progress";
            progressWrap.setAttribute("aria-hidden", "true");
            progressFill = document.createElement("div");
            progressFill.className = "dp-carousel-progress-fill";
            progressWrap.appendChild(progressFill);
            viewport.appendChild(progressWrap);
        }

        // Build one-line thumbnail selector strip in footer
        let thumbsWrap = footer ? footer.querySelector(".dp-carousel-thumbs") : null;
        if (footer && !thumbsWrap) {
            thumbsWrap = document.createElement("div");
            thumbsWrap.className = "dp-carousel-thumbs";
            thumbsWrap.setAttribute("role", "tablist");
            thumbsWrap.setAttribute("aria-label", carousel.getAttribute("aria-label") || "Nuotraukų pasirinkimas");
            footer.prepend(thumbsWrap);
        }

        const padTwo = (n) => String(n).padStart(2, "0");

        const thumbs = [];
        if (thumbsWrap) {
            thumbsWrap.innerHTML = "";
            slides.forEach((slide, idx) => {
                const srcImg = slide.querySelector("img");
                const thumbBtn = document.createElement("button");
                thumbBtn.type = "button";
                thumbBtn.className = "dp-carousel-thumb" + (idx === 0 ? " active" : "");
                thumbBtn.setAttribute("role", "tab");
                thumbBtn.setAttribute("aria-label", `Rodyti nuotrauką ${idx + 1} iš ${slides.length}`);
                thumbBtn.setAttribute("aria-selected", idx === 0 ? "true" : "false");

                if (srcImg) {
                    const thumbImg = document.createElement("img");
                    thumbImg.src = srcImg.currentSrc || srcImg.getAttribute("src") || "";
                    thumbImg.alt = srcImg.getAttribute("alt") || `Nuotrauka ${idx + 1}`;
                    thumbImg.decoding = "async";
                    if (srcImg.style.objectPosition) {
                        thumbImg.style.objectPosition = srcImg.style.objectPosition;
                    }
                    thumbBtn.appendChild(thumbImg);
                }

                thumbBtn.addEventListener("click", () => {
                    pausedUntil = Date.now() + 6500;
                    goToSlide(idx);
                });
                thumbsWrap.appendChild(thumbBtn);
                thumbs.push(thumbBtn);
            });
        }

        const syncControls = () => {
            const multi = slides.length > 1;
            if (prevBtn) prevBtn.hidden = !multi;
            if (nextBtn) nextBtn.hidden = !multi;
            if (thumbsWrap) thumbsWrap.hidden = !multi;
            if (counterEl) {
                counterEl.textContent = `${padTwo(activeIndex + 1)} / ${padTwo(slides.length)}`;
            }
            if (progressFill) {
                progressFill.style.width = `${((activeIndex + 1) / slides.length) * 100}%`;
            }

            slides.forEach((slide, idx) => {
                const isActive = idx === activeIndex;
                slide.classList.toggle("is-active", isActive);
                slide.setAttribute("aria-hidden", isActive ? "false" : "true");
            });

            thumbs.forEach((thumb, idx) => {
                const isActive = idx === activeIndex;
                thumb.classList.toggle("active", isActive);
                thumb.setAttribute("aria-selected", isActive ? "true" : "false");
            });
        };

        const goToSlide = (idx) => {
            const safeIdx = ((idx % slides.length) + slides.length) % slides.length;
            activeIndex = safeIdx;
            syncControls();
        };

        if (prevBtn) {
            prevBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                pausedUntil = Date.now() + 6500;
                goToSlide(activeIndex - 1);
            });
        }

        if (nextBtn) {
            nextBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                pausedUntil = Date.now() + 6500;
                goToSlide(activeIndex + 1);
            });
        }

        // Touch swipe support on showcase viewport
        let touchStartX = 0;
        let touchStartY = 0;
        viewport.addEventListener("touchstart", (e) => {
            if (e.touches.length !== 1) return;
            touchStartX = e.touches[0].clientX;
            touchStartY = e.touches[0].clientY;
            pausedUntil = Date.now() + 6500;
        }, { passive: true });

        viewport.addEventListener("touchend", (e) => {
            if (!e.changedTouches || e.changedTouches.length === 0) return;
            const dx = e.changedTouches[0].clientX - touchStartX;
            const dy = e.changedTouches[0].clientY - touchStartY;
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
                pausedUntil = Date.now() + 6500;
                goToSlide(dx < 0 ? activeIndex + 1 : activeIndex - 1);
            }
        }, { passive: true });

        // Keyboard navigation when focused inside carousel
        carousel.addEventListener("keydown", (e) => {
            if (e.key === "ArrowLeft") {
                e.preventDefault();
                pausedUntil = Date.now() + 6500;
                goToSlide(activeIndex - 1);
            } else if (e.key === "ArrowRight") {
                e.preventDefault();
                pausedUntil = Date.now() + 6500;
                goToSlide(activeIndex + 1);
            }
        });

        carousel.addEventListener("pointerenter", () => { isHovered = true; });
        carousel.addEventListener("pointerleave", () => { isHovered = false; });
        carousel.addEventListener("focusin", () => { isFocused = true; });
        carousel.addEventListener("focusout", () => {
            setTimeout(() => {
                isFocused = carousel.contains(document.activeElement);
            }, 0);
        });

        if ("IntersectionObserver" in window) {
            const io = new IntersectionObserver((entries) => {
                entries.forEach(entry => {
                    isInView = entry.isIntersecting;
                });
            }, { threshold: 0.2 });
            io.observe(carousel);
        }

        if (!prefersReducedMotion && slides.length > 1) {
            autoTimer = window.setInterval(() => {
                if (!document.body.contains(carousel)) {
                    window.clearInterval(autoTimer);
                    return;
                }
                const lightboxActive = lightbox && lightbox.classList.contains("active");
                if (document.hidden || !isInView || isHovered || isFocused || lightboxActive || Date.now() < pausedUntil) {
                    return;
                }
                goToSlide(activeIndex + 1);
            }, AUTO_INTERVAL_MS);
        }

        goToSlide(0);
    });

});

// Auto-scrolling responsive carousel for Reviews sections (mobile swipe + desktop multi-card)
(function initReviewsCarousels() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const AUTO_SCROLL_INTERVAL_MS = 4200;
    const INTERACTION_PAUSE_MS = 6000;
    const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const carouselStates = new WeakMap();

    function getVisibleCards(grid) {
        return Array.from(grid.children).filter(el => {
            if (!el.classList || !el.classList.contains('review-card')) return false;
            return el.style.display !== 'none';
        });
    }

    function setupGridCarousel(grid) {
        if (!grid) return;

        let state = carouselStates.get(grid);
        if (!state) {
            const controls = document.createElement('div');
            controls.className = 'reviews-carousel-controls';
            controls.innerHTML = `
                <div class="reviews-carousel-arrows">
                    <button type="button" class="reviews-nav-btn" data-dir="prev" aria-label="Ankstesnis atsiliepimas">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
                    </button>
                    <button type="button" class="reviews-nav-btn" data-dir="next" aria-label="Kitas atsiliepimas">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
                    </button>
                </div>
                <div class="reviews-dots" role="tablist" aria-label="Atsiliepimų puslapiai"></div>
            `;
            grid.insertAdjacentElement('afterend', controls);

            state = {
                grid,
                controls,
                dotsContainer: controls.querySelector('.reviews-dots'),
                timerId: null,
                pausedUntil: 0,
                isHovered: false,
                isInView: true,
                currentIndex: 0,
                scrollRaf: null
            };
            carouselStates.set(grid, state);

            const markUserInteraction = () => {
                state.pausedUntil = Date.now() + INTERACTION_PAUSE_MS;
            };

            const scrollToCard = (index, smooth = true) => {
                const cards = getVisibleCards(grid);
                if (cards.length === 0) return;
                const safeIdx = ((index % cards.length) + cards.length) % cards.length;
                const target = cards[safeIdx];
                if (!target) return;
                state.currentIndex = safeIdx;
                const gridRect = grid.getBoundingClientRect();
                const targetRect = target.getBoundingClientRect();
                const targetLeft = Math.max(0, grid.scrollLeft + (targetRect.left - gridRect.left));
                grid.scrollTo({
                    left: targetLeft,
                    behavior: smooth ? 'smooth' : 'auto'
                });
                syncDots();
            };

            const syncDots = () => {
                const dots = state.dotsContainer.querySelectorAll('.reviews-dot');
                dots.forEach((dot, idx) => {
                    const isActive = idx === state.currentIndex;
                    dot.classList.toggle('active', isActive);
                    dot.setAttribute('aria-selected', isActive ? 'true' : 'false');
                });
            };

            state.scrollToCard = scrollToCard;
            state.syncDots = syncDots;

            controls.querySelector('[data-dir="prev"]')?.addEventListener('click', () => {
                markUserInteraction();
                scrollToCard(state.currentIndex - 1);
            });
            controls.querySelector('[data-dir="next"]')?.addEventListener('click', () => {
                markUserInteraction();
                scrollToCard(state.currentIndex + 1);
            });

            grid.addEventListener('pointerenter', () => { state.isHovered = true; });
            grid.addEventListener('pointerleave', () => { state.isHovered = false; });
            grid.addEventListener('touchstart', markUserInteraction, { passive: true });
            grid.addEventListener('wheel', markUserInteraction, { passive: true });
            grid.addEventListener('focusin', markUserInteraction);

            grid.addEventListener('scroll', () => {
                if (state.scrollRaf) cancelAnimationFrame(state.scrollRaf);
                state.scrollRaf = requestAnimationFrame(() => {
                    const cards = getVisibleCards(grid);
                    if (cards.length === 0) return;
                    const gridRect = grid.getBoundingClientRect();
                    let closestIdx = 0;
                    let minDiff = Infinity;
                    cards.forEach((card, idx) => {
                        const diff = Math.abs(card.getBoundingClientRect().left - gridRect.left);
                        if (diff < minDiff) {
                            minDiff = diff;
                            closestIdx = idx;
                        }
                    });
                    if (closestIdx !== state.currentIndex) {
                        state.currentIndex = closestIdx;
                        syncDots();
                    }
                });
            }, { passive: true });

            if ('IntersectionObserver' in window) {
                const io = new IntersectionObserver((entries) => {
                    entries.forEach(entry => {
                        state.isInView = entry.isIntersecting;
                    });
                }, { threshold: 0.15 });
                io.observe(grid);
            }

            if (!prefersReducedMotion) {
                state.timerId = window.setInterval(() => {
                    if (!document.body.contains(grid)) {
                        window.clearInterval(state.timerId);
                        return;
                    }
                    if (document.hidden || !state.isInView || state.isHovered || Date.now() < state.pausedUntil) {
                        return;
                    }
                    const cards = getVisibleCards(grid);
                    if (cards.length <= 1) return;
                    if (grid.scrollWidth <= grid.clientWidth + 8) return;

                    const atEnd = grid.scrollLeft + grid.clientWidth >= grid.scrollWidth - 14;
                    if (atEnd) {
                        scrollToCard(0);
                    } else {
                        scrollToCard(state.currentIndex + 1);
                    }
                }, AUTO_SCROLL_INTERVAL_MS);
            }
        }

        // Refresh class flags, dots, and controls visibility for current cards
        const cards = getVisibleCards(grid);
        grid.classList.add('reviews-carousel-ready');
        grid.classList.toggle('reviews-single', cards.length <= 1);
        grid.classList.toggle('reviews-desktop-carousel', cards.length > 3);

        state.currentIndex = 0;
        grid.scrollLeft = 0;

        state.dotsContainer.innerHTML = '';
        cards.forEach((_, idx) => {
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'reviews-dot' + (idx === 0 ? ' active' : '');
            dot.setAttribute('aria-label', `Peržiūrėti atsiliepimą ${idx + 1}`);
            dot.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
            dot.addEventListener('click', () => {
                state.pausedUntil = Date.now() + INTERACTION_PAUSE_MS;
                state.scrollToCard(idx);
            });
            state.dotsContainer.appendChild(dot);
        });

        const updateControlsVisibility = () => {
            const visibleCards = getVisibleCards(grid);
            const hasOverflow = visibleCards.length > 1 && grid.scrollWidth > grid.clientWidth + 8;
            state.controls.classList.toggle('is-visible', hasOverflow);
        };

        requestAnimationFrame(updateControlsVisibility);
        window.setTimeout(updateControlsVisibility, 120);
    }

    function scanAndSetupAll() {
        document.querySelectorAll('.reviews-grid').forEach(setupGridCarousel);
    }

    window.addEventListener('resize', () => {
        document.querySelectorAll('.reviews-grid').forEach(grid => {
            const state = carouselStates.get(grid);
            if (!state) return;
            const visibleCards = getVisibleCards(grid);
            const hasOverflow = visibleCards.length > 1 && grid.scrollWidth > grid.clientWidth + 8;
            state.controls.classList.toggle('is-visible', hasOverflow);
        });
    });

    onDocumentParsed(() => {
        scanAndSetupAll();
        if (!('MutationObserver' in window)) return;

        // Refresh only grids whose cards or visibility changed. Carousel controls
        // are also inside the review section, but their mutations are not inputs.
        const observer = new MutationObserver(mutations => {
            const dirtyGrids = new Set();
            for (const { type, target, addedNodes } of mutations) {
                if (type === 'attributes') {
                    if (target.matches('.reviews-section')) {
                        target.querySelectorAll('.reviews-grid').forEach(grid => dirtyGrids.add(grid));
                    } else if (target.matches('.review-card') && target.parentElement?.matches('.reviews-grid')) {
                        dirtyGrids.add(target.parentElement);
                    }
                } else if (target.matches('.reviews-grid')) {
                    dirtyGrids.add(target);
                } else {
                    addedNodes.forEach(node => {
                        if (node.nodeType !== Node.ELEMENT_NODE || node.closest('.reviews-carousel-controls')) return;
                        if (node.matches('.reviews-grid')) dirtyGrids.add(node);
                        node.querySelectorAll('.reviews-grid').forEach(grid => dirtyGrids.add(grid));
                    });
                }
            }
            dirtyGrids.forEach(grid => {
                if (grid.isConnected) setupGridCarousel(grid);
            });
        });

        document.querySelectorAll('#reviews, #tfp-reviews-section').forEach(section => {
            observer.observe(section, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ['style']
            });
        });
    });
})();

document.addEventListener('click', (event) => {
    const trigger = event.target.closest('.film-play-trigger[data-embed-url]');
    if (!trigger) return;
    const wrap = trigger.closest('.film-video-wrap');
    const embedUrl = trigger.getAttribute('data-embed-url');
    if (!wrap || !embedUrl) return;
    const iframe = document.createElement('iframe');
    iframe.src = embedUrl;
    iframe.title = trigger.getAttribute('data-embed-title') || 'Frozen Time: What If (2026)';
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    wrap.replaceChildren(iframe);
});

onDocumentParsed(() => {
    const filterButtons = document.querySelectorAll('.works-filter-btn[data-works-filter]');
    const categoryGroups = document.querySelectorAll('.works-category-group[data-works-cat]');
    if (filterButtons.length && categoryGroups.length) {
        const applyWorksFilter = (category) => {
            filterButtons.forEach((btn) => {
                const isActive = btn.getAttribute('data-works-filter') === category;
                btn.classList.toggle('active', isActive);
                btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
            });
            categoryGroups.forEach((group) => {
                const show = category === 'all' || group.getAttribute('data-works-cat') === category;
                group.hidden = !show;
                if (show) {
                    group.classList.remove('is-filter-entering');
                    void group.offsetWidth;
                    group.classList.add('is-filter-entering');
                }
            });
        };

        filterButtons.forEach((btn) => {
            btn.addEventListener('click', () => {
                applyWorksFilter(btn.getAttribute('data-works-filter') || 'all');
            });
        });
    }

    // Subtle pointer sheen on hero showcase & album cards (respecting reduced motion)
    const canHover = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (canHover && !reduced) {
        document.querySelectorAll('.hero-frame-canvas, .album-card-media').forEach((el) => {
            let rafId = 0;
            el.addEventListener('pointermove', (e) => {
                if (rafId) return;
                rafId = requestAnimationFrame(() => {
                    rafId = 0;
                    const rect = el.getBoundingClientRect();
                    if (!rect.width || !rect.height) return;
                    const x = ((e.clientX - rect.left) / rect.width) * 100;
                    const y = ((e.clientY - rect.top) / rect.height) * 100;
                    el.style.setProperty('--mx', `${x.toFixed(1)}%`);
                    el.style.setProperty('--my', `${y.toFixed(1)}%`);
                });
            }, { passive: true });
        });
    }

    // Interactive story board for PL collaboration album (Wania Honcharuk | Warszawa)
    document.querySelectorAll('[data-vania-slider]').forEach((board) => {
        const media = board.querySelector('.vania-story-media');
        const slides = Array.from(board.querySelectorAll('.vania-story-slide'));
        const dots = Array.from(board.querySelectorAll('.vania-story-dot'));
        const prevBtn = board.querySelector('[data-story-prev]');
        const nextBtn = board.querySelector('[data-story-next]');
        const counterEl = board.querySelector('[data-story-counter]');
        const progressEl = board.querySelector('[data-story-progress]');
        const titleEl = board.querySelector('[data-story-title]');
        const quoteEl = board.querySelector('[data-story-quote]');
        const captionEl = board.querySelector('[data-story-caption]');
        if (!slides.length) return;

        let idx = 0;
        let autoTimer = null;

        const renderSlide = (nextIdx) => {
            idx = ((nextIdx % slides.length) + slides.length) % slides.length;
            slides.forEach((s, i) => s.classList.toggle('active', i === idx));
            dots.forEach((d, i) => {
                d.classList.toggle('active', i === idx);
                d.setAttribute('aria-pressed', i === idx ? 'true' : 'false');
            });
            const active = slides[idx];
            if (counterEl) counterEl.textContent = `${String(idx + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`;
            if (progressEl) progressEl.style.width = `${((idx + 1) / slides.length) * 100}%`;
            if (titleEl && active.dataset.title) titleEl.textContent = active.dataset.title;
            if (quoteEl && active.dataset.quote) quoteEl.textContent = active.dataset.quote;
            if (captionEl && active.dataset.note) captionEl.textContent = active.dataset.note;
        };

        const restartTimer = () => {
            if (reduced) return;
            if (autoTimer) clearInterval(autoTimer);
            autoTimer = setInterval(() => renderSlide(idx + 1), 6200);
        };

        if (media) {
            media.addEventListener('click', () => { renderSlide(idx + 1); restartTimer(); });
            media.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    renderSlide(idx + 1);
                    restartTimer();
                }
            });
            let sx = 0;
            media.addEventListener('touchstart', (e) => { if (e.touches[0]) sx = e.touches[0].clientX; }, { passive: true });
            media.addEventListener('touchend', (e) => {
                if (!e.changedTouches[0]) return;
                const dx = e.changedTouches[0].clientX - sx;
                if (Math.abs(dx) > 36) {
                    renderSlide(dx < 0 ? idx + 1 : idx - 1);
                    restartTimer();
                }
            }, { passive: true });
        }
        if (prevBtn) prevBtn.addEventListener('click', () => { renderSlide(idx - 1); restartTimer(); });
        if (nextBtn) nextBtn.addEventListener('click', () => { renderSlide(idx + 1); restartTimer(); });
        dots.forEach((dot, i) => dot.addEventListener('click', () => { renderSlide(i); restartTimer(); }));
        renderSlide(0);
        restartTimer();
    });

    // Frozen Time interactive "What If..." contemplation cards
    const whatIfCards = Array.from(document.querySelectorAll('[data-whatif-item]'));
    if (whatIfCards.length) {
        whatIfCards.forEach((card) => {
            card.addEventListener('click', () => {
                whatIfCards.forEach((c) => {
                    const active = c === card;
                    c.classList.toggle('is-active', active);
                    c.setAttribute('aria-pressed', active ? 'true' : 'false');
                });
            });
        });
    }
});

// ==============================================================================
// DP.PORTFOLIO - Cookie Consent & Google Tag Manager (GTM-WMWJWNML) Consent Mode v2
// ==============================================================================
(function initCookieConsentAndGtm() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const GTM_ID = 'GTM-WMWJWNML';
    const CONSENT_KEY = 'dp_cookie_consent';
    const CONSENT_MAX_AGE = 31536000; // 12 months

    const COPY = {
        lt: {
            kicker: 'Slapukų nustatymai',
            text: 'Naudojame būtinus slapukus svetainės veikimui, o jūsų sutikimu — Google Analytics ir Google Tag Manager lankomumo analizei.',
            policy: 'Privatumo ir slapukų politika',
            acceptAll: 'Priimti visus',
            necessaryOnly: 'Atmesti (tik būtini)',
            customizeBtn: 'Nustatymai',
            saveBtn: 'Išsaugoti pasirinkimus',
            settingsBtn: 'Slapukų nustatymai',
            catNecessaryTitle: 'Būtini',
            catNecessaryDesc: 'Saugumas, formų veikimas ir kalbos bei slapukų pasirinkimo išsaugojimas (visada įjungti).',
            catAnalyticsTitle: 'Google Analytics',
            catAnalyticsDesc: 'Google Analytics / GTM padeda suprasti, kurie puslapiai ir albumai lankomi dažniausiai.',
            catMarketingTitle: 'Rinkodara',
            catMarketingDesc: 'Google reklaminių signalų ir personalizavimo žymos per GTM.'
        },
        en: {
            kicker: 'Cookie settings',
            text: 'We use essential cookies to keep the site working and, with your consent, Google Analytics and Google Tag Manager to understand visits.',
            policy: 'Privacy & Cookie Policy',
            acceptAll: 'Accept all',
            necessaryOnly: 'Decline (necessary only)',
            customizeBtn: 'Settings',
            saveBtn: 'Save preferences',
            settingsBtn: 'Cookie settings',
            catNecessaryTitle: 'Necessary',
            catNecessaryDesc: 'Security, forms, and saving your language and consent choices (always active).',
            catAnalyticsTitle: 'Google Analytics',
            catAnalyticsDesc: 'Google Analytics / GTM helps understand which pages and galleries get visited.',
            catMarketingTitle: 'Marketing',
            catMarketingDesc: 'Advertising measurement and personalization signals via GTM.'
        },
        pl: {
            kicker: 'Ustawienia plików cookies',
            text: 'Używamy niezbędnych plików cookies do działania strony oraz, za Twoją zgodą, Google Analytics i Google Tag Manager do analizy odwiedzin.',
            policy: 'Polityka prywatności i cookies',
            acceptAll: 'Akceptuję wszystkie',
            necessaryOnly: 'Odrzuć (tylko niezbędne)',
            customizeBtn: 'Ustawienia',
            saveBtn: 'Zapisz ustawienia',
            settingsBtn: 'Ustawienia cookies',
            catNecessaryTitle: 'Niezbędne',
            catNecessaryDesc: 'Bezpieczeństwo, działanie formularzy oraz zapis wybranego języka i zgód (zawsze aktywne).',
            catAnalyticsTitle: 'Google Analytics',
            catAnalyticsDesc: 'Google Analytics / GTM pomaga sprawdzić, które strony i galerie są odwiedzane.',
            catMarketingTitle: 'Marketing',
            catMarketingDesc: 'Znaczniki reklamowe i personalizacja przez Google Tag Manager.'
        },
        ru: {
            kicker: 'Настройки файлов cookie',
            text: 'Мы используем обязательные cookie для работы сайта, а с вашего согласия — Google Analytics и Google Tag Manager для анализа посещений.',
            policy: 'Политика конфиденциальности и cookie',
            acceptAll: 'Принять все',
            necessaryOnly: 'Отклонить (только важные)',
            customizeBtn: 'Настройки',
            saveBtn: 'Сохранить выбор',
            settingsBtn: 'Настройки cookie',
            catNecessaryTitle: 'Обязательные',
            catNecessaryDesc: 'Безопасность, работа форм и сохранение языка и вашего выбора (всегда активны).',
            catAnalyticsTitle: 'Google Analytics',
            catAnalyticsDesc: 'Google Analytics / GTM помогает видеть, какие страницы и альбомы просматривают чаще.',
            catMarketingTitle: 'Маркетинг',
            catMarketingDesc: 'Рекламные теги и персонализация через Google Tag Manager.'
        },
        kr: {
            kicker: '쿠키 설정',
            text: '사이트 기본 동작에 필요한 필수 쿠키를 사용하며, 동의 시 방문 통계를 위해 Google Analytics 및 Google Tag Manager를 사용합니다.',
            policy: '개인정보 및 쿠키 처리방침',
            acceptAll: '모두 동의',
            necessaryOnly: '거부 (필수 항목만)',
            customizeBtn: '설정',
            saveBtn: '선택 저장',
            settingsBtn: '쿠키 설정',
            catNecessaryTitle: '필수 쿠키',
            catNecessaryDesc: '보안, 문의 양식 작동, 언어 및 동의 설정 저장에 필요합니다 (항상 활성).',
            catAnalyticsTitle: 'Google Analytics',
            catAnalyticsDesc: 'Google Analytics / GTM을 통해 많이 보는 페이지와 앨범을 파악합니다.',
            catMarketingTitle: '마케팅',
            catMarketingDesc: 'GTM을 통한 광고 측정 및 맞춤 설정 신호입니다.'
        }
    };

    function detectLang() {
        const pathname = window.location.pathname || '/';
        const m = pathname.match(/^\/(en|pl|ru|kr)(?:\/|$)/i);
        if (m) return m[1].toLowerCase();
        const htmlLang = (document.documentElement.lang || 'lt').toLowerCase();
        if (htmlLang === 'ko') return 'kr';
        return COPY[htmlLang] ? htmlLang : 'lt';
    }

    function normalizePrefs(raw) {
        if (!raw) return null;
        if (typeof raw === 'string') {
            const trimmed = raw.trim().toLowerCase();
            if (trimmed === 'all') return { necessary: true, analytics: true, marketing: true };
            if (trimmed === 'necessary') return { necessary: true, analytics: false, marketing: false };
            try {
                raw = JSON.parse(raw);
            } catch (e) {
                return null;
            }
        }
        if (raw && typeof raw === 'object') {
            return {
                necessary: true,
                analytics: Boolean(raw.analytics),
                marketing: Boolean(raw.marketing)
            };
        }
        return null;
    }

    function readConsent() {
        try {
            const fromLs = normalizePrefs(localStorage.getItem(CONSENT_KEY));
            if (fromLs) return fromLs;
        } catch (e) {}
        try {
            const match = document.cookie.match(/(?:^|;\s*)dp_cookie_consent=([^;]+)/);
            const fromCookie = match ? normalizePrefs(decodeURIComponent(match[1])) : null;
            if (fromCookie) return fromCookie;
        } catch (e) {}
        return null;
    }

    function writeConsent(prefs) {
        const payload = JSON.stringify({
            v: 2,
            necessary: true,
            analytics: Boolean(prefs.analytics),
            marketing: Boolean(prefs.marketing),
            updatedAt: new Date().toISOString()
        });
        try {
            localStorage.setItem(CONSENT_KEY, payload);
        } catch (e) {}
        try {
            const isHttps = window.location.protocol === 'https:';
            document.cookie = `${CONSENT_KEY}=${encodeURIComponent(payload)}; path=/; max-age=${CONSENT_MAX_AGE}; SameSite=Lax${isHttps ? '; Secure' : ''}`;
        } catch (e) {}
    }

    function ensureGtag() {
        window.dataLayer = window.dataLayer || [];
        if (typeof window.gtag !== 'function') {
            window.gtag = function() { window.dataLayer.push(arguments); };
        }
        return window.gtag;
    }

    function loadGtmScriptOnce() {
        if (document.querySelector(`script[src*="googletagmanager.com/gtm.js?id=${GTM_ID}"]`)) return;
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
        const sc = document.createElement('script');
        sc.async = true;
        sc.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
        document.head.appendChild(sc);
    }

    function applyConsentChoice(prefs) {
        const p = normalizePrefs(prefs) || { necessary: true, analytics: false, marketing: false };
        const gtag = ensureGtag();
        gtag('consent', 'update', {
            ad_storage: p.marketing ? 'granted' : 'denied',
            ad_user_data: p.marketing ? 'granted' : 'denied',
            ad_personalization: p.marketing ? 'granted' : 'denied',
            analytics_storage: p.analytics ? 'granted' : 'denied',
            functionality_storage: (p.analytics || p.marketing) ? 'granted' : 'denied',
            personalization_storage: p.marketing ? 'granted' : 'denied',
            security_storage: 'granted'
        });
        window.dataLayer.push({
            event: 'dp_consent_updated',
            cookie_consent: p.analytics && p.marketing ? 'all' : (p.analytics || p.marketing ? 'custom' : 'necessary'),
            consent_analytics: p.analytics,
            consent_marketing: p.marketing
        });
        loadGtmScriptOnce();
    }

    function removeBanner() {
        const existing = document.getElementById('dp-cookie-banner');
        if (existing) existing.remove();
    }

    function showBanner(expandSettings) {
        let bar = document.getElementById('dp-cookie-banner');
        if (bar) {
            if (expandSettings) {
                const panel = bar.querySelector('#dp-cookie-settings-panel');
                const toggleBtn = bar.querySelector('[data-cookie-toggle-settings]');
                if (panel && toggleBtn) {
                    panel.hidden = false;
                    toggleBtn.setAttribute('aria-expanded', 'true');
                }
            }
            return;
        }

        const lang = detectLang();
        const c = COPY[lang] || COPY.lt;
        const policyUrl = (lang === 'lt' ? '/' : `/${lang}/`) + 'privacy-policy/';
        const current = readConsent() || { necessary: true, analytics: false, marketing: false };

        bar = document.createElement('aside');
        bar.id = 'dp-cookie-banner';
        bar.className = 'cookie-consent-bar';
        bar.setAttribute('role', 'dialog');
        bar.setAttribute('aria-live', 'polite');
        bar.setAttribute('aria-label', c.kicker);

        bar.innerHTML = `
            <div class="cookie-consent-inner">
                <div class="cookie-consent-copy">
                    <span class="cookie-consent-kicker">${c.kicker}</span>
                    <p>${c.text} <a href="${policyUrl}">${c.policy}</a>.</p>
                </div>
                <div class="cookie-consent-actions">
                    <button type="button" class="cookie-btn-ghost" data-cookie-toggle-settings aria-expanded="${expandSettings ? 'true' : 'false'}" aria-controls="dp-cookie-settings-panel">${c.customizeBtn}</button>
                    <button type="button" class="cookie-btn-secondary" data-cookie-choice="necessary">${c.necessaryOnly}</button>
                    <button type="button" class="cookie-btn-primary" data-cookie-choice="all">${c.acceptAll}</button>
                </div>
            </div>
            <div id="dp-cookie-settings-panel" class="cookie-settings-panel"${expandSettings ? '' : ' hidden'}>
                <div class="cookie-settings-list">
                    <div class="cookie-cat-card">
                        <div class="cookie-cat-info">
                            <strong>${c.catNecessaryTitle}</strong>
                            <span>${c.catNecessaryDesc}</span>
                        </div>
                        <label class="cookie-switch" aria-label="${c.catNecessaryTitle}">
                            <input type="checkbox" checked disabled>
                            <span class="cookie-switch-track"></span>
                        </label>
                    </div>
                    <div class="cookie-cat-card">
                        <div class="cookie-cat-info">
                            <strong>${c.catAnalyticsTitle}</strong>
                            <span>${c.catAnalyticsDesc}</span>
                        </div>
                        <label class="cookie-switch" aria-label="${c.catAnalyticsTitle}">
                            <input type="checkbox" id="dp-consent-analytics"${current.analytics ? ' checked' : ''}>
                            <span class="cookie-switch-track"></span>
                        </label>
                    </div>
                    <div class="cookie-cat-card">
                        <div class="cookie-cat-info">
                            <strong>${c.catMarketingTitle}</strong>
                            <span>${c.catMarketingDesc}</span>
                        </div>
                        <label class="cookie-switch" aria-label="${c.catMarketingTitle}">
                            <input type="checkbox" id="dp-consent-marketing"${current.marketing ? ' checked' : ''}>
                            <span class="cookie-switch-track"></span>
                        </label>
                    </div>
                </div>
                <div class="cookie-settings-footer">
                    <button type="button" class="cookie-btn-primary" data-cookie-choice="custom">${c.saveBtn}</button>
                </div>
            </div>
        `;

        const settingsToggle = bar.querySelector('[data-cookie-toggle-settings]');
        const settingsPanel = bar.querySelector('#dp-cookie-settings-panel');
        if (settingsToggle && settingsPanel) {
            settingsToggle.addEventListener('click', () => {
                const isOpen = !settingsPanel.hidden;
                settingsPanel.hidden = isOpen;
                settingsToggle.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
            });
        }

        bar.querySelectorAll('[data-cookie-choice]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const mode = btn.getAttribute('data-cookie-choice');
                let choice;
                if (mode === 'all') {
                    choice = { necessary: true, analytics: true, marketing: true };
                } else if (mode === 'custom') {
                    choice = {
                        necessary: true,
                        analytics: Boolean(bar.querySelector('#dp-consent-analytics')?.checked),
                        marketing: Boolean(bar.querySelector('#dp-consent-marketing')?.checked)
                    };
                } else {
                    choice = { necessary: true, analytics: false, marketing: false };
                }
                writeConsent(choice);
                applyConsentChoice(choice);
                removeBanner();
            });
        });

        document.body.appendChild(bar);
    }

    function injectFooterSettingsButton() {
        const footerBrandCopy = document.querySelector('footer.footer-minimal .footer-brand-copy');
        if (!footerBrandCopy || footerBrandCopy.querySelector('.footer-cookie-btn')) return;
        const lang = detectLang();
        const c = COPY[lang] || COPY.lt;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'footer-cookie-btn';
        btn.textContent = c.settingsBtn;
        btn.addEventListener('click', () => showBanner(true));
        footerBrandCopy.appendChild(btn);
    }

    window.openCookiePreferences = (expand = true) => showBanner(Boolean(expand));

    document.addEventListener('click', (event) => {
        const trigger = event.target.closest('[data-open-cookie-settings]');
        if (!trigger) return;
        event.preventDefault();
        showBanner(true);
    });

    onDocumentParsed(() => {
        injectFooterSettingsButton();
        const pathname = window.location.pathname || '/';
        const isPrivateUtility = pathname.startsWith('/admin') || pathname.startsWith('/client-gallery');
        const saved = readConsent();
        if (saved) {
            applyConsentChoice(saved);
        } else if (!isPrivateUtility) {
            loadGtmScriptOnce();
            showBanner(false);
        }
    });
})();



