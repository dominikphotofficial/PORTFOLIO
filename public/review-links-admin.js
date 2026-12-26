import { db } from '/firebase-config.js';
import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  query,
  limit,
  Timestamp,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

const SITE_ORIGIN = 'https://dominikphotofficial.lt';
const MAX_EXTERNAL_LINKS = 5;

const QUICK_LINK_PRESETS = [
  { label: 'Google atsiliepimas', placeholder: 'https://g.page/r/...' },
  { label: 'Instagram', placeholder: 'https://instagram.com/...' },
  { label: 'Facebook', placeholder: 'https://facebook.com/...' }
];

const SOCIAL_OPTIONS = [
  { value: 'facebook', label: 'Facebook', placeholder: 'https://facebook.com/...' },
  { value: 'instagram', label: 'Instagram', placeholder: 'https://instagram.com/...' },
  { value: 'tiktok', label: 'TikTok', placeholder: 'https://tiktok.com/@...' },
  { value: 'other', label: 'Kita / Nuoroda', placeholder: 'https://...' }
];

function getSocialMeta(val) {
  return SOCIAL_OPTIONS.find((o) => o.value === val) || SOCIAL_OPTIONS[0];
}

const LANG_OPTIONS = [
  { value: 'lt', label: 'Lietuvių (LT)' },
  { value: 'en', label: 'English (EN)' },
  { value: 'pl', label: 'Polski (PL)' },
  { value: 'ru', label: 'Русский (RU)' },
  { value: 'kr', label: '한국어 (KR)' }
];

let tokensCache = [];
let statusFilter = 'all';
let typeFilter = 'all';
let searchTerm = '';
let draftLinks = [];

function notify(msg, type = 'success') {
  if (typeof window.showToast === 'function') {
    window.showToast(msg, type);
  }
}

function generateToken(length = 28) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

function normalizeUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(s)) return `https://${s}`;
  return s;
}

function isValidHttpUrl(raw) {
  if (!raw) return true;
  if (raw.length > 500) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch (_) {
    return false;
  }
}

function buildReviewUrl(token, lang) {
  const prefix = ['en', 'pl', 'ru', 'kr'].includes(lang) ? `/${lang}` : '';
  return `${SITE_ORIGIN}${prefix}/review/?token=${encodeURIComponent(token)}`;
}

function cleanPhoneForWa(raw) {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('8') && digits.length === 9) return `370${digits.slice(1)}`;
  return digits;
}

function buildShareUrls(item, messageText) {
  const url = buildReviewUrl(item.token || item.id, item.language);
  const waPhone = cleanPhoneForWa(item.phone);
  const encodedMsg = encodeURIComponent(messageText);
  const encodedUrl = encodeURIComponent(url);
  const subjectMap = {
    en: 'Your feedback for DP.PORTFOLIO',
    pl: 'Twoja opinia o DP.PORTFOLIO',
    ru: 'Ваш отзыв о DP.PORTFOLIO',
    kr: 'DP.PORTFOLIO 촬영 후기 요청',
    lt: 'Atsiliepimas apie DP.PORTFOLIO fotosesiją'
  };
  const subject = subjectMap[item.language] || subjectMap.lt;
  const email = String(item.email || '').trim();

  return {
    url,
    whatsapp: waPhone ? `https://wa.me/${waPhone}?text=${encodedMsg}` : `https://wa.me/?text=${encodedMsg}`,
    telegram: `https://t.me/share/url?url=${encodedUrl}&text=${encodedMsg}`,
    sms: `${waPhone ? `sms:+${waPhone}` : 'sms:'}?body=${encodedMsg}`,
    mailto: `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodedMsg}`
  };
}

function buildShareMessage(item) {
  const url = buildReviewUrl(item.token || item.id, item.language);
  const name = item.clientName || '';
  const details = [item.sessionTag, item.location].filter(Boolean).join(', ');
  const tag = details ? ` (${details})` : '';
  const canPhotos = item.allowClientPhotos !== false;

  if (item.language === 'en') {
    return `Hi${name ? ' ' + name : ''}! Thanks for the shoot${tag}.\nIf you have a minute, I'd really appreciate a short review${canPhotos ? ' and up to 3 favourite photos' : ''} here:\n${url}`;
  }
  if (item.language === 'pl') {
    return `Cześć${name ? ' ' + name : ''}! Dzięki za sesję${tag}.\nJeśli znajdziesz chwilę, będę wdzięczny za krótką opinię${canPhotos ? ' i do 3 ulubionych zdjęć' : ''} tutaj:\n${url}`;
  }
  if (item.language === 'ru') {
    return `Привет${name ? ', ' + name : ''}! Спасибо за съёмку${tag}.\nЕсли будет минутка, буду рад короткому отзыву${canPhotos ? ' и до 3 любимых фото' : ''} по ссылке:\n${url}`;
  }
  if (item.language === 'kr') {
    return `안녕하세요${name ? ' ' + name + '님' : ''}! 촬영${tag} 함께해 주셔서 감사합니다.\n잠시 시간이 되시면 아래 링크에 짧은 후기${canPhotos ? '와 마음에 드는 사진(최대 3장)' : ''}를 남겨 주세요:\n${url}`;
  }
  return `Labas${name ? ', ' + name : ''}! Ačiū už fotosesiją${tag}.\nJei rasi minutę, labai padėtų trumpas tavo atsiliepimas${canPhotos ? ' ir iki 3 mėgstamiausių nuotraukų' : ''} čia:\n${url}`;
}

function fmtDate(val) {
  if (!val) return '—';
  const d = typeof val.toDate === 'function' ? val.toDate() : new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toISOString().slice(0, 10);
}

function isExpiredToken(item) {
  if (item.used === true) return false;
  if (!item.expiresAt || typeof item.expiresAt.toMillis !== 'function') return false;
  return Date.now() > item.expiresAt.toMillis();
}

function getTokenStatus(item) {
  if (item.used === true) return 'used';
  if (isExpiredToken(item)) return 'expired';
  return 'pending';
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'selected') node.selected = Boolean(v);
    else if (k === 'disabled') node.disabled = Boolean(v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v !== undefined && v !== null && v !== false) node.setAttribute(k, String(v));
  });
  children.forEach((child) => {
    if (child === null || child === undefined) return;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  });
  return node;
}

async function copyText(text, successMsg = 'Nuoroda nukopijuota.') {
  try {
    await navigator.clipboard.writeText(text);
    notify(successMsg, 'success');
  } catch (_) {
    const tmp = document.createElement('textarea');
    tmp.value = text;
    tmp.style.position = 'fixed';
    tmp.style.opacity = '0';
    document.body.appendChild(tmp);
    tmp.select();
    document.execCommand('copy');
    document.body.removeChild(tmp);
    notify(successMsg, 'success');
  }
}

