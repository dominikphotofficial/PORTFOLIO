import { storage } from '/firebase-config.js';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-storage.js';

const MAX_CLIENT_PHOTOS = 3;
const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif'
]);

const SOCIAL_LABELS = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  other: 'Social'
};

const COPY = {
  lt: {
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
    photosHint: 'Galite pridėti iki 3 nuotraukų iš fotosesijos, kurios Jums labiausiai patiko (JPG, PNG, WebP, HEIC, iki 15 MB).',
    photosChooseBtn: 'Pasirinkti nuotraukas',
    photosCounter: (n) => `${n} / ${MAX_CLIENT_PHOTOS}`,
    photosRemoveAria: 'Pašalinti nuotrauką',
    photosLimitErr: `Galima pridėti daugiausiai ${MAX_CLIENT_PHOTOS} nuotraukas.`,
    photosTypeErr: (name) => `Netinkamas failas „${name}“. Leidžiami JPG, PNG, WebP, GIF, HEIC formatai iki 15 MB.`,
    photosConsentLabel: 'Sutinku, kad mano pasirinktos nuotraukos būtų viešai rodomos kartu su šiuo atsiliepimu svetainėje dominikphotofficial.lt.',
    photosConsentErr: 'Pažymėkite sutikimą publikuoti pasirinktas nuotraukas arba pašalinkite jas prieš pateikiant.',
    photosUploading: (curr, total) => `Įkeliama nuotrauka ${curr} / ${total}...`,
    photosUploadErr: 'Nepavyko įkelti nuotraukų. Patikrinkite ryšį ir bandykite dar kartą.'
  },
  en: {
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
    photosHint: 'You can attach up to 3 favourite photos from the shoot (JPG, PNG, WebP, HEIC, up to 15 MB each).',
    photosChooseBtn: 'Choose photos',
    photosCounter: (n) => `${n} / ${MAX_CLIENT_PHOTOS}`,
    photosRemoveAria: 'Remove photo',
    photosLimitErr: `You can attach up to ${MAX_CLIENT_PHOTOS} photos.`,
    photosTypeErr: (name) => `Invalid file "${name}". Allowed formats: JPG, PNG, WebP, GIF, HEIC up to 15 MB.`,
    photosConsentLabel: 'I agree that my selected photos may be published together with this review on dominikphotofficial.lt.',
    photosConsentErr: 'Please confirm permission to publish the selected photos, or remove them before submitting.',
    photosUploading: (curr, total) => `Uploading photo ${curr} / ${total}...`,
    photosUploadErr: 'Could not upload photos. Check your connection and try again.'
  },
  pl: {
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
    photosHint: 'Możesz dodać do 3 ulubionych zdjęć z sesji (JPG, PNG, WebP, HEIC, do 15 MB).',
    photosChooseBtn: 'Wybierz zdjęcia',
    photosCounter: (n) => `${n} / ${MAX_CLIENT_PHOTOS}`,
    photosRemoveAria: 'Usuń zdjęcie',
    photosLimitErr: `Możesz dodać maksymalnie ${MAX_CLIENT_PHOTOS} zdjęcia.`,
    photosTypeErr: (name) => `Nieprawidłowy plik „${name}”. Dozwolone formaty: JPG, PNG, WebP, GIF, HEIC do 15 MB.`,
    photosConsentLabel: 'Wyrażam zgodę na publikację wybranych zdjęć razem z moją opinią na stronie dominikphotofficial.lt.',
    photosConsentErr: 'Zaznacz zgodę na publikację zdjęć lub usuń je przed wysłaniem.',
    photosUploading: (curr, total) => `Przesyłanie zdjęcia ${curr} / ${total}...`,
    photosUploadErr: 'Nie udało się przesłać zdjęć. Sprawdź połączenie i spróbuj ponownie.'
  },
  ru: {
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
    photosHint: 'Выберите до 3 фотографий со съёмки, которые понравились вам больше всего (JPG, PNG, WebP, HEIC, до 15 МБ).',
    photosChooseBtn: 'Выбрать фотографии',
    photosCounter: (n) => `${n} / ${MAX_CLIENT_PHOTOS}`,
    photosRemoveAria: 'Удалить фото',
    photosLimitErr: `Можно загрузить максимум ${MAX_CLIENT_PHOTOS} фотографии.`,
    photosTypeErr: (name) => `Неподходящий файл «${name}». Разрешены JPG, PNG, WebP, GIF, HEIC до 15 МБ.`,
    photosConsentLabel: 'Я согласен(а), что выбранные мной фотографии будут опубликованы вместе с отзывом на сайте dominikphotofficial.lt.',
    photosConsentErr: 'Подтвердите согласие на публикацию выбранных фото или удалите их перед отправкой.',
    photosUploading: (curr, total) => `Загрузка фото ${curr} / ${total}...`,
    photosUploadErr: 'Не удалось загрузить фотографии. Проверьте соединение и попробуйте снова.'
  },
  kr: {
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
    photosHint: '촬영 사진 중 가장 마음에 드는 사진을 최대 3장까지 첨부할 수 있습니다 (JPG, PNG, WebP, HEIC, 각 15MB 이하).',
    photosChooseBtn: '사진 선택',
    photosCounter: (n) => `${n} / ${MAX_CLIENT_PHOTOS}`,
    photosRemoveAria: '사진 삭제',
    photosLimitErr: `사진은 최대 ${MAX_CLIENT_PHOTOS}장까지 첨부할 수 있습니다.`,
    photosTypeErr: (name) => `올바르지 않은 파일 "${name}". JPG, PNG, WebP, GIF, HEIC (15MB 이하)만 가능합니다.`,
    photosConsentLabel: '선택한 사진이 이 후기와 함께 dominikphotofficial.lt 웹사이트에 공개되는 것에 동의합니다.',
    photosConsentErr: '선택한 사진의 공개 동의를 체크하거나 사진을 삭제한 뒤 제출해 주세요.',
    photosUploading: (curr, total) => `사진 업로드 중 ${curr} / ${total}...`,
    photosUploadErr: '사진을 업로드하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.'
  }
};

