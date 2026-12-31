// ==============================================================================
// DP.PORTFOLIO - Global Unified Album Footer Component
// Supports root (/albums/*) and localized (/en/, /pl/, /ru/, /kr/) clean folder routes
// ==============================================================================

(function() {
    const COPY = {
        lt: {
            tagline: 'Asmeninė, automobilių ir renginių fotografija bei vaizdo įrašai &middot; Kaunas, Švenčionėliai, Lietuva.',
            navLabel: 'Navigacija',
            infoLabel: 'Informacija',
            works: 'Darbai',
            sessions: 'Fotosesijos',
            tfp: 'TFP Registracija',
            services: 'Paslaugos',
            biography: 'Biografija',
            about: 'Apie',
            contacts: 'Kontaktai',
            faq: 'DUK',
            privacy: 'Privatumo politika',
            terms: 'Paslaugų sąlygos',
            cookies: 'Slapukų nustatymai',
            rights: '&copy; 2026 DP.PORTFOLIO. Visos teisės saugomos.'
        },
        en: {
            tagline: 'Personal, automotive, and event photography &amp; videography &middot; Kaunas, Švenčionėliai, Lithuania.',
            navLabel: 'Navigation',
            infoLabel: 'Information',
            works: 'Works',
            sessions: 'Photoshoots',
            tfp: 'TFP Booking',
            services: 'Services',
            biography: 'Biography',
            about: 'About',
            contacts: 'Contacts',
            faq: 'FAQ',
            privacy: 'Privacy Policy',
            terms: 'Terms of Service',
            cookies: 'Cookie settings',
            rights: '&copy; 2026 DP.PORTFOLIO. All rights reserved.'
        },
        pl: {
            tagline: 'Fotografia osobista, motoryzacyjna i eventowa oraz wideo &middot; Kowno, Święciany, Litwa.',
            navLabel: 'Nawigacja',
            infoLabel: 'Informacje',
            works: 'Prace',
            sessions: 'Sesje zdjęciowe',
            tfp: 'Rejestracja TFP',
            services: 'Usługi',
            biography: 'Biografia',
            about: 'O mnie',
            contacts: 'Kontakt',
            faq: 'FAQ',
            privacy: 'Polityka prywatności',
            terms: 'Regulamin usług',
            cookies: 'Ustawienia cookies',
            rights: '&copy; 2026 DP.PORTFOLIO. Wszelkie prawa zastrzeżone.'
        },
        ru: {
            tagline: 'Персональная, автомобильная и событийная фотография и видео &middot; Каунас, Швенчёнеляй, Литва.',
            navLabel: 'Навигация',
            infoLabel: 'Информация',
            works: 'Работы',
            sessions: 'Фотосессии',
            tfp: 'Запись TFP',
            services: 'Услуги',
            biography: 'Биография',
            about: 'О проекте',
            contacts: 'Контакты',
            faq: 'FAQ',
            privacy: 'Политика конфиденциальности',
            terms: 'Условия услуг',
            cookies: 'Настройки cookie',
            rights: '&copy; 2026 DP.PORTFOLIO. Все права защищены.'
        },
        kr: {
            tagline: '인물·자동차·이벤트 사진 및 영상 제작 &middot; 리투아니아 카우나스 &amp; 슈벤초넬랴이.',
            navLabel: '메뉴',
            infoLabel: '정보',
            works: '포트폴리오',
            sessions: '촬영 사례',
            tfp: 'TFP 신청',
            services: '서비스 및 요금',
            biography: '소개 / 약력',
            about: '프로젝트 소개',
            contacts: '연락처',
            faq: '자주 묻는 질문',
            privacy: '개인정보 처리방침',
            terms: '이용약관',
            cookies: '쿠키 설정',
            rights: '&copy; 2026 DP.PORTFOLIO. All rights reserved.'
        }
    };

    function toCleanRelPath(pathname) {
        let stripped = String(pathname || '/')
            .replace(/^\/(lt|en|pl|ru|kr)(?=\/|$)/i, '')
            .replace(/^\/+|\/+$/g, '')
            .replace(/\/index\.html$/i, '')
            .replace(/\.html$/i, '');
        if (!stripped || stripped === 'index') return '';
        return stripped + '/';
    }

    function initUnifiedAlbumFooter() {
        const pathname = window.location.pathname || '/';
        const isAlbumPage = pathname.includes('/albums/') || pathname.includes('frozen-time');
        if (!isAlbumPage) return;

        const langMatch = pathname.match(/^\/(en|pl|ru|kr)(?:\/|$)/);
        const activeLang = langMatch ? langMatch[1] : 'lt';
        const langBase = langMatch ? `/${activeLang}/` : '/';
        const pageRelPath = toCleanRelPath(pathname);
        const c = COPY[activeLang] || COPY.lt;

        let footerEl = document.querySelector('footer.footer-minimal') || document.querySelector('footer');
        if (footerEl && footerEl.classList.contains('footer-minimal') && footerEl.querySelector('.footer-editorial-grid')) {
            return;
        }
        if (!footerEl) {
            footerEl = document.createElement('footer');
            document.body.appendChild(footerEl);
        }

        footerEl.className = 'footer-minimal';
        footerEl.removeAttribute('style');

        footerEl.innerHTML = `
            <div class="footer-min-container">
                <div class="footer-editorial-grid">
                    <div class="footer-brand-col">
                        <a href="${langBase}" class="footer-logo" aria-label="DP.PORTFOLIO"><span class="logo-mark"><img src="https://iili.io/fjNLbs4.png" width="44" height="44" decoding="async" alt="DP.PORTFOLIO" class="logo-img"></span><span class="logo-sub">Portfolio</span></a>
                        <p class="footer-tagline">${c.tagline}</p>
                        <a href="mailto:info@dominikphotofficial.lt" class="footer-email">info@dominikphotofficial.lt</a>
                    </div>
                    <div class="footer-nav-col">
                        <span class="footer-col-label">${c.navLabel}</span>
                        <a href="${langBase}">${c.works}</a>
                        <a href="${langBase}fotosesijos/">${c.sessions}</a>
                        <a href="${langBase}tfp-booking/">${c.tfp}</a>
                        <a href="${langBase}services/">${c.services}</a>
                        <a href="${langBase}biography/">${c.biography}</a>
                    </div>
                    <div class="footer-nav-col">
                        <span class="footer-col-label">${c.infoLabel}</span>
                        <a href="${langBase}about/">${c.about}</a>
                        <a href="${langBase}contacts/">${c.contacts}</a>
                        <a href="${langBase}faq/">${c.faq}</a>
                        <a href="${langBase}privacy-policy/">${c.privacy}</a>
                        <a href="${langBase}terms-of-service/">${c.terms}</a>
                    </div>
                </div>
                <div class="footer-min-bottom">
                    <div class="footer-brand-copy">
                        <span class="footer-min-copy">${c.rights}</span>
                        <button type="button" class="footer-cookie-btn" onclick="window.openCookiePreferences && window.openCookiePreferences()">${c.cookies}</button>
                    </div>
                    <div class="footer-min-langs-group">
                        <div class="footer-min-langs">
                            <a href="/${pageRelPath}"${activeLang === 'lt' ? ' class="active"' : ''}>LT</a>
                            <a href="/en/${pageRelPath}"${activeLang === 'en' ? ' class="active"' : ''}>EN</a>
                            <a href="/pl/${pageRelPath}"${activeLang === 'pl' ? ' class="active"' : ''}>PL</a>
                            <a href="/ru/${pageRelPath}"${activeLang === 'ru' ? ' class="active"' : ''}>RU</a>
                            <a href="/kr/${pageRelPath}"${activeLang === 'kr' ? ' class="active"' : ''}>KR</a>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    window.mountAlbumFooter = initUnifiedAlbumFooter;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initUnifiedAlbumFooter);
    } else {
        initUnifiedAlbumFooter();
    }
})();
