import { db, storage } from '/firebase-config.js';
import { doc, getDoc, collection, writeBatch, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-storage.js';

const MAX_CLIENT_PHOTOS = 3;
const DEFAULT_TARGET_MAX_MB = 1.5;
const STORAGE_SAFETY_MAX_BYTES = 29.5 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'image/bmp',
  'image/tiff',
  'image/avif'
]);

const SOCIAL_LABELS = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  other: 'Social'
};

const COPY = {
  lt: {
    photosNotSaved: 'Atsiliepimas išsaugotas, bet nuotraukų pridėti nepavyko. Atsiųskite jas man asmenine žinute.',
    expiredTitle: 'Nuoroda nebegalioja',
    expiredBody: 'Šios atsiliepimo nuorodos galiojimo laikas baigėsi. Jei norite palikti atsiliepimą, parašykite – atsiųsiu naują nuorodą.',
    noteLabel: 'Žinutė nuo fotografo',
    linksLabel: 'Naudingos nuorodos',
    galleryBtn: 'Peržiūrėti nuotraukų galeriją',
    locationSummaryLabel: 'Vieta',
    socialSummaryLabel: 'Profilis',
    locationLabel: 'Fotosesijos vieta (miestas / lokacija)',
    locationPlaceholder: 'pvz. Kaunas, Senamiestis / Ąžuolynas',
    socialLinkLabel: (net) => `Nuoroda į Jūsų ${net} profilį (neprivaloma)`,
    photosHeading: 'Jūsų mėgstamiausios nuotraukos (iki 3)',
    photosHint: (mb) => `Galite įkelti bet kokio dydžio nuotraukas – jos automatiškai suspaudžiamos iki ~${mb} MB prieš įkėlimą (JPG, PNG, WebP, HEIC, GIF, TIFF).`,
    photosChooseBtn: 'Pasirinkti nuotraukas',
    photosCounter: (n) => `${n} / ${MAX_CLIENT_PHOTOS}`,
    photosRemoveAria: 'Pašalinti nuotrauką',
    photosLimitErr: `Galima pridėti daugiausiai ${MAX_CLIENT_PHOTOS} nuotraukas.`,
    photosTypeErr: (name) => `Failas „${name}“ nėra palaikoma nuotrauka. Pasirinkite JPG, PNG, WebP, GIF, HEIC, BMP arba TIFF.`,
    photosTooLargeRawErr: (name, mb) => `Failas „${name}“ (${mb} MB) yra per didelis ir naršyklė negali automatiškai suspausti šio formato. Išsaugokite jį kaip JPG arba PNG ir bandykite dar kartą.`,
    photosConsentLabel: 'Sutinku, kad mano pasirinktos nuotraukos būtų viešai rodomos kartu su šiuo atsiliepimu svetainėje dominikphotofficial.lt.',
    photosConsentErr: 'Pažymėkite sutikimą publikuoti pasirinktas nuotraukas arba pašalinkite jas prieš pateikiant.',
    photosOptimizing: (curr, total, mb) => `Optimizuojama nuotrauka ${curr} / ${total} (${mb} MB)...`,
    photosUploading: (curr, total, mb) => `Įkeliama nuotrauka ${curr} / ${total} (${mb} MB)...`,
    photosUploadErr: 'Nepavyko įkelti nuotraukų. Patikrinkite ryšį ir bandykite dar kartą.',
    photosPermissionErr: 'Saugykla laikinai nepriėmė nuotraukos. Pabandykite dar kartą arba siųskite atsiliepimą be nuotraukų.'
  },
  en: {
    photosNotSaved: 'Your review is saved, but the photos could not be attached. Please send them to me in a private message.',
    expiredTitle: 'Link expired',
    expiredBody: 'This review invitation link has expired. Feel free to reach out if you would like a fresh link.',
    noteLabel: 'Note from photographer',
    linksLabel: 'Useful links',
    galleryBtn: 'Open photo gallery',
    locationSummaryLabel: 'Location',
    socialSummaryLabel: 'Profile',
    locationLabel: 'Shoot location (city / spot)',
    locationPlaceholder: 'e.g. Kaunas Old Town / Studio',
    socialLinkLabel: (net) => `Your ${net} profile link (optional)`,
    photosHeading: 'Your favourite photos (up to 3)',
    photosHint: (mb) => `Upload photos of any file size — they are automatically optimized down to ~${mb} MB before upload (JPG, PNG, WebP, HEIC, GIF, TIFF).`,
    photosChooseBtn: 'Choose photos',
    photosCounter: (n) => `${n} / ${MAX_CLIENT_PHOTOS}`,
    photosRemoveAria: 'Remove photo',
    photosLimitErr: `You can attach up to ${MAX_CLIENT_PHOTOS} photos.`,
    photosTypeErr: (name) => `"${name}" is not a supported image. Please choose JPG, PNG, WebP, GIF, HEIC, BMP, or TIFF.`,
    photosTooLargeRawErr: (name, mb) => `"${name}" (${mb} MB) could not be compressed in this browser. Please export it as JPG or PNG and try again.`,
    photosConsentLabel: 'I agree that my selected photos may be published together with this review on dominikphotofficial.lt.',
    photosConsentErr: 'Please confirm permission to publish the selected photos, or remove them before submitting.',
    photosOptimizing: (curr, total, mb) => `Optimizing photo ${curr} / ${total} (${mb} MB)...`,
    photosUploading: (curr, total, mb) => `Uploading photo ${curr} / ${total} (${mb} MB)...`,
    photosUploadErr: 'Could not upload photos. Check your connection and try again.',
    photosPermissionErr: 'Storage rejected the photo upload temporarily. Please try again or submit without photos.'
  },
  pl: {
    photosNotSaved: 'Opinia została zapisana, ale nie udało się dołączyć zdjęć. Wyślij mi je w wiadomości prywatnej.',
    expiredTitle: 'Link wygasł',
    expiredBody: 'Ten link do wystawienia opinii stracił ważność. Napisz do mnie, jeśli chcesz otrzymać nowy.',
    noteLabel: 'Wiadomość od fotografa',
    linksLabel: 'Przydatne linki',
    galleryBtn: 'Zobacz galerię zdjęć',
    locationSummaryLabel: 'Miejsce',
    socialSummaryLabel: 'Profil',
    locationLabel: 'Miejsce sesji (miasto / lokalizacja)',
    locationPlaceholder: 'np. Kowno, Stare Miasto',
    socialLinkLabel: (net) => `Link do Twojego profilu ${net} (opcjonalnie)`,
    photosHeading: 'Twoje ulubione zdjęcia (do 3)',
    photosHint: (mb) => `Możesz dodać zdjęcia dowolnego rozmiaru — zostaną automatycznie skompresowane do ~${mb} MB przed wysłaniem.`,
    photosChooseBtn: 'Wybierz zdjęcia',
    photosCounter: (n) => `${n} / ${MAX_CLIENT_PHOTOS}`,
    photosRemoveAria: 'Usuń zdjęcie',
    photosLimitErr: `Możesz dodać maksymalnie ${MAX_CLIENT_PHOTOS} zdjęcia.`,
    photosTypeErr: (name) => `Plik „${name}” nie jest obsługiwanym obrazem.`,
    photosTooLargeRawErr: (name, mb) => `Plik „${name}” (${mb} MB) nie może być skompresowany w tej przeglądarce. Zapisz go jako JPG lub PNG.`,
    photosConsentLabel: 'Wyrażam zgodę na publikację wybranych zdjęć razem z moją opinią na stronie dominikphotofficial.lt.',
    photosConsentErr: 'Zaznacz zgodę na publikację zdjęć lub usuń je przed wysłaniem.',
    photosOptimizing: (curr, total, mb) => `Optymalizacja zdjęcia ${curr} / ${total} (${mb} MB)...`,
    photosUploading: (curr, total, mb) => `Przesyłanie zdjęcia ${curr} / ${total} (${mb} MB)...`,
    photosUploadErr: 'Nie udało się przesłać zdjęć. Sprawdź połączenie i spróbuj ponownie.',
    photosPermissionErr: 'Błąd uprawnień magazynu. Spróbuj ponownie lub wyślij bez zdjęć.'
  },
  ru: {
    photosNotSaved: 'Отзыв сохранён, но фотографии прикрепить не удалось. Пришлите их мне личным сообщением.',
    expiredTitle: 'Срок действия ссылки истёк',
    expiredBody: 'Эта ссылка для отзыва больше не действительна. Напишите мне, если нужна новая ссылка.',
    noteLabel: 'Сообщение от фотографа',
    linksLabel: 'Полезные ссылки',
    galleryBtn: 'Открыть галерею фото',
    locationSummaryLabel: 'Место',
    socialSummaryLabel: 'Профиль',
    locationLabel: 'Место фотосессии (город / локация)',
    locationPlaceholder: 'например, Каунас, Старый город',
    socialLinkLabel: (net) => `Ссылка на ваш профиль ${net} (необязательно)`,
    photosHeading: 'Ваши любимые фото (до 3 шт.)',
    photosHint: (mb) => `Можно выбрать фото любого размера (МБ) — они автоматически сожмутся до ~${mb} МБ перед отправкой (JPG, PNG, WebP, HEIC, GIF, TIFF).`,
    photosChooseBtn: 'Выбрать фотографии',
    photosCounter: (n) => `${n} / ${MAX_CLIENT_PHOTOS}`,
    photosRemoveAria: 'Удалить фото',
    photosLimitErr: `Можно загрузить максимум ${MAX_CLIENT_PHOTOS} фотографии.`,
    photosTypeErr: (name) => `Файл «${name}» не поддерживается как изображение.`,
    photosTooLargeRawErr: (name, mb) => `Файл «${name}» (${mb} МБ) не удалось сжать автоматически в этом браузере. Сохраните его как JPG или PNG.`,
    photosConsentLabel: 'Я согласен(а), что выбранные мной фотографии будут опубликованы вместе с отзывом на сайте dominikphotofficial.lt.',
    photosConsentErr: 'Подтвердите согласие на публикацию выбранных фото или удалите их перед отправкой.',
    photosOptimizing: (curr, total, mb) => `Оптимизация фото ${curr} / ${total} (${mb} МБ)...`,
    photosUploading: (curr, total, mb) => `Загрузка фото ${curr} / ${total} (${mb} МБ)...`,
    photosUploadErr: 'Не удалось загрузить фотографии. Проверьте соединение и попробуйте снова.',
    photosPermissionErr: 'Хранилище отклонило загрузку. Попробуйте ещё раз или отправьте отзыв без фото.'
  },
  kr: {
    photosNotSaved: '후기는 저장되었지만 사진을 첨부하지 못했습니다. 사진은 개인 메시지로 보내 주세요.',
    expiredTitle: '링크가 만료되었습니다',
    expiredBody: '이 후기 초대 링크의 유효기간이 지났습니다. 새 링크가 필요하면 연락해 주세요.',
    noteLabel: '작가의 메시지',
    linksLabel: '유용한 링크',
    galleryBtn: '사진 갤러리 열기',
    locationSummaryLabel: '장소',
    socialSummaryLabel: '프로필',
    locationLabel: '촬영 장소 (도시 / 위치)',
    locationPlaceholder: '예: 카우나스 구시가지',
    socialLinkLabel: (net) => `${net} 프로필 링크 (선택 사항)`,
    photosHeading: '마음에 드는 사진 (최대 3장)',
    photosHint: (mb) => `용량 제한 없이 어떤 크기의 사진이든 선택할 수 있으며, 업로드 전 자동으로 약 ${mb}MB 이하로 최적화됩니다.`,
    photosChooseBtn: '사진 선택',
    photosCounter: (n) => `${n} / ${MAX_CLIENT_PHOTOS}`,
    photosRemoveAria: '사진 삭제',
    photosLimitErr: `사진은 최대 ${MAX_CLIENT_PHOTOS}장까지 첨부할 수 있습니다.`,
    photosTypeErr: (name) => `파일 "${name}"은(는) 지원되는 이미지 형식이 아닙니다.`,
    photosTooLargeRawErr: (name, mb) => `"${name}" (${mb}MB) 파일은 브라우저에서 자동 압축할 수 없습니다. JPG 또는 PNG로 변환 후 다시 시도해 주세요.`,
    photosConsentLabel: '선택한 사진이 이 후기와 함께 dominikphotofficial.lt 웹사이트에 공개되는 것에 동의합니다.',
    photosConsentErr: '선택한 사진의 공개 동의를 체크하거나 사진을 삭제한 뒤 제출해 주세요.',
    photosOptimizing: (curr, total, mb) => `사진 최적화 중 ${curr} / ${total} (${mb}MB)...`,
    photosUploading: (curr, total, mb) => `사진 업로드 중 ${curr} / ${total} (${mb}MB)...`,
    photosUploadErr: '사진을 업로드하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.',
    photosPermissionErr: '저장소 업로드가 거부되었습니다. 다시 시도하거나 사진 없이 제출해 주세요.'
  }
};