function askConfirm(message, onConfirm) {
  const old = document.getElementById('rl-confirm-modal');
  if (old) old.remove();
  const close = () => modal.remove();
  const modal = el('div', {
    id: 'rl-confirm-modal',
    class: 'rl-modal-bg',
    onClick: (e) => { if (e.target.id === 'rl-confirm-modal') close(); }
  }, [
    el('div', { class: 'rl-modal', style: 'max-width:420px;' }, [
      el('h3', { style: 'margin:0 0 8px;font-size:1rem;color:#113939;', text: 'Patvirtinimas' }),
      el('p', { style: 'margin:0 0 18px;font-size:0.88rem;color:#3d4845;', text: message }),
      el('div', { class: 'rl-actions', style: 'justify-content:flex-end;' }, [
        el('button', { type: 'button', class: 'rl-btn rl-btn-ghost rl-btn-sm', text: 'Atšaukti', onClick: close }),
        el('button', {
          type: 'button',
          class: 'rl-btn rl-btn-danger rl-btn-sm',
          text: 'Ištrinti',
          onClick: async () => {
            close();
            await onConfirm();
          }
        })
      ])
    ])
  ]);
  document.body.appendChild(modal);
}

function injectStyles() {
  if (document.getElementById('rl-admin-styles')) return;
  const style = document.createElement('style');
  style.id = 'rl-admin-styles';
  style.textContent = `
    .rl-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(135px, 1fr)); gap: 10px; margin-bottom: 16px; }
    .rl-kpi { background: #f6f8f7; border: 1px solid #dde3e1; border-radius: 2px; padding: 12px 14px; }
    .rl-kpi-val { font-size: 1.35rem; font-weight: 600; color: #113939; line-height: 1.2; }
    .rl-kpi-lbl { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.06em; color: #5b6663; margin-top: 3px; }
    .rl-panel { background: #ffffff; border: 1px solid #d9e0de; border-radius: 2px; padding: 20px; margin-bottom: 18px; color: #141918; box-sizing: border-box; max-width: 100%; }
    .rl-panel h3 { margin: 0 0 4px; font-size: 1rem; font-weight: 600; color: #113939; letter-spacing: 0.01em; }
    .rl-sub { margin: 0 0 16px; font-size: 0.84rem; color: #5b6663; }
    .rl-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)); gap: 12px; margin-bottom: 14px; }
    .rl-grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-bottom: 14px; }
    @media (max-width: 520px) {
      .rl-panel { padding: 16px; }
      .rl-grid, .rl-grid-2 { grid-template-columns: 1fr; }
      .rl-btn { width: 100%; }
      .rl-actions .rl-btn { width: auto; flex: 1 1 auto; }
    }
    .rl-field label { display: block; font-size: 0.77rem; font-weight: 600; color: #374340; margin-bottom: 5px; }
    .rl-field input, .rl-field select, .rl-field textarea {
      width: 100%; padding: 9px 11px; border: 1px solid #cfd8d6; border-radius: 2px;
      font-size: 0.86rem; background: #fff; color: #141918; box-sizing: border-box; font-family: inherit;
    }
    .rl-field input:focus, .rl-field select:focus, .rl-field textarea:focus { outline: none; border-color: #113939; }
    .rl-check { display: flex; align-items: center; gap: 9px; font-size: 0.84rem; color: #24302d; cursor: pointer; margin: 4px 0 14px; }
    .rl-check input[type="checkbox"] { width: 16px; height: 16px; accent-color: #113939; cursor: pointer; margin: 0; }
    .rl-b-social { background: #f3f6f5; color: #113939; border-color: #c8d6d2; }
    .rl-links-box { border: 1px solid #e1e6e5; background: #f8faf9; border-radius: 2px; padding: 14px; margin-bottom: 14px; }
    .rl-links-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
    .rl-links-title { font-size: 0.78rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: #113939; }
    .rl-presets { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
    .rl-preset-btn {
      border: 1px solid #c3d1cd; background: #fff; color: #113939; border-radius: 2px;
      padding: 4px 9px; font-size: 0.72rem; font-weight: 600; cursor: pointer;
    }
    .rl-preset-btn:hover { background: #e8f0ee; border-color: #113939; }
    .rl-link-row { display: grid; grid-template-columns: minmax(140px, 1fr) minmax(200px, 2fr) auto; gap: 8px; margin-bottom: 8px; align-items: center; }
    @media (max-width: 600px) { .rl-link-row { grid-template-columns: 1fr; } }
    .rl-btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      padding: 9px 15px; border: 1px solid #113939; border-radius: 2px; font-family: inherit;
      background: #113939; color: #fff; font-size: 0.78rem; font-weight: 600;
      letter-spacing: 0.04em; text-transform: uppercase; cursor: pointer; text-decoration: none;
    }
    .rl-btn:hover:not(:disabled) { background: #0a2525; }
    .rl-btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .rl-btn-ghost { background: #fff; color: #113939; border-color: #b9c5c2; }
    .rl-btn-ghost:hover:not(:disabled) { border-color: #113939; background: #f2f6f5; }
    .rl-btn-danger { background: #fff; color: #a62b2b; border-color: #e4bebe; }
    .rl-btn-danger:hover:not(:disabled) { background: #fbf0f0; border-color: #a62b2b; }
    .rl-btn-sm { padding: 5px 10px; font-size: 0.71rem; }
    .rl-generated {
      margin-top: 14px; padding: 14px; background: #e8f0ee; border: 1px solid #b5cac4;
      border-radius: 2px;
    }
    .rl-generated-url {
      display: block; padding: 9px 11px; background: #fff; border: 1px solid #c6d6d2;
      border-radius: 2px; font-family: monospace; font-size: 0.82rem; color: #0a2525;
      word-break: break-all; margin-bottom: 10px; user-select: all;
    }
    .rl-row-url {
      display: block; margin-top: 6px; padding: 5px 7px; background: #f6f8f7;
      border: 1px solid #dce3e1; border-radius: 2px; font-family: monospace;
      font-size: 0.72rem; color: #113939; word-break: break-all; max-width: 310px; user-select: all;
    }
    .rl-row-url:hover { border-color: #113939; background: #eef4f2; }
    .rl-url-input {
      width: 100%; padding: 10px 12px; border: 1px solid #b5cac4; border-radius: 2px;
      background: #f6f8f7; color: #0a2525; font-family: monospace; font-size: 0.83rem;
      box-sizing: border-box;
    }
    .rl-share-channels { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .rl-btn-danger.admin-btn-delete { margin-left: 0; min-height: 0; padding: 5px 10px; }
    .rl-actions { display: flex; flex-wrap: wrap; gap: 7px; align-items: center; }
    .rl-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
    .rl-filters { display: flex; flex: 1 1 100%; flex-wrap: wrap; align-items: center; gap: 8px; }
    .rl-filters input[type], .rl-filters select { width: auto; flex: 1 1 150px; min-width: 0; }
    .rl-filters input[type] { flex-basis: 240px; }
    .rl-filters input, .rl-filters select {
      padding: 6px 10px; border: 1px solid #cfd8d6; border-radius: 2px; font-size: 0.82rem; background: #fff; color: #141918;
    }
    .rl-table-wrap { overflow-x: auto; border: 1px solid #e1e6e5; border-radius: 2px; }
    .rl-table { width: 100%; border-collapse: collapse; font-size: 0.84rem; min-width: 740px; }
    .rl-table th, .rl-table td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #edf0ef; vertical-align: top; }
    .rl-table th { background: #f6f8f7; font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.06em; color: #5b6663; }
    .rl-table tr:last-child td { border-bottom: 0; }
    .rl-badge {
      display: inline-block; padding: 2px 7px; border-radius: 2px; font-size: 0.7rem;
      font-weight: 600; border: 1px solid transparent; white-space: nowrap;
    }
    .rl-b-pending { background: #fdf6e9; color: #8a5b14; border-color: #e9d3a6; }
    .rl-b-used { background: #edf7f2; color: #1b6543; border-color: #b7dec9; }
    .rl-b-expired { background: #fbf0f0; color: #a62b2b; border-color: #ebc2c2; }
    .rl-b-service { background: #e8f0ee; color: #113939; border-color: #bfd2cd; }
    .rl-b-tfp { background: #eef1f7; color: #2b4475; border-color: #c9d3e6; }
    .rl-b-lang { background: #f3f5f4; color: #3d4845; border-color: #d5dcd9; }
    .rl-chip-list { display: flex; flex-wrap: wrap; gap: 5px; }
    .rl-chip {
      display: inline-block; padding: 2px 7px; font-size: 0.71rem; font-weight: 600;
      color: #113939; background: #eef4f2; border: 1px solid #c9dad5; border-radius: 2px; text-decoration: none;
    }
    .rl-chip:hover { background: #113939; color: #fff; border-color: #113939; }
    .rl-empty { padding: 24px 12px; text-align: center; color: #6c7774; font-size: 0.85rem; }
    .rl-modal-bg {
      position: fixed; inset: 0; z-index: 9999; background: rgba(15, 22, 20, 0.62);
      display: flex; align-items: center; justify-content: center; padding: 18px;
    }
    .rl-modal {
      width: 100%; max-width: 680px; max-height: 92vh; overflow-y: auto;
      background: #fff; border: 1px solid #cfd8d6; border-radius: 2px; padding: 22px; color: #141918;
    }
    .rl-modal-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; border-bottom: 1px solid #e3e8e6; padding-bottom: 12px; margin-bottom: 16px; }
    .rl-err { color: #a62b2b; font-size: 0.8rem; margin-top: 6px; }
  `;
  document.head.appendChild(style);
}