let currentLang = 'lt';
let currentSocialNetwork = 'facebook';
let allowPhotosFlag = true;
let selectedFiles = [];
let previewUrls = [];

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

export function detectReviewLang() {
  const m = window.location.pathname.match(/^\/(en|pl|ru|kr)\/review(?:\/|$)/i);
  return m ? m[1].toLowerCase() : 'lt';
}

export function isReviewTokenExpired(data) {
  if (!data || !data.expiresAt) return false;
  const ms = typeof data.expiresAt.toMillis === 'function'
    ? data.expiresAt.toMillis()
    : new Date(data.expiresAt).getTime();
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
    tile.appendChild(removeBtn);
    grid.appendChild(tile);
  });
}

function injectLocationField(data, c) {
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

function injectPhotoUploader(c) {
  const old = document.getElementById('dp-rt-photo-box');
  if (old) old.remove();
  if (!allowPhotosFlag) return;

  const submitBtn = document.getElementById('submit-review-btn');
  if (!submitBtn || !submitBtn.parentNode) return;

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
  hint.className = 'dp-rt-upload-hint';
  hint.textContent = c.photosHint;

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.id = 'dp-rt-photo-input';
  fileInput.accept = 'image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif';
  fileInput.multiple = true;
  fileInput.style.display = 'none';

  const pickBtn = document.createElement('button');
  pickBtn.type = 'button';
  pickBtn.id = 'dp-rt-pick-btn';
  pickBtn.className = 'dp-rt-upload-btn';
  pickBtn.textContent = `+ ${c.photosChooseBtn}`;
  pickBtn.addEventListener('click', () => fileInput.click());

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
      const isAllowed = ALLOWED_PHOTO_TYPES.has(file.type) || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name || '');
      if (!isAllowed || !file.size || file.size >= MAX_PHOTO_BYTES) {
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

  submitBtn.parentNode.insertBefore(box, submitBtn);
  renderPhotoPreviews();
}

export function applyReviewTokenExtras(data, langOverride) {
  injectExtrasStyles();
  const lang = COPY[langOverride] ? langOverride : detectReviewLang();
  currentLang = lang;
  const c = COPY[lang] || COPY.lt;

  selectedFiles = [];
  revokePreviews();

  currentSocialNetwork = ['facebook', 'instagram', 'tiktok', 'other'].includes(data?.socialNetwork)
    ? data.socialNetwork
    : 'facebook';
  allowPhotosFlag = data?.allowClientPhotos !== false;

  const linkInput = document.getElementById('rev-link');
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
    const linkLabel = document.querySelector('label[for="rev-link"]');
    if (linkLabel && data?.socialNetwork) {
      linkLabel.textContent = c.socialLinkLabel(netLabel);
    }
  }

  injectLocationField(data, c);
  injectPhotoUploader(c);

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

  const banner = document.getElementById('review-token-banner');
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
  const location = (document.getElementById('rev-location')?.value || '').trim().slice(0, 150);
  const consentChecked = Boolean(document.getElementById('dp-rt-photo-consent')?.checked);
  const hasPhotos = allowPhotosFlag && selectedFiles.length > 0;

  if (hasPhotos && !consentChecked) {
    setUploadError(c.photosConsentErr);
    document.getElementById('dp-rt-photo-box')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return { ok: false, error: c.photosConsentErr, location, socialNetwork: currentSocialNetwork, photoConsent: false, photoCount: selectedFiles.length };
  }

  setUploadError('');
  return {
    ok: true,
    error: '',
    location,
    socialNetwork: currentSocialNetwork,
    photoConsent: hasPhotos ? consentChecked : false,
    photoCount: hasPhotos ? selectedFiles.length : 0
  };
}

async function compressClientPhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    const contentType = ALLOWED_PHOTO_TYPES.has(file.type) ? file.type : (ext === 'heic' ? 'image/heic' : ext === 'heif' ? 'image/heif' : 'image/jpeg');
    return { blob: file, ext, contentType };
  }
  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 1400;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
    if (blob && blob.size > 0 && blob.size < file.size) {
      return { blob, ext: 'webp', contentType: 'image/webp' };
    }
  } catch (_) {}
  const extMap = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  return { blob: file, ext: extMap[file.type] || 'jpg', contentType: file.type };
}

export async function uploadClientReviewPhotos(token, onProgress) {
  const c = COPY[currentLang] || COPY.lt;
  if (!allowPhotosFlag || selectedFiles.length === 0) return [];
  const cleanToken = String(token || '').trim();
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(cleanToken)) {
    throw new Error('Invalid review token.');
  }

  const list = selectedFiles.slice(0, MAX_CLIENT_PHOTOS);
  const urls = [];
  const uploadedRefs = [];

  try {
    for (let i = 0; i < list.length; i++) {
      if (typeof onProgress === 'function') {
        onProgress(c.photosUploading(i + 1, list.length), i + 1, list.length);
      }
      const prepared = await compressClientPhoto(list[i]);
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
    setUploadError(c.photosUploadErr);
    throw err;
  }
}

export function resetClientReviewPhotos() {
  selectedFiles = [];
  revokePreviews();
  renderPhotoPreviews();
}