let currentLang = 'lt';
let currentSocialNetwork = 'instagram';
let draftKey = '';
let allowPhotosFlag = true;
let selectedFiles = [];
let previewUrls = [];
let targetMaxPhotoMB = DEFAULT_TARGET_MAX_MB;
let targetMBLoaded = false;

export function getTargetMaxPhotoMB() {
  return targetMaxPhotoMB;
}

export function setTargetMaxPhotoMB(mb) {
  const num = Number(mb);
  if (Number.isFinite(num) && num >= 0.3 && num <= 10) {
    targetMaxPhotoMB = Math.round(num * 10) / 10;
    const hintEl = document.getElementById('dp-rt-upload-hint');
    if (hintEl) {
      const c = COPY[currentLang] || COPY.lt;
      hintEl.textContent = c.photosHint(targetMaxPhotoMB);
    }
  }
  return targetMaxPhotoMB;
}

async function loadConfiguredTargetMB() {
  if (targetMBLoaded) return targetMaxPhotoMB;
  targetMBLoaded = true;
  try {
    const snap = await getDoc(doc(db, 'settings', 'reviews'));
    if (snap.exists()) {
      const configured = Number(snap.data()?.maxReviewPhotoMB);
      if (Number.isFinite(configured) && configured >= 0.3 && configured <= 10) {
        setTargetMaxPhotoMB(configured);
      }
    }
  } catch (_) {}
  return targetMaxPhotoMB;
}