function renderLinkRows(container, list, onChange) {
  container.textContent = '';
  if (list.length === 0) {
    container.appendChild(el('div', { style: 'font-size:0.78rem;color:#6c7774;margin-bottom:6px;', text: 'Papildomų nuorodų nėra. Galite pridėti iki 5 (pvz., Google atsiliepimai, Instagram, Facebook, Filmas).' }));
    return;
  }

  list.forEach((row, idx) => {
    const labelInput = el('input', {
      type: 'text',
      maxlength: '80',
      placeholder: 'Pavadinimas (pvz., Google atsiliepimai)',
      value: row.label || '',
      onInput: (e) => { row.label = e.target.value; }
    });
    const urlInput = el('input', {
      type: 'url',
      maxlength: '500',
      placeholder: row.placeholder || 'https://...',
      value: row.url || '',
      onInput: (e) => { row.url = e.target.value; }
    });
    const removeBtn = el('button', {
      type: 'button',
      class: 'rl-btn rl-btn-danger rl-btn-sm',
      text: '×',
      title: 'Pašalinti nuorodą',
      onClick: () => {
        list.splice(idx, 1);
        onChange();
      }
    });
    container.appendChild(el('div', { class: 'rl-link-row' }, [labelInput, urlInput, removeBtn]));
  });
}

function collectCleanLinks(list) {
  const cleaned = [];
  for (const row of list) {
    const label = String(row.label || '').trim().slice(0, 80);
    const url = normalizeUrl(row.url);
    if (!label && !url) continue;
    if (!label || !url) {
      return { error: 'Kiekvienai papildomai nuorodai įveskite ir pavadinimą, ir adresą (URL).' };
    }
    if (!isValidHttpUrl(url)) {
      return { error: `Neteisinga nuoroda: ${url}. Naudokite https://...` };
    }
    cleaned.push({ label, url });
  }
  if (cleaned.length > MAX_EXTERNAL_LINKS) {
    return { error: `Galima pridėti daugiausiai ${MAX_EXTERNAL_LINKS} papildomas nuorodas.` };
  }
  return { links: cleaned };
}

function updateKpis() {
  const total = tokensCache.length;
  let pending = 0;
  let used = 0;
  let expired = 0;
  tokensCache.forEach((item) => {
    const st = getTokenStatus(item);
    if (st === 'used') used++;
    else if (st === 'expired') expired++;
    else pending++;
  });
  const set = (id, v) => {
    const node = document.getElementById(id);
    if (node) node.textContent = String(v);
  };
  set('rl-kpi-total', total);
  set('rl-kpi-pending', pending);
  set('rl-kpi-used', used);
  set('rl-kpi-expired', expired);
}

