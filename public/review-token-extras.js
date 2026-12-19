const COPY = {
  lt: {
    expiredTitle: 'Nuoroda nebegalioja',
    expiredBody: 'Šios atsiliepimo nuorodos galiojimo laikas baigėsi. Jei norite palikti atsiliepimą, parašykite – atsiųsiu naują nuorodą.',
    noteLabel: 'Žinutė nuo fotografo',
    linksLabel: 'Naudingos nuorodos',
    galleryBtn: 'Peržiūrėti nuotraukų galeriją'
  },
  en: {
    expiredTitle: 'Link expired',
    expiredBody: 'This review invitation link has expired. Feel free to reach out if you would like a fresh link.',
    noteLabel: 'Note from photographer',
    linksLabel: 'Useful links',
    galleryBtn: 'Open photo gallery'
  },
  pl: {
    expiredTitle: 'Link wygasł',
    expiredBody: 'Ten link do wystawienia opinii stracił ważność. Napisz do mnie, jeśli chcesz otrzymać nowy.',
    noteLabel: 'Wiadomość od fotografa',
    linksLabel: 'Przydatne linki',
    galleryBtn: 'Zobacz galerię zdjęć'
  },
  ru: {
    expiredTitle: 'Срок действия ссылки истёк',
    expiredBody: 'Эта ссылка для отзыва больше не действительна. Напишите мне, если нужна новая ссылка.',
    noteLabel: 'Сообщение от фотографа',
    linksLabel: 'Полезные ссылки',
    galleryBtn: 'Открыть галерею фото'
  },
  kr: {
    expiredTitle: '링크가 만료되었습니다',
    expiredBody: '이 후기 초대 링크의 유효기간이 지났습니다. 새 링크가 필요하면 연락해 주세요.',
    noteLabel: '작가의 메시지',
    linksLabel: '유용한 링크',
    galleryBtn: '사진 갤러리 열기'
  }
};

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

export function applyReviewTokenExtras(data, langOverride) {
  const lang = COPY[langOverride] ? langOverride : detectReviewLang();
  const c = COPY[lang] || COPY.lt;

  const linkInput = document.getElementById('rev-link');
  const safePrefillLink = safeHttpUrl(data && data.reviewLink);
  if (linkInput && safePrefillLink && !linkInput.value.trim()) {
    linkInput.value = safePrefillLink;
  }

  const oldBox = document.getElementById('review-token-extras');
  if (oldBox) oldBox.remove();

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

  if (!noteText && !galleryUrl && extLinks.length === 0) return;

  const banner = document.getElementById('review-token-banner');
  if (!banner || !banner.parentNode) return;

  const box = document.createElement('div');
  box.id = 'review-token-extras';
  box.style.cssText = 'margin-bottom: var(--sp-4, 20px); padding: var(--sp-3, 16px); border: 1px solid var(--border, #d9e0de); border-radius: var(--radius, 2px); background: var(--bg, #ffffff);';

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
    linksLabel.style.cssText = `font-size: 0.72rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--text-muted, #5b6663); margin-top: ${noteText ? '14px' : '0'}; margin-bottom: 8px;`;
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