function formatMB(bytes) {
  return (Math.max(0, Number(bytes) || 0) / (1024 * 1024)).toFixed(bytes < 1024 * 1024 ? 2 : 1);
}

function safeHttpUrl(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length > 500) return '';
  try {
    const u = new URL(s);
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.toString() : '';
  } catch (_) {
    return '';
  }
}

// Normalizes user-entered social handles/links so Firestore isSafeOptionalUrl never rejects valid submissions
export function normalizeReviewSocialUrl(raw, socialNetwork = 'instagram') {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('@')) {
    const handle = s.slice(1).replace(/[^a-zA-Z0-9._-]/g, '');
    if (!handle) return '';
    if (socialNetwork === 'tiktok') return `https://tiktok.com/@${handle}`;
    if (socialNetwork === 'facebook') return `https://facebook.com/${handle}`;
    return `https://instagram.com/${handle}`;
  }
  if (/^https?:\/\//i.test(s)) return safeHttpUrl(s);
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(s)) return safeHttpUrl(`https://${s}`);
  return '';
}

// The network follows the link the client actually entered, not only what the invitation says
export function detectSocialNetwork(raw, fallback = 'instagram') {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s.startsWith('@')) return fallback;
  if (/(^|[/.])(instagram\.com|instagr\.am)(\/|$)/.test(s)) return 'instagram';
  if (/(^|[/.])(facebook\.com|fb\.com|fb\.me)(\/|$)/.test(s)) return 'facebook';
  if (/(^|[/.])tiktok\.com(\/|$)/.test(s)) return 'tiktok';
  return /^https?:\/\/|^[a-z0-9.-]+\.[a-z]{2,}\//.test(s) ? 'other' : fallback;
}

function readDraft() {
  try { return draftKey ? (localStorage.getItem(draftKey) || '') : ''; } catch (_) { return ''; }
}

function writeDraft(text) {
  try {
    if (!draftKey) return;
    if (text) localStorage.setItem(draftKey, text);
    else localStorage.removeItem(draftKey);
  } catch (_) {}
}