function renderTokensTable() {
  const wrap = document.getElementById('rl-tokens-table-wrap');
  if (!wrap) return;
  wrap.textContent = '';

  const q = searchTerm.trim().toLowerCase();
  const filtered = tokensCache.filter((item) => {
    const st = getTokenStatus(item);
    if (statusFilter !== 'all' && st !== statusFilter) return false;
    if (typeFilter !== 'all' && item.type !== typeFilter) return false;
    if (q) {
      const hay = [
        item.clientName,
        item.sessionTag,
        item.location,
        item.socialNetwork,
        item.token,
        item.id,
        item.galleryUrl,
        item.reviewLink,
        ...(Array.isArray(item.externalLinks) ? item.externalLinks.flatMap((l) => [l.label, l.url]) : [])
      ].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    wrap.appendChild(el('div', { class: 'rl-empty', text: 'Atsiliepimų nuorodų nerasta.' }));
    return;
  }

  const tbody = el('tbody');
  filtered.forEach((item) => {
    const st = getTokenStatus(item);
    const url = buildReviewUrl(item.token || item.id, item.language);
    const socialMeta = item.socialNetwork ? getSocialMeta(item.socialNetwork) : null;

    const chips = [];
    if (item.reviewLink && isValidHttpUrl(item.reviewLink)) {
      chips.push(el('a', { class: 'rl-chip', href: item.reviewLink, target: '_blank', rel: 'noopener noreferrer', text: socialMeta ? socialMeta.label : 'Profilis' }));
    }
    if (Array.isArray(item.externalLinks)) {
      item.externalLinks.forEach((ext) => {
        if (ext && ext.url && isValidHttpUrl(ext.url)) {
          chips.push(el('a', { class: 'rl-chip', href: ext.url, target: '_blank', rel: 'noopener noreferrer', text: ext.label || 'Nuoroda' }));
        }
      });
    }

    const metaLine = [item.sessionTag, item.location].filter(Boolean).join(' · ') || '—';

    const statusBadge = st === 'used'
      ? el('span', { class: 'rl-badge rl-b-used', text: 'Panaudota' })
      : st === 'expired'
        ? el('span', { class: 'rl-badge rl-b-expired', text: 'Pasibaigusi' })
        : el('span', { class: 'rl-badge rl-b-pending', text: 'Laukiama' });

    const tr = el('tr', {}, [
      el('td', {}, [
        el('div', { style: 'font-weight:600;', text: item.clientName || 'Klientas' }),
        el('div', { style: 'font-size:0.75rem;color:#5b6663;', text: metaLine }),
        item.personalNote
          ? el('div', { style: 'font-size:0.72rem;color:#72807c;margin-top:2px;', text: `"${item.personalNote.slice(0, 60)}${item.personalNote.length > 60 ? '…' : ''}"` })
          : null,
        el('a', {
          class: 'rl-row-url',
          href: url,
          target: '_blank',
          rel: 'noopener noreferrer',
          title: 'Atidaryti nuorodą naujame skirtuke',
          text: url
        })
      ]),
      el('td', {}, [
        el('div', { style: 'display:flex;flex-wrap:wrap;gap:4px;' }, [
          el('span', { class: `rl-badge ${item.type === 'tfp' ? 'rl-b-tfp' : 'rl-b-service'}`, text: item.type === 'tfp' ? 'TFP' : 'Paslauga' }),
          el('span', { class: 'rl-badge rl-b-lang', text: String(item.language || 'lt').toUpperCase() }),
          socialMeta && item.socialNetwork !== 'other' ? el('span', { class: 'rl-badge rl-b-social', text: socialMeta.label }) : null
        ]),
        el('div', { style: 'font-size:0.72rem;color:#6c7774;margin-top:4px;', text: item.sessionDate || fmtDate(item.createdAt) }),
        el('div', { style: 'font-size:0.7rem;color:#5b6663;margin-top:2px;', text: item.allowClientPhotos !== false ? 'Klientas gali įkelti iki 3 foto' : 'Be nuotraukų įkėlimo' })
      ]),
      el('td', {}, [
        chips.length > 0
          ? el('div', { class: 'rl-chip-list' }, chips)
          : el('span', { style: 'color:#8a9491;font-size:0.78rem;', text: '—' })
      ]),
      el('td', {}, [
        statusBadge,
        item.expiresAt
          ? el('div', { style: 'font-size:0.71rem;color:#6c7774;margin-top:3px;', text: `iki ${fmtDate(item.expiresAt)}` })
          : el('div', { style: 'font-size:0.71rem;color:#8a9491;margin-top:3px;', text: 'Neribotai' })
      ]),
      el('td', {}, [
        el('div', { class: 'rl-actions' }, [
          el('button', { type: 'button', class: 'rl-btn rl-btn-sm', text: 'Siųsti / Dalintis', onClick: () => openShareModal(item) }),
          el('button', { type: 'button', class: 'rl-btn rl-btn-ghost rl-btn-sm', text: 'Kopijuoti', onClick: () => copyText(url, 'Nuoroda nukopijuota!') }),
          el('a', { class: 'rl-btn rl-btn-ghost rl-btn-sm', href: url, target: '_blank', rel: 'noopener noreferrer', text: 'Atidaryti' }),
          el('button', { type: 'button', class: 'rl-btn rl-btn-ghost rl-btn-sm', text: 'Nuorodos', onClick: () => openEditModal(item) }),
          el('button', {
            type: 'button',
            class: 'rl-btn rl-btn-danger rl-btn-sm admin-btn-delete',
            text: 'Ištrinti',
            onClick: () => askConfirm(`Ištrinti atsiliepimo nuorodą klientui „${item.clientName}“?`, async () => {
              try {
                await deleteDoc(doc(db, 'review_tokens', item.id));
                tokensCache = tokensCache.filter((x) => x.id !== item.id);
                updateKpis();
                renderTokensTable();
                notify('Nuoroda ištrinta.', 'success');
              } catch (err) {
                console.error(err);
                notify('Nepavyko ištrinti nuorodos.', 'error');
              }
            })
          })
        ])
      ])
    ]);

    tbody.appendChild(tr);
  });

  wrap.appendChild(el('table', { class: 'rl-table' }, [
    el('thead', {}, [
      el('tr', {}, [
        el('th', { text: 'Klientas / tema' }),
        el('th', { text: 'Tipas / kalba' }),
        el('th', { text: 'Pridėtos nuorodos' }),
        el('th', { text: 'Būsena' }),
        el('th', { text: 'Veiksmai' })
      ])
    ]),
    tbody
  ]));
}

function openEditModal(item) {
  const existing = document.getElementById('rl-edit-modal');
  if (existing) existing.remove();

  const editLinks = Array.isArray(item.externalLinks)
    ? item.externalLinks.map((x) => ({ label: x.label || '', url: x.url || '' }))
    : [];

  const sessionTagEl = el('input', { type: 'text', maxlength: '150', value: item.sessionTag || '' });
  const locationEl = el('input', { type: 'text', maxlength: '150', placeholder: 'Pvz., Kaunas, Senamiestis', value: item.location || '' });
  const currentSocial = ['facebook', 'instagram', 'tiktok', 'other'].includes(item.socialNetwork) ? item.socialNetwork : 'facebook';
  const socialSel = el('select', {}, SOCIAL_OPTIONS.map((o) => el('option', { value: o.value, text: o.label, selected: o.value === currentSocial })));
  const reviewLinkEl = el('input', { type: 'url', maxlength: '500', placeholder: getSocialMeta(currentSocial).placeholder, value: item.reviewLink || '' });
  socialSel.addEventListener('change', () => { reviewLinkEl.placeholder = getSocialMeta(socialSel.value).placeholder; });

  const allowPhotosCheckbox = el('input', { type: 'checkbox' });
  allowPhotosCheckbox.checked = item.allowClientPhotos !== false;

  const noteEl = el('textarea', { rows: '3', maxlength: '600', placeholder: 'Trumpa žinutė klientui atsiliepimo puslapyje...' });
  noteEl.value = item.personalNote || '';

  const expirySel = el('select', {}, [
    el('option', { value: 'keep', text: item.expiresAt ? `Palikti esamą (${fmtDate(item.expiresAt)})` : 'Palikti neribotą', selected: true }),
    el('option', { value: 'none', text: 'Be galiojimo limito (neribotai)' }),
    el('option', { value: '7', text: 'Pratęsti: +7 d. nuo šiandien' }),
    el('option', { value: '14', text: 'Pratęsti: +14 d. nuo šiandien' }),
    el('option', { value: '30', text: 'Pratęsti: +30 d. nuo šiandien' }),
    el('option', { value: '90', text: 'Pratęsti: +90 d. nuo šiandien' })
  ]);

  const rowsWrap = el('div');
  const errEl = el('div', { class: 'rl-err' });
  const refreshRows = () => renderLinkRows(rowsWrap, editLinks, refreshRows);
  refreshRows();

  const addPresetRow = (label, placeholder = 'https://...') => {
    if (editLinks.length >= MAX_EXTERNAL_LINKS) {
      errEl.textContent = `Daugiausiai ${MAX_EXTERNAL_LINKS} papildomos nuorodos.`;
      return;
    }
    errEl.textContent = '';
    editLinks.push({ label, url: '', placeholder });
    refreshRows();
  };

  const close = () => modal.remove();

  const saveBtn = el('button', {
    type: 'button',
    class: 'rl-btn rl-btn-sm',
    text: 'Išsaugoti pakeitimus',
    onClick: async () => {
      errEl.textContent = '';
      const reviewLink = normalizeUrl(reviewLinkEl.value);
      if (!isValidHttpUrl(reviewLink)) {
        errEl.textContent = 'Neteisinga profilio / atsiliepimo nuoroda (turi prasidėti https://).';
        return;
      }
      const { links, error } = collectCleanLinks(editLinks);
      if (error) {
        errEl.textContent = error;
        return;
      }

      saveBtn.disabled = true;
      try {
        const update = {
          sessionTag: sessionTagEl.value.trim().slice(0, 150),
          location: locationEl.value.trim().slice(0, 150),
          socialNetwork: socialSel.value || 'facebook',
          reviewLink,
          allowClientPhotos: Boolean(allowPhotosCheckbox.checked),
          externalLinks: links,
          personalNote: noteEl.value.trim().slice(0, 600),
          updatedAt: serverTimestamp()
        };

        const expChoice = expirySel.value;
        if (expChoice === 'none') {
          update.expiresAt = deleteField();
        } else if (/^\d+$/.test(expChoice)) {
          update.expiresAt = Timestamp.fromDate(new Date(Date.now() + Number(expChoice) * 86400000));
        }

        await updateDoc(doc(db, 'review_tokens', item.id), update);
        await fetchTokens();
        notify('Atsiliepimo nuoroda atnaujinta.', 'success');
        close();
      } catch (err) {
        console.error(err);
        errEl.textContent = 'Nepavyko išsaugoti pakeitimų.';
      } finally {
        saveBtn.disabled = false;
      }
    }
  });

  const modal = el('div', {
    id: 'rl-edit-modal',
    class: 'rl-modal-bg',
    onClick: (e) => { if (e.target.id === 'rl-edit-modal') close(); }
  }, [
    el('div', { class: 'rl-modal' }, [
      el('div', { class: 'rl-modal-head' }, [
        el('div', {}, [
          el('h3', { style: 'margin:0;color:#113939;', text: `Redaguoti atsiliepimo nuorodą: ${item.clientName}` }),
          el('div', { style: 'font-size:0.75rem;color:#6c7774;font-family:monospace;', text: buildReviewUrl(item.token || item.id, item.language) })
        ]),
        el('button', { type: 'button', class: 'rl-btn rl-btn-ghost rl-btn-sm', text: 'Uždaryti', onClick: close })
      ]),
      el('div', { class: 'rl-grid-2' }, [
        el('div', { class: 'rl-field' }, [el('label', { text: 'Fotosesijos tema / aprašas' }), sessionTagEl]),
        el('div', { class: 'rl-field' }, [el('label', { text: 'Fotosesijos vieta' }), locationEl])
      ]),
      el('div', { class: 'rl-grid-2' }, [
        el('div', { class: 'rl-field' }, [el('label', { text: 'Socialinis tinklas' }), socialSel]),
        el('div', { class: 'rl-field' }, [el('label', { text: 'Galiojimas' }), expirySel])
      ]),
      el('div', { class: 'rl-field', style: 'margin-bottom:14px;' }, [
        el('label', { text: 'Kliento profilio nuoroda (įrašoma į formą)' }),
        reviewLinkEl
      ]),
      el('label', { class: 'rl-check' }, [
        allowPhotosCheckbox,
        el('span', { text: 'Leisti klientui prisegti iki 3 mėgstamiausių nuotraukų iš fotosesijos' })
      ]),
      el('div', { class: 'rl-field', style: 'margin-bottom:14px;' }, [
        el('label', { text: 'Asmeninė žinutė klientui' }),
        noteEl
      ]),
      el('div', { class: 'rl-links-box' }, [
        el('div', { class: 'rl-links-head' }, [
          el('span', { class: 'rl-links-title', text: 'Papildomos nuorodos (pvz., Google atsiliepimai, IG, FB)' }),
          el('button', { type: 'button', class: 'rl-btn rl-btn-ghost rl-btn-sm', text: '+ Pridėti eilutę', onClick: () => addPresetRow('') })
        ]),
        el('div', { class: 'rl-presets' }, QUICK_LINK_PRESETS.map((p) =>
          el('button', { type: 'button', class: 'rl-preset-btn', text: `+ ${p.label}`, onClick: () => addPresetRow(p.label, p.placeholder) })
        )),
        rowsWrap
      ]),
      errEl,
      el('div', { class: 'rl-actions', style: 'justify-content:flex-end;margin-top:12px;' }, [
        el('button', { type: 'button', class: 'rl-btn rl-btn-ghost rl-btn-sm', text: 'Atšaukti', onClick: close }),
        saveBtn
      ])
    ])
  ]);

  document.body.appendChild(modal);
}

function toTokenMs(val) {
  if (!val) return 0;
  if (typeof val.toMillis === 'function') return val.toMillis();
  if (typeof val.seconds === 'number') return val.seconds * 1000;
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : 0;
}

async function fetchTokens() {
  try {
    const snap = await getDocs(query(collection(db, 'review_tokens'), limit(1000)));
    tokensCache = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (toTokenMs(b.createdAt) || toTokenMs(b.updatedAt) || 0) - (toTokenMs(a.createdAt) || toTokenMs(a.updatedAt) || 0));
    updateKpis();
    renderTokensTable();
  } catch (err) {
    console.error('Review tokens load failed:', err);
    const wrap = document.getElementById('rl-tokens-table-wrap');
    if (wrap) {
      wrap.textContent = '';
      wrap.appendChild(el('div', { class: 'rl-empty', text: 'Nepavyko įkelti atsiliepimų nuorodų.' }));
    }
  }
}

function mountUI() {
  const host = document.getElementById('review-links-manager');
  if (!host || host.dataset.mounted === '1') return;
  host.dataset.mounted = '1';
  host.textContent = '';

  const nameEl = el('input', { type: 'text', maxlength: '100', placeholder: 'Pvz., Laura V. arba Mantas' });
  const typeEl = el('select', {}, [
    el('option', { value: 'service', text: 'Mokama Paslauga' }),
    el('option', { value: 'tfp', text: 'TFP Projektas' })
  ]);
  const langEl = el('select', {}, LANG_OPTIONS.map((o) => el('option', { value: o.value, text: o.label })));
  const tagEl = el('input', { type: 'text', maxlength: '150', placeholder: 'Pvz., Portretinė fotosesija / Poros sesija' });
  const locationEl = el('input', { type: 'text', maxlength: '150', placeholder: 'Pvz., Kaunas, Senamiestis / Ąžuolynas' });
  const dateEl = el('input', { type: 'date', value: new Date().toISOString().slice(0, 10) });
  const expiryEl = el('select', {}, [
    el('option', { value: 'none', text: 'Neribotai (iki panaudojimo)', selected: true }),
    el('option', { value: '7', text: '7 dienos' }),
    el('option', { value: '14', text: '14 dienų' }),
    el('option', { value: '30', text: '30 dienų' }),
    el('option', { value: '90', text: '90 dienų' })
  ]);
  const socialEl = el('select', {}, SOCIAL_OPTIONS.map((o) => el('option', { value: o.value, text: o.label })));
  const reviewLinkEl = el('input', { type: 'url', maxlength: '500', placeholder: 'https://facebook.com/... (nebūtina)' });
  socialEl.addEventListener('change', () => {
    reviewLinkEl.placeholder = `${getSocialMeta(socialEl.value).placeholder} (nebūtina)`;
  });
  const allowPhotosEl = el('input', { type: 'checkbox' });
  allowPhotosEl.checked = true;
  const noteEl = el('textarea', { rows: '2', maxlength: '600', placeholder: 'Trumpa asmeninė žinutė žmogui atsiliepimo puslapio viršuje (nebūtina)' });

  const linksRowsWrap = el('div');
  const formErr = el('div', { class: 'rl-err' });
  const generatedBox = el('div');

  const refreshDraftRows = () => renderLinkRows(linksRowsWrap, draftLinks, refreshDraftRows);
  refreshDraftRows();

  const addDraftLink = (label = '', placeholder = 'https://...') => {
    if (draftLinks.length >= MAX_EXTERNAL_LINKS) {
      formErr.textContent = `Daugiausiai galima pridėti ${MAX_EXTERNAL_LINKS} papildomas nuorodas.`;
      return;
    }
    formErr.textContent = '';
    draftLinks.push({ label, url: '', placeholder });
    refreshDraftRows();
  };

  const createBtn = el('button', {
    type: 'button',
    class: 'rl-btn',
    text: 'Sukurti atsiliepimo nuorodą',
    onClick: async () => {
      formErr.textContent = '';
      const clientName = nameEl.value.trim();
      if (!clientName) {
        formErr.textContent = 'Įveskite kliento arba modelio vardą.';
        nameEl.focus();
        return;
      }

      const reviewLink = normalizeUrl(reviewLinkEl.value);
      if (!isValidHttpUrl(reviewLink)) {
        formErr.textContent = 'Profilio nuoroda turi prasidėti https:// arba http://';
        return;
      }

      const { links, error } = collectCleanLinks(draftLinks);
      if (error) {
        formErr.textContent = error;
        return;
      }

      createBtn.disabled = true;
      createBtn.textContent = 'Kuriama…';

      try {
        const token = generateToken(28);
        const type = typeEl.value === 'tfp' ? 'tfp' : 'service';
        const language = langEl.value || 'lt';
        const sessionTag = tagEl.value.trim().slice(0, 150) || (type === 'tfp' ? 'TFP projektas' : 'Fotosesija');
        const location = locationEl.value.trim().slice(0, 150);
        const socialNetwork = socialEl.value || 'facebook';
        const sessionDate = dateEl.value || new Date().toISOString().slice(0, 10);
        const personalNote = noteEl.value.trim().slice(0, 600);
        const allowClientPhotos = Boolean(allowPhotosEl.checked);

        const payload = {
          token,
          clientName: clientName.slice(0, 100),
          type,
          sessionTag,
          location,
          socialNetwork,
          sessionDate,
          orderCollection: 'manual',
          language,
          reviewLink,
          externalLinks: links,
          personalNote,
          allowClientPhotos,
          used: false,
          reviewId: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        };

        if (/^\d+$/.test(expiryEl.value)) {
          payload.expiresAt = Timestamp.fromDate(new Date(Date.now() + Number(expiryEl.value) * 86400000));
        }

        await setDoc(doc(db, 'review_tokens', token), payload);

        const url = buildReviewUrl(token, language);
        const shareMsg = buildShareMessage(payload);
        const shareUrls = buildShareUrls(payload, shareMsg);

        generatedBox.textContent = '';
        generatedBox.appendChild(el('div', { class: 'rl-generated' }, [
          el('div', { style: 'font-size:0.74rem;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;color:#113939;margin-bottom:6px;', text: `Paruošta atsiliepimo nuoroda: ${clientName}` }),
          el('span', { class: 'rl-generated-url', text: url }),
          el('div', { class: 'rl-actions' }, [
            el('button', { type: 'button', class: 'rl-btn rl-btn-sm', text: 'Kopijuoti nuorodą', onClick: () => copyText(url, 'Nuoroda nukopijuota!') }),
            el('button', { type: 'button', class: 'rl-btn rl-btn-ghost rl-btn-sm', text: 'Kopijuoti žinutę (FB / IG / DM)', onClick: () => copyText(shareMsg, 'Paruošta žinutė nukopijuota!') }),
            el('a', { class: 'rl-btn rl-btn-ghost rl-btn-sm', href: shareUrls.whatsapp, target: '_blank', rel: 'noopener noreferrer', text: 'WhatsApp' }),
            el('a', { class: 'rl-btn rl-btn-ghost rl-btn-sm', href: shareUrls.telegram, target: '_blank', rel: 'noopener noreferrer', text: 'Telegram' }),
            el('a', { class: 'rl-btn rl-btn-ghost rl-btn-sm', href: shareUrls.sms, text: 'SMS' }),
            el('a', { class: 'rl-btn rl-btn-ghost rl-btn-sm', href: url, target: '_blank', rel: 'noopener noreferrer', text: 'Atidaryti' })
          ])
        ]));

        nameEl.value = '';
        tagEl.value = '';
        locationEl.value = '';
        reviewLinkEl.value = '';
        noteEl.value = '';
        allowPhotosEl.checked = true;
        draftLinks = [];
        refreshDraftRows();
        notify('Atsiliepimo nuoroda sukurta!', 'success');
        await fetchTokens();
      } catch (err) {
        console.error('Failed to create review link:', err);
        formErr.textContent = 'Nepavyko sukurti nuorodos. Patikrinkite ryšį ir teises.';
      } finally {
        createBtn.disabled = false;
        createBtn.textContent = 'Sukurti atsiliepimo nuorodą';
      }
    }
  });

  const kpis = el('div', { class: 'rl-kpis' }, [
    el('div', { class: 'rl-kpi' }, [el('div', { id: 'rl-kpi-total', class: 'rl-kpi-val', text: '0' }), el('div', { class: 'rl-kpi-lbl', text: 'Iš viso nuorodų' })]),
    el('div', { class: 'rl-kpi' }, [el('div', { id: 'rl-kpi-pending', class: 'rl-kpi-val', text: '0' }), el('div', { class: 'rl-kpi-lbl', text: 'Laukiama' })]),
    el('div', { class: 'rl-kpi' }, [el('div', { id: 'rl-kpi-used', class: 'rl-kpi-val', text: '0' }), el('div', { class: 'rl-kpi-lbl', text: 'Panaudotos' })]),
    el('div', { class: 'rl-kpi' }, [el('div', { id: 'rl-kpi-expired', class: 'rl-kpi-val', text: '0' }), el('div', { class: 'rl-kpi-lbl', text: 'Pasibaigusios' })])
  ]);

  const creatorCard = el('div', { class: 'rl-panel' }, [
    el('h3', { text: 'Sukurti atsiliepimo nuorodą bet kuriam žmogui' }),
    el('p', { class: 'rl-sub', text: 'Įrašyk vardą, socialinį tinklą, kas tai buvo per fotosesija ir vietą – žmogus atidaręs nuorodą matys paruoštus laukus, parašys įspūdžius ir galės pats prisegti iki 3 mėgstamiausių nuotraukų.' }),
    el('div', { class: 'rl-grid' }, [
      el('div', { class: 'rl-field' }, [el('label', { text: 'Vardas / slapyvardis *' }), nameEl]),
      el('div', { class: 'rl-field' }, [el('label', { text: 'Fotosesijos tipas' }), typeEl]),
      el('div', { class: 'rl-field' }, [el('label', { text: 'Kalba' }), langEl]),
      el('div', { class: 'rl-field' }, [el('label', { text: 'Galiojimas' }), expiryEl])
    ]),
    el('div', { class: 'rl-grid' }, [
      el('div', { class: 'rl-field' }, [el('label', { text: 'Kokia tai buvo fotosesija' }), tagEl]),
      el('div', { class: 'rl-field' }, [el('label', { text: 'Vieta (kur fotografavote)' }), locationEl]),
      el('div', { class: 'rl-field' }, [el('label', { text: 'Fotosesijos data' }), dateEl])
    ]),
    el('div', { class: 'rl-grid-2' }, [
      el('div', { class: 'rl-field' }, [el('label', { text: 'Socialinis tinklas' }), socialEl]),
      el('div', { class: 'rl-field' }, [el('label', { text: 'Nuoroda į žmogaus profilį (Facebook / IG / kita)' }), reviewLinkEl])
    ]),
    el('label', { class: 'rl-check', style: 'margin-bottom:4px;' }, [
      allowPhotosEl,
      el('span', { text: 'Leisti klientui pačiam įkelti iki 3 nuotraukų, kurios jam labiausiai patiko' })
    ]),
    el('div', { style: 'font-size:0.75rem;color:#6c7774;margin:0 0 14px 24px;line-height:1.45;', text: 'Klientai gali pasirinkti bet kokio dydžio (MB) nuotraukas – sistema automatiškai jas suspaudžia iki tikslinio MB dydžio, kurį galite keisti skiltyje „Rodymas svetainėje“.' }),
    el('div', { class: 'rl-field', style: 'margin-bottom:14px;' }, [
      el('label', { text: 'Asmeninė žinutė (rodoma atsiliepimo puslapio viršuje)' }),
      noteEl
    ]),
    el('div', { class: 'rl-links-box' }, [
      el('div', { class: 'rl-links-head' }, [
        el('span', { class: 'rl-links-title', text: 'Papildomos nuorodos (nebūtina)' }),
        el('button', { type: 'button', class: 'rl-btn rl-btn-ghost rl-btn-sm', text: '+ Pridėti nuorodą', onClick: () => addDraftLink() })
      ]),
      el('div', { class: 'rl-presets' }, QUICK_LINK_PRESETS.map((p) =>
        el('button', { type: 'button', class: 'rl-preset-btn', text: `+ ${p.label}`, onClick: () => addDraftLink(p.label, p.placeholder) })
      )),
      linksRowsWrap
    ]),
    formErr,
    el('div', { style: 'margin-top:10px;' }, [createBtn]),
    generatedBox
  ]);

  const searchInput = el('input', {
    type: 'text',
    placeholder: 'Ieškoti kliento, temos ar nuorodos...',
    onInput: (e) => {
      searchTerm = e.target.value;
      renderTokensTable();
    }
  });
  const statusSel = el('select', {
    onChange: (e) => {
      statusFilter = e.target.value;
      renderTokensTable();
    }
  }, [
    el('option', { value: 'all', text: 'Visos būsenos' }),
    el('option', { value: 'pending', text: 'Laukiama' }),
    el('option', { value: 'used', text: 'Panaudota' }),
    el('option', { value: 'expired', text: 'Pasibaigusi' })
  ]);
  const typeSel = el('select', {
    onChange: (e) => {
      typeFilter = e.target.value;
      renderTokensTable();
    }
  }, [
    el('option', { value: 'all', text: 'Visi tipai' }),
    el('option', { value: 'service', text: 'Paslauga' }),
    el('option', { value: 'tfp', text: 'TFP' })
  ]);

  const listCard = el('div', { class: 'rl-panel' }, [
    el('div', { class: 'rl-toolbar' }, [
      el('div', {}, [
        el('h3', { text: 'Sugeneruotos atsiliepimų nuorodos' }),
        el('p', { class: 'rl-sub', style: 'margin-bottom:0;', text: 'Redaguokite pridėtas nuorodas bet kada, kopijuokite paruoštą žinutę arba sekite užpildymą.' })
      ]),
      el('div', { class: 'rl-filters' }, [
        searchInput,
        statusSel,
        typeSel,
        el('button', { type: 'button', class: 'rl-btn rl-btn-ghost rl-btn-sm', text: 'Atnaujinti', onClick: fetchTokens })
      ])
    ]),
    el('div', { id: 'rl-tokens-table-wrap', class: 'rl-table-wrap' })
  ]);

  host.appendChild(kpis);
  host.appendChild(creatorCard);
  host.appendChild(listCard);
}

function openShareModal(item, options = {}) {
  injectStyles();
  const old = document.getElementById('rl-share-modal');
  if (old) old.remove();

  const url = buildReviewUrl(item.token || item.id, item.language);
  const urlInput = el('input', {
    type: 'text',
    class: 'rl-url-input',
    readonly: 'readonly',
    value: url,
    onClick: () => urlInput.select()
  });

  const msgTextarea = el('textarea', {
    rows: '5',
    style: 'width:100%;padding:10px 12px;border:1px solid #cfd8d6;border-radius:2px;font-size:0.86rem;line-height:1.5;box-sizing:border-box;font-family:inherit;'
  });
  msgTextarea.value = buildShareMessage(item);

  const waLink = el('a', { class: 'rl-btn rl-btn-ghost rl-btn-sm', target: '_blank', rel: 'noopener noreferrer', text: 'WhatsApp' });
  const tgLink = el('a', { class: 'rl-btn rl-btn-ghost rl-btn-sm', target: '_blank', rel: 'noopener noreferrer', text: 'Telegram' });
  const smsLink = el('a', { class: 'rl-btn rl-btn-ghost rl-btn-sm', text: 'SMS' });
  const mailLink = el('a', { class: 'rl-btn rl-btn-ghost rl-btn-sm', text: 'El. pašto programa' });

  const syncLinks = () => {
    const urls = buildShareUrls(item, msgTextarea.value);
    waLink.href = urls.whatsapp;
    tgLink.href = urls.telegram;
    smsLink.href = urls.sms;
    mailLink.href = urls.mailto;
  };
  syncLinks();
  msgTextarea.addEventListener('input', syncLinks);

  const close = () => modal.remove();

  const channelButtons = [
    el('button', { type: 'button', class: 'rl-btn rl-btn-sm', text: 'Kopijuoti žinutę (IG / Messenger)', onClick: () => copyText(msgTextarea.value, 'Žinutė nukopijuota!') }),
    waLink,
    tgLink,
    smsLink,
    mailLink
  ];

  if (typeof options.onOpenEmailModal === 'function') {
    channelButtons.push(
      el('button', {
        type: 'button',
        class: 'rl-btn rl-btn-ghost rl-btn-sm',
        text: 'Siųsti sistemos el. laišku',
        onClick: () => {
          close();
          options.onOpenEmailModal();
        }
      })
    );
  }

  const modal = el('div', {
    id: 'rl-share-modal',
    class: 'rl-modal-bg',
    onClick: (e) => { if (e.target.id === 'rl-share-modal') close(); }
  }, [
    el('div', { class: 'rl-modal', style: 'max-width:620px;' }, [
      el('div', { class: 'rl-modal-head' }, [
        el('div', {}, [
          el('h3', { style: 'margin:0;color:#113939;', text: `Atsiliepimo nuoroda: ${item.clientName || 'Klientas'}` }),
          el('div', { style: 'font-size:0.78rem;color:#5b6663;', text: item.sessionTag || '' })
        ]),
        el('button', { type: 'button', class: 'rl-btn rl-btn-ghost rl-btn-sm', text: 'Uždaryti', onClick: close })
      ]),
      el('div', { class: 'rl-field', style: 'margin-bottom:14px;' }, [
        el('label', { text: 'Tiesioginė nuoroda klientui' }),
        urlInput,
        el('div', { class: 'rl-actions', style: 'margin-top:8px;' }, [
          el('button', { type: 'button', class: 'rl-btn rl-btn-sm', text: 'Kopijuoti nuorodą', onClick: () => copyText(url, 'Nuoroda nukopijuota!') }),
          el('a', { class: 'rl-btn rl-btn-ghost rl-btn-sm', href: url, target: '_blank', rel: 'noopener noreferrer', text: 'Atidaryti puslapį' })
        ])
      ]),
      el('div', { class: 'rl-field' }, [
        el('label', { text: 'Paruošta žinutė (galite pakoreguoti prieš siunčiant)' }),
        msgTextarea,
        el('div', { class: 'rl-share-channels' }, channelButtons)
      ])
    ])
  ]);

  document.body.appendChild(modal);
}

window.showReviewShareModal = openShareModal;
window.refreshReviewLinksAdmin = () => fetchTokens();

window.initReviewLinksAdmin = async () => {
  injectStyles();
  mountUI();
  await fetchTokens();
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    injectStyles();
    mountUI();
  });
} else {
  injectStyles();
  mountUI();
}
