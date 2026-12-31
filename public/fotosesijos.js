// Photo sessions page: swipe strips and the short booking form.
// Requests go to the same service_requests collection as the form on /services/.

const COPY = {
    lt: {
        required: 'Užpildykite pažymėtus laukus.',
        email: 'Patikrinkite el. pašto adresą.',
        sending: 'Siunčiama...',
        failed: 'Užklausos išsiųsti nepavyko. Bandykite dar kartą arba parašykite į info@dominikphotofficial.lt.'
    },
    en: {
        required: 'Please fill in the marked fields.',
        email: 'Please check the email address.',
        sending: 'Sending...',
        failed: 'The request was not sent. Try again or write to info@dominikphotofficial.lt.'
    },
    pl: {
        required: 'Uzupełnij zaznaczone pola.',
        email: 'Sprawdź adres e-mail.',
        sending: 'Wysyłanie...',
        failed: 'Nie udało się wysłać zapytania. Spróbuj ponownie lub napisz na info@dominikphotofficial.lt.'
    },
    ru: {
        required: 'Заполните отмеченные поля.',
        email: 'Проверьте адрес почты.',
        sending: 'Отправляем...',
        failed: 'Заявка не отправилась. Попробуйте ещё раз или напишите на info@dominikphotofficial.lt.'
    },
    kr: {
        required: '표시된 항목을 입력해 주세요.',
        email: '이메일 주소를 확인해 주세요.',
        sending: '전송 중...',
        failed: '문의를 보내지 못했습니다. 다시 시도하거나 info@dominikphotofficial.lt로 연락해 주세요.'
    }
};

const htmlLang = document.documentElement.lang.toLowerCase();
const lang = htmlLang === 'ko' ? 'kr' : (COPY[htmlLang] ? htmlLang : 'lt');
const copy = COPY[lang];
const scrollMode = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

// ---------- Swipe strips ----------
const loadStrip = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            // Photos to the side are ready before the visitor swipes to them
            entry.target.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; });
            observer.unobserve(entry.target);
        });
    }, { rootMargin: '400px 0px' })
    : null;

document.querySelectorAll('.session-post').forEach((post) => {
    const strip = post.querySelector('.session-strip');
    const slides = [...strip.querySelectorAll('.session-slide')];
    const count = post.querySelector('.session-count');
    const [prev, next] = post.querySelectorAll('.session-arrow');
    let index = 0;
    let frame = 0;

    const offsetOf = (slide) => slide.offsetLeft - slides[0].offsetLeft;
    const lastSlide = slides[slides.length - 1];
    // Scroll position at which the last photo is fully in view (side padding does not count)
    const endOffset = () => Math.max(0, offsetOf(lastSlide) + lastSlide.offsetWidth - strip.clientWidth
        + parseFloat(getComputedStyle(strip).paddingLeft));

    const sync = () => {
        frame = 0;
        const x = strip.scrollLeft;
        const end = endOffset();
        const atEnd = x >= end - 2;
        index = atEnd && end > 2
            ? slides.length - 1
            : slides.reduce((best, slide, i) => (Math.abs(offsetOf(slide) - x) < Math.abs(offsetOf(slides[best]) - x) ? i : best), 0);
        const label = `${index + 1} / ${slides.length}`;
        if (count.textContent !== label) count.textContent = label;
        prev.disabled = x <= 2;
        next.disabled = atEnd;
        post.classList.toggle('is-all-visible', end <= 2);
    };

    const step = (direction) => {
        const x = strip.scrollLeft;
        const target = direction > 0
            ? slides.find((slide) => offsetOf(slide) > x + 4)
            : slides.findLast((slide) => offsetOf(slide) < x - 4);
        strip.scrollTo({ left: target ? offsetOf(target) : (direction > 0 ? endOffset() : 0), behavior: scrollMode });
    };

    prev.addEventListener('click', () => step(-1));
    next.addEventListener('click', () => step(1));
    strip.addEventListener('scroll', () => { frame = frame || requestAnimationFrame(sync); }, { passive: true });
    new ResizeObserver(sync).observe(strip);
    slides.forEach((slide) => slide.querySelector('img').addEventListener('load', sync, { once: true }));
    loadStrip?.observe(strip);
    sync();
});