// Comment field: visible length limit, and the text survives a reload or a lost connection
function enhanceCommentField(token) {
  const field = document.getElementById('rev-comment');
  if (!field) return;
  draftKey = token ? `dp_review_draft_${token}` : '';
  field.maxLength = 2000;
  if (!field.value) field.value = readDraft();
  let counter = document.getElementById('dp-rt-char-count');
  if (!counter) {
    counter = document.createElement('div');
    counter.id = 'dp-rt-char-count';
    counter.className = 'dp-rt-char-count';
    field.insertAdjacentElement('afterend', counter);
    field.addEventListener('input', () => {
      counter.textContent = `${field.value.length} / 2000`;
      writeDraft(field.value);
    });
  }
  counter.textContent = `${field.value.length} / 2000`;
}

// Star rating: each star is announced, and arrow keys change the rating
function enhanceStarPicker() {
  const stars = Array.from(document.querySelectorAll('#star-picker .star-item'));
  if (!stars.length || stars[0].dataset.enhanced) return;
  const syncTabStops = () => stars.forEach((s) => { s.tabIndex = s.getAttribute('aria-checked') === 'true' ? 0 : -1; });
  stars.forEach((star, idx) => {
    star.dataset.enhanced = '1';
    star.setAttribute('aria-label', `${idx + 1} / 5`);
    star.addEventListener('click', syncTabStops);
    star.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const next = stars[Math.max(0, Math.min(stars.length - 1, idx + step))];
      next.click();
      next.focus();
    });
  });
  syncTabStops();
}

export function detectReviewLang() {
  const m = window.location.pathname.match(/^\/(en|pl|ru|kr)\/(?:review|reviews)(?:\/|$)/i);
  return m ? m[1].toLowerCase() : 'lt';
}

export function isReviewTokenExpired(data) {
  if (!data || !data.expiresAt) return false;
  let ms = NaN;
  if (typeof data.expiresAt.toMillis === 'function') {
    ms = data.expiresAt.toMillis();
  } else if (typeof data.expiresAt.seconds === 'number') {
    ms = data.expiresAt.seconds * 1000;
  } else {
    ms = new Date(data.expiresAt).getTime();
  }
  return Number.isFinite(ms) && ms > 0 && Date.now() >= ms;
}

export function getExpiredBannerHtml(lang) {
  const c = COPY[lang] || COPY.lt;
  return `<strong>${c.expiredTitle}</strong><br>${c.expiredBody}`;
}

function injectExtrasStyles() {
  if (document.getElementById('dp-review-token-extras-css')) return;
  const style = document.createElement('style');
  style.id = 'dp-review-token-extras-css';
  style.textContent = `
    .dp-rt-char-count {
      margin-top: 6px;
      font-size: 0.76rem;
      text-align: right;
      color: var(--text-muted, #5b6663);
      font-variant-numeric: tabular-nums;
    }
    #star-picker .star-item:focus-visible { outline: 2px solid var(--accent, #113939); outline-offset: 2px; }
    .dp-rt-meta-row {
      display: flex;
      flex-wrap: wrap;
      gap: 10px 18px;
      margin-bottom: 10px;
      font-size: 0.86rem;
      color: var(--text, #141918);
    }
    .dp-rt-meta-item strong {
      font-size: 0.72rem;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--accent, #113939);
      margin-right: 6px;
    }
    .dp-rt-upload-box {
      margin-bottom: var(--sp-4, 24px);
      padding: var(--sp-3, 16px);
      border: 1px dashed var(--border, #cfd8d6);
      border-radius: var(--radius, 2px);
      background: var(--bg-soft, #fafaf8);
    }
    .dp-rt-upload-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 6px;
    }
    .dp-rt-upload-title {
      font-size: 0.84rem;
      font-weight: 600;
      color: var(--text, #141918);
    }
    .dp-rt-upload-count {
      font-size: 0.76rem;
      font-weight: 600;
      color: var(--accent, #113939);
      font-variant-numeric: tabular-nums;
    }
    .dp-rt-upload-hint {
      margin: 0 0 12px;
      font-size: 0.8rem;
      line-height: 1.45;
      color: var(--text-muted, #5b6663);
    }
    .dp-rt-upload-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 9px 16px;
      border: 1px solid var(--accent, #113939);
      border-radius: var(--radius, 2px);
      background: #ffffff;
      color: var(--accent, #113939);
      font-family: inherit;
      font-size: 0.8rem;
      font-weight: 600;
      cursor: pointer;
      transition: background 160ms ease, color 160ms ease;
    }
    .dp-rt-upload-btn:hover:not(:disabled) {
      background: var(--accent, #113939);
      color: #ffffff;
    }
    .dp-rt-upload-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .dp-rt-previews {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      margin-top: 12px;
    }
    @media (max-width: 520px) {
      .dp-rt-previews { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    .dp-rt-preview-tile {
      position: relative;
      aspect-ratio: 4 / 3;
      border: 1px solid var(--border, #d9e0de);
      border-radius: var(--radius, 2px);
      overflow: hidden;
      background: #eef0ef;
    }
    .dp-rt-preview-tile img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .dp-rt-size-tag {
      position: absolute;
      left: 4px;
      bottom: 4px;
      padding: 2px 6px;
      font-size: 0.66rem;
      font-weight: 600;
      color: #ffffff;
      background: rgba(17, 57, 57, 0.84);
      border-radius: 2px;
      font-variant-numeric: tabular-nums;
    }
    .dp-rt-preview-remove {
      position: absolute;
      top: 4px;
      right: 4px;
      width: 24px;
      height: 24px;
      border: 0;
      border-radius: 2px;
      background: rgba(15, 22, 20, 0.84);
      color: #ffffff;
      font-size: 16px;
      line-height: 1;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .dp-rt-consent {
      display: none;
      align-items: flex-start;
      gap: 9px;
      margin-top: 12px;
      font-size: 0.8rem;
      line-height: 1.45;
      color: var(--text, #141918);
      cursor: pointer;
    }
    .dp-rt-consent.is-visible { display: flex; }
    .dp-rt-consent input[type="checkbox"] {
      width: 16px;
      height: 16px;
      margin-top: 2px;
      flex-shrink: 0;
      accent-color: var(--accent, #113939);
      cursor: pointer;
    }
    .dp-rt-error {
      margin-top: 8px;
      font-size: 0.8rem;
      color: #a62b2b;
      display: none;
    }
    .dp-rt-error.is-visible { display: block; }
  `;
  document.head.appendChild(style);
}

function revokePreviews() {
  previewUrls.forEach((u) => {
    try { URL.revokeObjectURL(u); } catch (_) {}
  });
  previewUrls = [];
}

function setUploadError(msg) {
  const errEl = document.getElementById('dp-rt-photo-error');
  if (!errEl) return;
  errEl.textContent = msg || '';
  errEl.classList.toggle('is-visible', Boolean(msg));
}

function renderPhotoPreviews() {
  const c = COPY[currentLang] || COPY.lt;
  const grid = document.getElementById('dp-rt-previews');
  const countEl = document.getElementById('dp-rt-photo-count');
  const pickBtn = document.getElementById('dp-rt-pick-btn');
  const consentWrap = document.getElementById('dp-rt-consent-wrap');
  const consentChk = document.getElementById('dp-rt-photo-consent');

  if (countEl) countEl.textContent = c.photosCounter(selectedFiles.length);
  if (pickBtn) pickBtn.disabled = selectedFiles.length >= MAX_CLIENT_PHOTOS;
  if (consentWrap) consentWrap.classList.toggle('is-visible', selectedFiles.length > 0);
  if (selectedFiles.length === 0 && consentChk) consentChk.checked = false;

  if (!grid) return;
  revokePreviews();
  grid.textContent = '';

  selectedFiles.forEach((file, idx) => {
    const url = URL.createObjectURL(file);
    previewUrls.push(url);

    const tile = document.createElement('div');
    tile.className = 'dp-rt-preview-tile';

    const img = document.createElement('img');
    img.src = url;
    img.alt = file.name || `Photo ${idx + 1}`;

    const sizeTag = document.createElement('span');
    sizeTag.className = 'dp-rt-size-tag';
    sizeTag.textContent = `${formatMB(file.size)} MB`;

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'dp-rt-preview-remove';
    removeBtn.textContent = '×';
    removeBtn.setAttribute('aria-label', c.photosRemoveAria);
    removeBtn.addEventListener('click', () => {
      selectedFiles.splice(idx, 1);
      setUploadError('');
      renderPhotoPreviews();
    });

    tile.appendChild(img);
    tile.appendChild(sizeTag);
    tile.appendChild(removeBtn);
    grid.appendChild(tile);
  });
}

function injectLocationField(data, c, options) {
  if (options?.skipLocationField) return;
  const old = document.getElementById('dp-rt-location-wrap');
  if (old) old.remove();

  const tagInput = document.getElementById('rev-tag');
  if (!tagInput || !tagInput.parentNode) return;

  const wrap = document.createElement('div');
  wrap.id = 'dp-rt-location-wrap';
  wrap.style.marginBottom = 'var(--sp-3, 16px)';

  const label = document.createElement('label');
  label.className = 'form-label';
  label.setAttribute('for', 'rev-location');
  label.textContent = c.locationLabel;

  const input = document.createElement('input');
  input.type = 'text';
  input.id = 'rev-location';
  input.className = 'form-input-control';
  input.maxLength = 150;
  input.placeholder = c.locationPlaceholder;
  input.value = typeof data?.location === 'string' ? data.location.trim().slice(0, 150) : '';

  wrap.appendChild(label);
  wrap.appendChild(input);
  tagInput.parentNode.insertAdjacentElement('afterend', wrap);
}