// ---------- "I want one like this" ----------
const typeField = document.getElementById('session-type');
document.querySelectorAll('[data-session]').forEach((link) => {
    link.addEventListener('click', () => {
        typeField.value = link.dataset.session;
        typeField.removeAttribute('aria-invalid');
    });
});

// ---------- Booking form ----------
const form = document.getElementById('session-form');
const alertBox = document.getElementById('session-alert');
const submitBtn = document.getElementById('session-submit');
const submitLabel = submitBtn.textContent;
const field = (name) => document.getElementById(`session-${name}`);
const textOf = (name) => field(name).value.trim();

const today = new Date();
field('date').min = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');

// Load Firebase only for visitors who start filling in the form
let backend = null;
const loadBackend = () => {
    backend = backend || Promise.all([
        import('/firebase-config.js'),
        import('https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js')
    ]).catch((error) => {
        backend = null;
        throw error;
    });
    return backend;
};
form.addEventListener('focusin', () => { loadBackend().catch(() => {}); }, { once: true });

const showAlert = (message) => {
    alertBox.textContent = message;
    alertBox.classList.toggle('is-visible', Boolean(message));
};

form.addEventListener('input', (event) => {
    event.target.removeAttribute('aria-invalid');
    showAlert('');
});

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submitBtn.disabled) return;

    const invalid = [...form.querySelectorAll('[required]')].filter((el) => !el.checkValidity() || !el.value.trim());
    if (invalid.length) {
        invalid.forEach((el) => el.setAttribute('aria-invalid', 'true'));
        showAlert(invalid.length === 1 && invalid[0] === field('email') && textOf('email') ? copy.email : copy.required);
        invalid[0].focus();
        return;
    }

    const pack = form.querySelector('input[name="package"]:checked');
    const price = Number(pack.dataset.price);
    const contact = textOf('contact');
    const isPhone = /^\+?[\d\s()-]{6,}$/.test(contact);
    const session = typeField.options[typeField.selectedIndex].text;

    submitBtn.disabled = true;
    submitBtn.textContent = copy.sending;
    showAlert('');

    try {
        const [{ db }, { collection, addDoc, serverTimestamp }] = await loadBackend();
        await addDoc(collection(db, 'service_requests'), {
            clientName: textOf('name'),
            email: textOf('email'),
            phone: isPhone ? contact.slice(0, 30) : '',
            socialProfile: contact && !isPhone ? contact : '',
            serviceId: pack.value,
            serviceName: `${pack.dataset.name} (${price} €)`,
            originalPrice: price,
            finalPrice: price,
            depositPercentage: 50,
            depositAmount: price / 2,
            remainingAmount: price / 2,
            paymentMethod: 'Bank Transfer',
            receiptNeeded: 'Ne',
            preferredDate: textOf('date'),
            preferredTime: textOf('time'),
            location: textOf('place'),
            additionalInformation: `Fotosesijos pavyzdys: ${session}${textOf('message') ? `\n\n${textOf('message')}` : ''}`,
            reference_photos: [],
            publicationConsent: field('consent').value === 'yes',
            language: lang,
            status: 'Pending',
            createdAt: serverTimestamp()
        });
        form.hidden = true;
        const success = document.getElementById('session-success');
        success.hidden = false;
        success.focus({ preventScroll: true });
        success.scrollIntoView({ behavior: scrollMode, block: 'center' });
    } catch (error) {
        console.warn('Session request failed:', error);
        submitBtn.disabled = false;
        submitBtn.textContent = submitLabel;
        showAlert(copy.failed);
    }
});