function injectPhotoUploader(c, options) {
  const old = document.getElementById('dp-rt-photo-box');
  if (old) old.remove();
  if (!allowPhotosFlag) return;

  const anchorEl = options?.uploaderBeforeEl
    || document.getElementById('submit-review-btn')
    || document.getElementById('rv-submit-btn');
  if (!anchorEl || !anchorEl.parentNode) return;

  const box = document.createElement('div');
  box.id = 'dp-rt-photo-box';
  box.className = 'dp-rt-upload-box';

  const head = document.createElement('div');
  head.className = 'dp-rt-upload-head';
  const title = document.createElement('span');
  title.className = 'dp-rt-upload-title';
  title.textContent = c.photosHeading;
  const counter = document.createElement('span');
  counter.id = 'dp-rt-photo-count';
  counter.className = 'dp-rt-upload-count';
  counter.textContent = c.photosCounter(0);
  head.appendChild(title);
  head.appendChild(counter);

  const hint = document.createElement('p');
  hint.id = 'dp-rt-upload-hint';
  hint.className = 'dp-rt-upload-hint';
  hint.textContent = c.photosHint(targetMaxPhotoMB);

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.id = 'dp-rt-photo-input';
  fileInput.accept = 'image/*';
  fileInput.multiple = true;
  fileInput.style.display = 'none';

  const pickBtn = document.createElement('button');
  pickBtn.type = 'button';
  pickBtn.id = 'dp-rt-pick-btn';
  pickBtn.className = 'dp-rt-upload-btn';
  pickBtn.textContent = `+ ${c.photosChooseBtn}`;
  pickBtn.addEventListener('click', () => fileInput.click());

  // Accept ANY image MB size on select — smart auto-compression shrinks it before upload
  fileInput.addEventListener('change', () => {
    setUploadError('');
    const incoming = Array.from(fileInput.files || []);
    fileInput.value = '';
    if (!incoming.length) return;

    for (const file of incoming) {
      if (selectedFiles.length >= MAX_CLIENT_PHOTOS) {
        setUploadError(c.photosLimitErr);
        break;
      }
      const isImageMime = (file.type && file.type.startsWith('image/')) || ALLOWED_PHOTO_TYPES.has(file.type);
      const isImageExt = /\.(jpe?g|png|webp|gif|heic|heif|bmp|tiff?|avif)$/i.test(file.name || '');
      if ((!isImageMime && !isImageExt) || !file.size) {
        setUploadError(c.photosTypeErr(file.name || 'file'));
        continue;
      }
      const dup = selectedFiles.some((f) => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified);
      if (!dup) selectedFiles.push(file);
    }
    renderPhotoPreviews();
  });

  const previews = document.createElement('div');
  previews.id = 'dp-rt-previews';
  previews.className = 'dp-rt-previews';

  const consentLabel = document.createElement('label');
  consentLabel.id = 'dp-rt-consent-wrap';
  consentLabel.className = 'dp-rt-consent';
  const consentChk = document.createElement('input');
  consentChk.type = 'checkbox';
  consentChk.id = 'dp-rt-photo-consent';
  consentChk.addEventListener('change', () => {
    if (consentChk.checked) setUploadError('');
  });
  const consentText = document.createElement('span');
  consentText.textContent = c.photosConsentLabel;
  consentLabel.appendChild(consentChk);
  consentLabel.appendChild(consentText);

  const errEl = document.createElement('div');
  errEl.id = 'dp-rt-photo-error';
  errEl.className = 'dp-rt-error';
  errEl.setAttribute('role', 'alert');

  box.appendChild(head);
  box.appendChild(hint);
  box.appendChild(fileInput);
  box.appendChild(pickBtn);
  box.appendChild(previews);
  box.appendChild(consentLabel);
  box.appendChild(errEl);

  anchorEl.parentNode.insertBefore(box, anchorEl);
  renderPhotoPreviews();
}

export function applyReviewTokenExtras(data, langOverride, options = {}) {
  injectExtrasStyles();
  const lang = COPY[langOverride] ? langOverride : detectReviewLang();
  currentLang = lang;
  const c = COPY[lang] || COPY.lt;

  // Load dynamic target MB setting from Firestore in the background
  loadConfiguredTargetMB();

  selectedFiles = [];
  revokePreviews();

  currentSocialNetwork = ['facebook', 'instagram', 'tiktok', 'other'].includes(data?.socialNetwork)
    ? data.socialNetwork
    : 'instagram';
  allowPhotosFlag = data?.allowClientPhotos !== false;

  const linkInput = options.linkInputEl || document.getElementById('rev-link');
  const safePrefillLink = safeHttpUrl(data && data.reviewLink);
  if (linkInput) {
    if (safePrefillLink && !linkInput.value.trim()) linkInput.value = safePrefillLink;
    const netLabel = SOCIAL_LABELS[currentSocialNetwork] || 'Social';
    const placeholderMap = {
      facebook: 'https://facebook.com/...',
      instagram: 'https://instagram.com/...',
      tiktok: 'https://tiktok.com/@...',
      other: 'https://...'
    };
    linkInput.placeholder = placeholderMap[currentSocialNetwork] || 'https://...';
    const linkLabel = document.querySelector(`label[for="${linkInput.id}"]`);
    if (linkLabel && data?.socialNetwork) {
      linkLabel.textContent = c.socialLinkLabel(netLabel);
    }
  }

  enhanceCommentField(data?.token);
  enhanceStarPicker();
  injectLocationField(data, c, options);
  injectPhotoUploader(c, options);

  const oldBox = document.getElementById('review-token-extras');
  if (oldBox) oldBox.remove();

  const locationText = data && typeof data.location === 'string' ? data.location.trim() : '';
  const noteText = data && typeof data.personalNote === 'string' ? data.personalNote.trim() : '';
  const galleryUrl = safeHttpUrl(data && data.galleryUrl);
  const extLinks = Array.isArray(data && data.externalLinks)
    ? data.externalLinks
        .map((x) => ({
          label: String((x && x.label) || '').trim().slice(0, 80),
          url: safeHttpUrl(x && x.url)
        }))
        .filter((x) => x.label && x.url)
    : [];

  if (!locationText && !safePrefillLink && !noteText && !galleryUrl && extLinks.length === 0) return;

  const banner = options.bannerEl || document.getElementById('review-token-banner');
  if (!banner || !banner.parentNode) return;

  const box = document.createElement('div');
  box.id = 'review-token-extras';
  box.style.cssText = 'margin-bottom: var(--sp-4, 20px); padding: var(--sp-3, 16px); border: 1px solid var(--border, #d9e0de); border-radius: var(--radius, 2px); background: var(--bg, #ffffff);';

  if (locationText || safePrefillLink) {
    const metaRow = document.createElement('div');
    metaRow.className = 'dp-rt-meta-row';
    if (!noteText && !galleryUrl && extLinks.length === 0) metaRow.style.marginBottom = '0';

    if (locationText) {
      const locItem = document.createElement('span');
      locItem.className = 'dp-rt-meta-item';
      const strong = document.createElement('strong');
      strong.textContent = `${c.locationSummaryLabel}:`;
      locItem.appendChild(strong);
      locItem.appendChild(document.createTextNode(locationText));
      metaRow.appendChild(locItem);
    }

    if (safePrefillLink) {
      const socItem = document.createElement('span');
      socItem.className = 'dp-rt-meta-item';
      const strong = document.createElement('strong');
      strong.textContent = `${c.socialSummaryLabel}:`;
      const a = document.createElement('a');
      a.href = safePrefillLink;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.style.cssText = 'color: var(--accent, #113939); font-weight: 500; text-decoration: underline;';
      a.textContent = `${SOCIAL_LABELS[currentSocialNetwork] || 'Social'} ↗`;
      socItem.appendChild(strong);
      socItem.appendChild(a);
      metaRow.appendChild(socItem);
    }

    box.appendChild(metaRow);
  }

  if (noteText) {
    const noteLabel = document.createElement('div');
    noteLabel.textContent = c.noteLabel;
    noteLabel.style.cssText = 'font-size: 0.72rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--accent, #113939); margin-bottom: 6px;';

    const noteBody = document.createElement('p');
    noteBody.textContent = noteText;
    noteBody.style.cssText = 'margin: 0; font-size: 0.92rem; line-height: 1.55; color: var(--text, #141918); white-space: pre-wrap;';

    box.appendChild(noteLabel);
    box.appendChild(noteBody);
  }

  if (galleryUrl || extLinks.length > 0) {
    const linksLabel = document.createElement('div');
    linksLabel.textContent = c.linksLabel;
    linksLabel.style.cssText = `font-size: 0.72rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--text-muted, #5b6663); margin-top: ${(noteText || locationText || safePrefillLink) ? '14px' : '0'}; margin-bottom: 8px;`;
    box.appendChild(linksLabel);

    const row = document.createElement('div');
    row.style.cssText = 'display: flex; flex-wrap: wrap; gap: 8px;';

    if (galleryUrl) {
      const a = document.createElement('a');
      a.href = galleryUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.className = 'btn-primary';
      a.style.cssText = 'padding: 9px 16px; font-size: 0.8rem; text-decoration: none;';
      a.textContent = `${c.galleryBtn} ↗`;
      row.appendChild(a);
    }

    extLinks.forEach((item) => {
      const a = document.createElement('a');
      a.href = item.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.className = 'btn-secondary';
      a.style.cssText = 'padding: 8px 14px; font-size: 0.8rem; text-decoration: none;';
      a.textContent = `${item.label} ↗`;
      row.appendChild(a);
    });

    box.appendChild(row);
  }

  banner.insertAdjacentElement('afterend', box);
}

export function getClientReviewExtrasState() {
  const c = COPY[currentLang] || COPY.lt;
  const locationEl = document.getElementById('rev-location') || document.getElementById('rv-location');
  const location = (locationEl?.value || '').trim().slice(0, 150);
  const socialNetwork = detectSocialNetwork(document.getElementById('rev-link')?.value, currentSocialNetwork);
  const consentChecked = Boolean(document.getElementById('dp-rt-photo-consent')?.checked);
  const hasPhotos = allowPhotosFlag && selectedFiles.length > 0;

  if (hasPhotos && !consentChecked) {
    setUploadError(c.photosConsentErr);
    document.getElementById('dp-rt-photo-box')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return {
      ok: false,
      error: c.photosConsentErr,
      location,
      socialNetwork,
      photoConsent: false,
      photoCount: selectedFiles.length,
      targetMaxMB: targetMaxPhotoMB
    };
  }

  setUploadError('');
  return {
    ok: true,
    error: '',
    location,
    socialNetwork,
    photoConsent: hasPhotos ? consentChecked : false,
    photoCount: hasPhotos ? selectedFiles.length : 0,
    targetMaxMB: targetMaxPhotoMB
  };
}

// Loads an image safely in all browsers (createImageBitmap first, HTMLImageElement fallback for Safari/iOS)
async function decodeImageSource(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file);
      return { source: bmp, width: bmp.width, height: bmp.height, cleanup: () => bmp.close?.() };
    } catch (_) {
      // Fallback below
    }
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = objectUrl;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(objectUrl)
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

function canvasToBlobAsync(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

// Adaptive multi-pass optimizer: accepts ANY input MB size and shrinks cleanly to targetMaxMB
export async function optimizePhotoToTargetMB(file, targetMB = DEFAULT_TARGET_MAX_MB) {
  const safeTargetMB = Math.max(0.3, Math.min(10, Number(targetMB) || DEFAULT_TARGET_MAX_MB));
  const targetBytes = safeTargetMB * 1024 * 1024;
  const rawExt = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';

  // Keep small animated GIFs untouched if already under target
  if (file.type === 'image/gif' && file.size <= targetBytes) {
    return { blob: file, ext: 'gif', contentType: 'image/gif' };
  }

  let decoded = null;
  try {
    decoded = await decodeImageSource(file);
  } catch (_) {
    // Non-canvas-decodable format (e.g. HEIC on desktop Chrome/Firefox)
    const fallbackType = ALLOWED_PHOTO_TYPES.has(file.type)
      ? file.type
      : (rawExt === 'heic' ? 'image/heic' : rawExt === 'heif' ? 'image/heif' : 'image/jpeg');
    return { blob: file, ext: rawExt, contentType: fallbackType, untransformed: true };
  }

  try {
    const passes = [
      { maxDim: 2200, quality: 0.88 },
      { maxDim: 1800, quality: 0.82 },
      { maxDim: 1440, quality: 0.76 },
      { maxDim: 1200, quality: 0.70 },
      { maxDim: 960, quality: 0.62 },
      { maxDim: 760, quality: 0.56 }
    ];

    let best = null;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    for (const pass of passes) {
      const scale = Math.min(1, pass.maxDim / Math.max(decoded.width, decoded.height));
      const width = Math.max(1, Math.round(decoded.width * scale));
      const height = Math.max(1, Math.round(decoded.height * scale));
      canvas.width = width;
      canvas.height = height;
      ctx.clearRect(0, 0, width, height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(decoded.source, 0, 0, width, height);

      // Prefer WebP for optimal quality/MB ratio; fallback to JPEG if smaller or WebP unsupported
      let candidate = await canvasToBlobAsync(canvas, 'image/webp', pass.quality);
      let ext = 'webp';
      let contentType = 'image/webp';

      if (!candidate || candidate.size === 0 || candidate.type !== 'image/webp') {
        candidate = await canvasToBlobAsync(canvas, 'image/jpeg', pass.quality);
        ext = 'jpg';
        contentType = 'image/jpeg';
      } else if (candidate.size > targetBytes) {
        const jpgCandidate = await canvasToBlobAsync(canvas, 'image/jpeg', Math.max(0.55, pass.quality - 0.05));
        if (jpgCandidate && jpgCandidate.size > 0 && jpgCandidate.size < candidate.size) {
          candidate = jpgCandidate;
          ext = 'jpg';
          contentType = 'image/jpeg';
        }
      }

      if (candidate && candidate.size > 0 && (!best || candidate.size < best.blob.size)) {
        best = { blob: candidate, ext, contentType };
      }
      if (candidate && candidate.size > 0 && candidate.size <= targetBytes) {
        return { blob: candidate, ext, contentType };
      }
    }

    if (best) return best;
  } finally {
    decoded?.cleanup?.();
  }

  return { blob: file, ext: rawExt, contentType: ALLOWED_PHOTO_TYPES.has(file.type) ? file.type : 'image/jpeg' };
}

export async function uploadClientReviewPhotos(token, onProgress) {
  const c = COPY[currentLang] || COPY.lt;
  if (!allowPhotosFlag || selectedFiles.length === 0) return [];
  const cleanToken = String(token || '').trim();
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(cleanToken)) {
    throw new Error('Invalid review token.');
  }

  const maxMB = await loadConfiguredTargetMB();
  const list = selectedFiles.slice(0, MAX_CLIENT_PHOTOS);
  const urls = [];
  const uploadedRefs = [];

  try {
    for (let i = 0; i < list.length; i++) {
      const origFile = list[i];
      if (typeof onProgress === 'function') {
        onProgress(c.photosOptimizing(i + 1, list.length, formatMB(origFile.size)), i + 1, list.length);
      }

      const prepared = await optimizePhotoToTargetMB(origFile, maxMB);

      if (prepared.blob.size >= STORAGE_SAFETY_MAX_BYTES) {
        const err = new Error(c.photosTooLargeRawErr(origFile.name || 'photo', formatMB(prepared.blob.size)));
        err.userMessage = err.message;
        throw err;
      }

      if (typeof onProgress === 'function') {
        onProgress(c.photosUploading(i + 1, list.length, formatMB(prepared.blob.size)), i + 1, list.length);
      }

      const rand = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID().slice(0, 8)
        : Math.random().toString(36).slice(2, 10);
      const fileName = `${Date.now()}_${i}_${rand}.${prepared.ext}`;
      const storageRef = ref(storage, `review_token_uploads/${cleanToken}/${fileName}`);
      await uploadBytes(storageRef, prepared.blob, { contentType: prepared.contentType });
      uploadedRefs.push(storageRef);
      urls.push(await getDownloadURL(storageRef));
    }
    return urls;
  } catch (err) {
    await Promise.allSettled(uploadedRefs.map((r) => deleteObject(r)));
    let friendly = err?.userMessage || c.photosUploadErr;
    if (err && (err.code === 'storage/unauthorized' || err.code === 'storage/permission-denied')) {
      friendly = c.photosPermissionErr;
    }
    setUploadError(friendly);
    throw err;
  }
}

// Saves the review and redeems the invitation in one step. If the database refuses the photos,
// the text is still saved: a client should not lose a written review because of an attachment.
export async function commitInvitedReview(tokenId, payload) {
  const reviewRef = doc(collection(db, 'reviews'));
  const commit = (data) => {
    const batch = writeBatch(db);
    batch.set(reviewRef, data);
    batch.update(doc(db, 'review_tokens', tokenId), { used: true, usedAt: serverTimestamp(), reviewId: reviewRef.id });
    return batch.commit();
  };
  let warning = '';
  try {
    await commit(payload);
  } catch (err) {
    if (err?.code !== 'permission-denied' || !payload.photos?.length) throw err;
    const { photos, photoConsent, ...textOnly } = payload;
    await commit(textOnly);
    warning = (COPY[currentLang] || COPY.lt).photosNotSaved;
  }
  return { id: reviewRef.id, warning };
}

export function resetClientReviewPhotos() {
  writeDraft('');
  selectedFiles = [];
  revokePreviews();
  renderPhotoPreviews();
}
