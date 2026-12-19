import { db } from '/firebase-config.js';
import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  limit,
  Timestamp,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

const BASE_FORM_ORIGIN = 'https://dominikphotofficial.lt';
const STATUS_LABELS = {
  pending: 'Laukiama',
  completed: 'Užpildyta',
  archived: 'Archyvuota'
};
const FORMAT_LABELS = {
  choice: 'Klientas pasirenka',
  service: 'Paslauga',
  tfp: 'TFP'
};
const LANG_LABELS = {
  lt: 'LT',
  en: 'EN',
  pl: 'PL',
  ru: 'RU',
  kr: 'KR'
};

let linksCache = [];
let submissionsCache = [];
let linkFilter = 'all';
let subStatusFilter = 'all';
let subFormatFilter = 'all';

function notify(msg, type = 'success') {
  if (typeof window.showToast === 'function') {
    window.showToast(msg, type);
  }
}

function generateToken(length = 32) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function buildFormUrl(token, asAdmin = false) {
  const url = `${BASE_FORM_ORIGIN}/form/${token}`;
  return asAdmin ? `${url}?mode=admin` : url;
}

function fmtDate(val) {
  if (!val) return '—';
  const d = typeof val.toDate === 'function' ? val.toDate() : new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toISOString().slice(0, 10)} ${d.toTimeString().slice(0, 5)}`;
}

function fmtSize(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'selected') node.selected = Boolean(v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v !== undefined && v !== null && v !== false) node.setAttribute(k, String(v));
  });
  children.forEach((child) => {
    if (child === null || child === undefined) return;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  });
  return node;
}

function askConfirm(message, onConfirm) {
  const existing = document.getElementById('cf-confirm-modal');
  if (existing) existing.remove();
  const close = () => modal.remove();
  const modal = el('div', {
    id: 'cf-confirm-modal',
    class: 'cf-modal-bg',
    onClick: (e) => { if (e.target.id === 'cf-confirm-modal') close(); }
  }, [
    el('div', { class: 'cf-modal', style: 'max-width:420px;' }, [
      el('h3', { style: 'margin:0 0 8px;font-size:1rem;color:#113939;', text: 'Patvirtinimas' }),
      el('p', { style: 'margin:0 0 18px;font-size:0.88rem;color:#3d4845;', text: message }),
      el('div', { class: 'cf-actions', style: 'justify-content:flex-end;' }, [
        el('button', { type: 'button', class: 'cf-btn cf-btn-ghost cf-btn-sm', text: 'Atšaukti', onClick: close }),
        el('button', {
          type: 'button',
          class: 'cf-btn cf-btn-danger cf-btn-sm',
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
  if (document.getElementById('cf-admin-styles')) return;
  const style = document.createElement('style');
  style.id = 'cf-admin-styles';
  style.textContent = `
    .cf-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }
    .cf-panel { background: #ffffff; border: 1px solid #d9e0de; border-radius: 2px; padding: 20px; margin-bottom: 18px; color: #141918; }
    .cf-panel h3 { margin: 0 0 6px; font-size: 1rem; font-weight: 600; color: #113939; letter-spacing: 0.02em; }
    .cf-panel-sub { margin: 0 0 16px; font-size: 0.84rem; color: #5b6663; }
    .cf-field label { display: block; font-size: 0.78rem; font-weight: 600; color: #374340; margin-bottom: 5px; }
    .cf-field input, .cf-field select, .cf-field textarea {
      width: 100%; padding: 9px 11px; border: 1px solid #cfd8d6; border-radius: 2px;
      font-size: 0.88rem; background: #fff; color: #141918; box-sizing: border-box;
    }
    .cf-field input:focus, .cf-field select:focus, .cf-field textarea:focus { outline: none; border-color: #113939; }
    .cf-btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      padding: 8px 14px; border: 1px solid #113939; border-radius: 2px;
      background: #113939; color: #fff; font-size: 0.8rem; font-weight: 600;
      letter-spacing: 0.04em; text-transform: uppercase; cursor: pointer; text-decoration: none;
    }
    .cf-btn:hover { background: #0a2525; }
    .cf-btn-ghost { background: #fff; color: #113939; border-color: #b9c5c2; }
    .cf-btn-ghost:hover { border-color: #113939; background: #f2f6f5; }
    .cf-btn-danger { background: #fff; color: #a62b2b; border-color: #e4bebe; }
    .cf-btn-danger:hover { background: #fbf0f0; border-color: #a62b2b; }
    .cf-btn-sm { padding: 5px 10px; font-size: 0.72rem; }
    .cf-generated {
      margin-top: 14px; padding: 12px 14px; background: #e8f0ee; border: 1px solid #bfd2cd;
      border-radius: 2px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
    }
    .cf-generated code { font-size: 0.83rem; word-break: break-all; color: #0a2525; font-weight: 600; }
    .cf-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
    .cf-filters { display: flex; flex-wrap: wrap; gap: 8px; }
    .cf-filters select { padding: 6px 10px; border: 1px solid #cfd8d6; border-radius: 2px; font-size: 0.82rem; background: #fff; }
    .cf-table-wrap { overflow-x: auto; border: 1px solid #e1e6e5; border-radius: 2px; }
    .cf-table { width: 100%; border-collapse: collapse; font-size: 0.84rem; min-width: 720px; }
    .cf-table th, .cf-table td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #edf0ef; vertical-align: middle; }
    .cf-table th { background: #f6f8f7; font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.06em; color: #5b6663; }
    .cf-table tr:last-child td { border-bottom: 0; }
    .cf-badge {
      display: inline-block; padding: 3px 8px; border-radius: 2px; font-size: 0.72rem;
      font-weight: 600; letter-spacing: 0.03em; border: 1px solid transparent; white-space: nowrap;
    }
    .cf-badge-pending { background: #fdf6e9; color: #8a5b14; border-color: #e9d3a6; }
    .cf-badge-completed { background: #edf7f2; color: #1b6543; border-color: #b7dec9; }
    .cf-badge-archived { background: #f1f3f2; color: #55605d; border-color: #d3dad8; }
    .cf-badge-expired { background: #fbf0f0; color: #a62b2b; border-color: #ebc2c2; }
    .cf-badge-service { background: #e8f0ee; color: #113939; border-color: #bfd2cd; }
    .cf-badge-tfp { background: #eef1f7; color: #2b4475; border-color: #c9d3e6; }
    .cf-badge-admin { background: #f7eef5; color: #7a2d67; border-color: #dfc2d9; }
    .cf-badge-client { background: #f3f5f4; color: #3d4845; border-color: #d5dcd9; }
    .cf-actions { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .cf-empty { padding: 26px 14px; text-align: center; color: #6c7774; font-size: 0.86rem; }
    .cf-modal-bg {
      position: fixed; inset: 0; z-index: 9999; background: rgba(15, 22, 20, 0.62);
      display: flex; align-items: center; justify-content: center; padding: 18px;
    }
    .cf-modal {
      width: 100%; max-width: 820px; max-height: 92vh; overflow-y: auto;
      background: #fff; border: 1px solid #cfd8d6; border-radius: 2px; padding: 24px; color: #141918;
    }
    .cf-modal-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding-bottom: 14px; border-bottom: 1px solid #e3e8e6; margin-bottom: 16px; }
    .cf-detail-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px 18px; margin-bottom: 18px; }
    .cf-detail-item strong { display: block; font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.06em; color: #5b6663; margin-bottom: 2px; }
    .cf-detail-item span { font-size: 0.88rem; color: #141918; white-space: pre-wrap; word-break: break-word; }
    .cf-gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 12px; margin-top: 10px; }
    .cf-photo-card { border: 1px solid #dce2e0; border-radius: 2px; overflow: hidden; background: #f8faf9; }
    .cf-photo-card img { display: block; width: 100%; aspect-ratio: 1 / 1; object-fit: cover; }
    .cf-photo-foot { padding: 7px 8px; display: flex; flex-direction: column; gap: 4px; font-size: 0.72rem; color: #5b6663; }
    .cf-photo-foot a { color: #113939; font-weight: 600; text-decoration: none; }
    .cf-photo-foot a:hover { text-decoration: underline; }
    @media print {
      body * { visibility: hidden; }
      .cf-modal-bg, .cf-modal-bg * { visibility: visible; }
      .cf-modal-bg { position: static; background: #fff; padding: 0; }
      .cf-modal { max-height: none; border: 0; overflow: visible; padding: 0; }
      .cf-no-print { display: none !important; }
    }
  `;
  document.head.appendChild(style);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    notify('Nuoroda nukopijuota.', 'success');
  } catch (_) {
    const input = document.createElement('input');
    input.value = text;
    document.body.appendChild(input);
    input.select();
    document.execCommand('copy');
    document.body.removeChild(input);
    notify('Nuoroda nukopijuota.', 'success');
  }
}

function downloadBlob(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function formatSubmissionTxt(sub) {
  const lines = [
    'DP.PORTFOLIO – Kliento / modelio anketa',
    `ID: ${sub.id}`,
    `Tokenas: ${sub.token}`,
    `Formatas: ${FORMAT_LABELS[sub.format] || sub.format}`,
    `Pateikė: ${sub.submittedByRole === 'admin' ? 'Administratorius' : 'Klientas / modelis'}${sub.submittedByEmail ? ` (${sub.submittedByEmail})` : ''}`,
    `Būsena: ${STATUS_LABELS[sub.status] || sub.status}`,
    `Kalba: ${(sub.language || 'lt').toUpperCase()}`,
    `Data: ${fmtDate(sub.createdAt)}`,
    '---',
    `Vardas, pavardė: ${sub.fullName || '—'}`,
    `El. paštas: ${sub.email || '—'}`,
    `Telefonas: ${sub.phone || '—'}`,
    `Socialinis profilis: ${sub.socialProfile || '—'}`,
    `Pageidaujama data: ${sub.preferredDate || '—'} ${sub.preferredTime || ''}`.trim(),
    `Vieta: ${sub.location || '—'}`,
    `Idėja: ${sub.projectIdea || '—'}`
  ];

  if (sub.format === 'service') {
    lines.push(
      '--- Komercinės sąlygos ---',
      `Paketas: ${sub.packageName || '—'}`,
      `Kaina / biudžetas: ${sub.budgetOrPrice || '—'}`,
      `Avansas: ${sub.depositTerms || '—'}`,
      `Mokėjimo būdas: ${sub.paymentMethod || '—'}`,
      `Rekvizitai / adresas: ${sub.clientAddress || '—'}`,
      `Reikalingas kvitas: ${sub.receiptNeeded ? 'Taip' : 'Ne'}`
    );
  } else {
    lines.push(
      '--- TFP sąlygos ---',
      `Kadrų skaičius: ${sub.frameCount || '—'}`,
      `Lūkesčiai: ${sub.tfpExpectations || '—'}`,
      `Viešinimo sutikimas: ${sub.publicationConsent ? 'Taip' : 'Ne'}`,
      `TFP modelio sutikimas: ${sub.modelReleaseAgreed ? 'Taip' : 'Ne'}`
    );
  }

  lines.push(
    '---',
    `Papildomos pastabos: ${sub.extraNotes || '—'}`,
    `Admin pastabos: ${sub.adminNotes || '—'}`,
    `Nuotraukos (${(sub.attachments || []).length}):`
  );

  (sub.attachments || []).forEach((att, idx) => {
    lines.push(`  ${idx + 1}. ${att.name} (${fmtSize(att.size)}) — ${att.url}`);
  });

  return lines.join('\n');
}

async function fetchData() {
  try {
    const [linksSnap, subsSnap] = await Promise.all([
      getDocs(query(collection(db, 'client_form_links'), orderBy('createdAt', 'desc'), limit(100))),
      getDocs(query(collection(db, 'client_form_submissions'), orderBy('createdAt', 'desc'), limit(100)))
    ]);
    linksCache = linksSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    submissionsCache = subsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    updateTabBadge();
    renderLinksTable();
    renderSubmissionsTable();
  } catch (err) {
    console.error('Failed to load client forms data:', err);
    notify('Nepavyko įkelti klientų anketų duomenų.', 'error');
  }
}

function updateTabBadge() {
  const badge = document.getElementById('badge-client-links');
  if (!badge) return;
  const count = submissionsCache.filter((s) => s.status !== 'archived').length;
  badge.textContent = String(count);
}

function renderLinksTable() {
  const wrap = document.getElementById('cf-links-table-wrap');
  if (!wrap) return;
  wrap.textContent = '';

  const filtered = linksCache.filter((item) => linkFilter === 'all' || item.status === linkFilter);
  if (filtered.length === 0) {
    wrap.appendChild(el('div', { class: 'cf-empty', text: 'Sugeneruotų nuorodų nerasta.' }));
    return;
  }

  const tbody = el('tbody');
  const now = Date.now();

  filtered.forEach((item) => {
    const expMs = item.expiresAt && typeof item.expiresAt.toMillis === 'function' ? item.expiresAt.toMillis() : 0;
    const isExpired = expMs > 0 && now > expMs && item.status === 'pending';

    const statusSel = el('select', {
      class: 'cf-btn-sm',
      style: 'padding:5px 8px;border:1px solid #cfd8d6;border-radius:2px;font-size:0.78rem;',
      onChange: async (e) => {
        const nextStatus = e.target.value;
        try {
          await updateDoc(doc(db, 'client_form_links', item.id), {
            status: nextStatus,
            updatedAt: serverTimestamp()
          });
          item.status = nextStatus;
          notify('Nuorodos būsena atnaujinta.', 'success');
          renderLinksTable();
        } catch (err) {
          console.error(err);
          notify('Nepavyko atnaujinti būsenos.', 'error');
          e.target.value = item.status;
        }
      }
    }, [
      el('option', { value: 'pending', text: 'Laukiama', selected: item.status === 'pending' }),
      el('option', { value: 'completed', text: 'Užpildyta', selected: item.status === 'completed' }),
      el('option', { value: 'archived', text: 'Archyvuota', selected: item.status === 'archived' })
    ]);

    const roleTag = item.submittedByRole
      ? el('span', {
          class: `cf-badge ${item.submittedByRole === 'admin' ? 'cf-badge-admin' : 'cf-badge-client'}`,
          text: item.submittedByRole === 'admin' ? 'Admin' : 'Klientas'
        })
      : el('span', { text: '—', style: 'color:#8a9491;' });

    const tr = el('tr', {}, [
      el('td', {}, [
        el('div', { style: 'font-weight:600;', text: item.label || 'Be pavadinimo' }),
        el('div', { style: 'font-size:0.74rem;color:#6c7774;font-family:monospace;', text: `${item.id.slice(0, 12)}…` })
      ]),
      el('td', { text: `${LANG_LABELS[item.language] || item.language} · ${FORMAT_LABELS[item.defaultFormat] || item.defaultFormat}` }),
      el('td', {}, [
        el('div', { text: fmtDate(item.expiresAt).slice(0, 10) }),
        isExpired ? el('span', { class: 'cf-badge cf-badge-expired', text: 'Pasibaigęs' }) : null
      ]),
      el('td', {}, [statusSel]),
      el('td', {}, [roleTag]),
      el('td', {}, [
        el('div', { class: 'cf-actions' }, [
          el('button', { type: 'button', class: 'cf-btn cf-btn-ghost cf-btn-sm', text: 'Kopijuoti', onClick: () => copyText(buildFormUrl(item.id)) }),
          el('a', { class: 'cf-btn cf-btn-ghost cf-btn-sm', href: buildFormUrl(item.id), target: '_blank', rel: 'noopener', text: 'Atidaryti' }),
          el('a', { class: 'cf-btn cf-btn-sm', href: buildFormUrl(item.id, true), target: '_blank', rel: 'noopener', text: 'Pildyti (Admin)' }),
          el('button', {
            type: 'button',
            class: 'cf-btn cf-btn-danger cf-btn-sm admin-btn-delete',
            text: 'Ištrinti',
            onClick: () => askConfirm('Ar tikrai ištrinti šią anketos nuorodą?', async () => {
              try {
                await deleteDoc(doc(db, 'client_form_links', item.id));
                linksCache = linksCache.filter((x) => x.id !== item.id);
                renderLinksTable();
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

  const table = el('table', { class: 'cf-table' }, [
    el('thead', {}, [
      el('tr', {}, [
        el('th', { text: 'Pavadinimas / tokenas' }),
        el('th', { text: 'Kalba / formatas' }),
        el('th', { text: 'Galioja iki' }),
        el('th', { text: 'Būsena' }),
        el('th', { text: 'Pateikė' }),
        el('th', { text: 'Veiksmai' })
      ])
    ]),
    tbody
  ]);

  wrap.appendChild(table);
}

function renderSubmissionsTable() {
  const wrap = document.getElementById('cf-submissions-table-wrap');
  if (!wrap) return;
  wrap.textContent = '';

  const filtered = submissionsCache.filter((s) => {
    const okStatus = subStatusFilter === 'all' || s.status === subStatusFilter;
    const okFormat = subFormatFilter === 'all' || s.format === subFormatFilter;
    return okStatus && okFormat;
  });

  if (filtered.length === 0) {
    wrap.appendChild(el('div', { class: 'cf-empty', text: 'Pateiktų anketų nerasta.' }));
    return;
  }

  const tbody = el('tbody');
  filtered.forEach((sub) => {
    const photoCount = Array.isArray(sub.attachments) ? sub.attachments.length : 0;
    const statusSel = el('select', {
      style: 'padding:5px 8px;border:1px solid #cfd8d6;border-radius:2px;font-size:0.78rem;',
      onChange: async (e) => {
        const nextStatus = e.target.value;
        try {
          await updateDoc(doc(db, 'client_form_submissions', sub.id), {
            status: nextStatus,
            updatedAt: serverTimestamp()
          });
          sub.status = nextStatus;
          updateTabBadge();
          notify('Anketos būsena atnaujinta.', 'success');
        } catch (err) {
          console.error(err);
          notify('Nepavyko atnaujinti būsenos.', 'error');
          e.target.value = sub.status;
        }
      }
    }, [
      el('option', { value: 'pending', text: 'Laukiama', selected: sub.status === 'pending' }),
      el('option', { value: 'completed', text: 'Užpildyta', selected: sub.status === 'completed' }),
      el('option', { value: 'archived', text: 'Archyvuota', selected: sub.status === 'archived' })
    ]);

    const tr = el('tr', {}, [
      el('td', {}, [
        el('div', { style: 'font-weight:600;', text: sub.fullName || '—' }),
        el('div', { style: 'font-size:0.78rem;color:#5b6663;', text: sub.email || '—' })
      ]),
      el('td', {}, [
        el('span', {
          class: `cf-badge ${sub.format === 'tfp' ? 'cf-badge-tfp' : 'cf-badge-service'}`,
          text: FORMAT_LABELS[sub.format] || sub.format
        })
      ]),
      el('td', {}, [
        el('span', {
          class: `cf-badge ${sub.submittedByRole === 'admin' ? 'cf-badge-admin' : 'cf-badge-client'}`,
          text: sub.submittedByRole === 'admin' ? 'Administratorius' : 'Klientas / modelis'
        })
      ]),
      el('td', { text: `${photoCount} foto` }),
      el('td', { text: fmtDate(sub.createdAt) }),
      el('td', {}, [statusSel]),
      el('td', {}, [
        el('div', { class: 'cf-actions' }, [
          el('button', { type: 'button', class: 'cf-btn cf-btn-sm', text: 'Peržiūrėti', onClick: () => openSubmissionModal(sub) }),
          el('button', {
            type: 'button',
            class: 'cf-btn cf-btn-ghost cf-btn-sm',
            text: '.TXT',
            onClick: () => downloadBlob(formatSubmissionTxt(sub), `anketa_${sub.id.slice(0, 8)}.txt`, 'text/plain;charset=utf-8')
          }),
          el('button', {
            type: 'button',
            class: 'cf-btn cf-btn-danger cf-btn-sm admin-btn-delete',
            text: 'Ištrinti',
            onClick: () => askConfirm('Ar tikrai ištrinti šią pateiktą anketą?', async () => {
              try {
                await deleteDoc(doc(db, 'client_form_submissions', sub.id));
                submissionsCache = submissionsCache.filter((x) => x.id !== sub.id);
                updateTabBadge();
                renderSubmissionsTable();
                notify('Anketa ištrinta.', 'success');
              } catch (err) {
                console.error(err);
                notify('Nepavyko ištrinti anketos.', 'error');
              }
            })
          })
        ])
      ])
    ]);
    tbody.appendChild(tr);
  });

  const table = el('table', { class: 'cf-table' }, [
    el('thead', {}, [
      el('tr', {}, [
        el('th', { text: 'Klientas / modelis' }),
        el('th', { text: 'Formatas' }),
        el('th', { text: 'Kas pateikė' }),
        el('th', { text: 'Nuotraukos' }),
        el('th', { text: 'Pateikimo data' }),
        el('th', { text: 'Būsena' }),
        el('th', { text: 'Veiksmai' })
      ])
    ]),
    tbody
  ]);

  wrap.appendChild(table);
}

function closeSubmissionModal() {
  const existing = document.getElementById('cf-detail-modal');
  if (existing) existing.remove();
}

function openSubmissionModal(sub) {
  closeSubmissionModal();

  const detailItem = (label, value) => el('div', { class: 'cf-detail-item' }, [
    el('strong', { text: label }),
    el('span', { text: value || '—' })
  ]);

  const commonDetails = [
    detailItem('Vardas, pavardė', sub.fullName),
    detailItem('El. paštas', sub.email),
    detailItem('Telefonas', sub.phone),
    detailItem('Socialinis profilis', sub.socialProfile),
    detailItem('Formatas', FORMAT_LABELS[sub.format] || sub.format),
    detailItem('Kalba', LANG_LABELS[sub.language] || sub.language),
    detailItem('Kas pateikė', sub.submittedByRole === 'admin' ? `Administratorius${sub.submittedByEmail ? ` (${sub.submittedByEmail})` : ''}` : 'Klientas / modelis'),
    detailItem('Pageidaujama data', `${sub.preferredDate || '—'} ${sub.preferredTime || ''}`.trim()),
    detailItem('Vieta', sub.location),
    detailItem('Sutikimas su sąlygomis', sub.termsAgreed ? 'Taip' : 'Ne')
  ];

  if (sub.format === 'service') {
    commonDetails.push(
      detailItem('Paketas', sub.packageName),
      detailItem('Kaina / biudžetas', sub.budgetOrPrice),
      detailItem('Avanso sąlygos', sub.depositTerms),
      detailItem('Mokėjimo būdas', sub.paymentMethod),
      detailItem('Adresas / rekvizitai', sub.clientAddress),
      detailItem('Reikalingas kvitas', sub.receiptNeeded ? 'Taip' : 'Ne')
    );
  } else {
    commonDetails.push(
      detailItem('Kadrų skaičius', sub.frameCount),
      detailItem('TFP lūkesčiai', sub.tfpExpectations),
      detailItem('Viešinimo sutikimas', sub.publicationConsent ? 'Taip' : 'Ne'),
      detailItem('TFP modelio sutikimas', sub.modelReleaseAgreed ? 'Taip' : 'Ne')
    );
  }

  const notesInput = el('textarea', {
    rows: '3',
    placeholder: 'Vidinės administratoriaus pastabos…'
  });
  notesInput.value = sub.adminNotes || '';

  const photos = Array.isArray(sub.attachments) ? sub.attachments : [];
  const gallery = photos.length === 0
    ? el('p', { style: 'color:#6c7774;font-size:0.84rem;margin:6px 0 0;', text: 'Nuotraukų neprisegta.' })
    : el('div', { class: 'cf-gallery' }, photos.map((att) =>
        el('div', { class: 'cf-photo-card' }, [
          el('a', { href: att.url, target: '_blank', rel: 'noopener' }, [
            el('img', { src: att.url, alt: att.name || 'Nuotrauka' })
          ]),
          el('div', { class: 'cf-photo-foot' }, [
            el('div', { style: 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;', text: att.name || 'photo' }),
            el('div', { style: 'display:flex;justify-content:space-between;gap:6px;' }, [
              el('span', { text: fmtSize(att.size) }),
              el('a', { href: att.url, target: '_blank', rel: 'noopener', download: att.name || 'photo', text: 'Atsisiųsti' })
            ])
          ])
        ])
      ));

  const modal = el('div', { id: 'cf-detail-modal', class: 'cf-modal-bg', onClick: (e) => { if (e.target.id === 'cf-detail-modal') closeSubmissionModal(); } }, [
    el('div', { class: 'cf-modal' }, [
      el('div', { class: 'cf-modal-head' }, [
        el('div', {}, [
          el('h3', { style: 'margin:0 0 4px;font-size:1.15rem;color:#113939;', text: sub.fullName || 'Anketos peržiūra' }),
          el('div', { style: 'font-size:0.8rem;color:#5b6663;', text: `Pateikta ${fmtDate(sub.createdAt)} · Tokenas: ${sub.token}` })
        ]),
        el('button', { type: 'button', class: 'cf-btn cf-btn-ghost cf-btn-sm cf-no-print', text: 'Uždaryti', onClick: closeSubmissionModal })
      ]),
      el('div', { class: 'cf-detail-grid' }, commonDetails),
      el('div', { style: 'margin-bottom:16px;' }, [
        detailItem('Projekto idėja', sub.projectIdea),
        el('div', { style: 'height:10px;' }),
        detailItem('Kliento pastabos', sub.extraNotes)
      ]),
      el('div', { style: 'border-top:1px solid #e3e8e6;padding-top:14px;margin-bottom:16px;' }, [
        el('strong', { style: 'font-size:0.76rem;text-transform:uppercase;letter-spacing:0.06em;color:#113939;', text: `Prisegtos nuotraukos (${photos.length})` }),
        gallery
      ]),
      el('div', { class: 'cf-field cf-no-print', style: 'border-top:1px solid #e3e8e6;padding-top:14px;margin-bottom:14px;' }, [
        el('label', { text: 'Administratoriaus pastabos' }),
        notesInput
      ]),
      el('div', { class: 'cf-actions cf-no-print', style: 'justify-content:space-between;' }, [
        el('div', { class: 'cf-actions' }, [
          el('button', {
            type: 'button',
            class: 'cf-btn cf-btn-ghost cf-btn-sm',
            text: 'Atsisiųsti .TXT',
            onClick: () => downloadBlob(formatSubmissionTxt(sub), `anketa_${sub.id.slice(0, 8)}.txt`, 'text/plain;charset=utf-8')
          }),
          el('button', {
            type: 'button',
            class: 'cf-btn cf-btn-ghost cf-btn-sm',
            text: 'Atsisiųsti .JSON',
            onClick: () => downloadBlob(JSON.stringify(sub, null, 2), `anketa_${sub.id.slice(0, 8)}.json`, 'application/json')
          }),
          el('button', {
            type: 'button',
            class: 'cf-btn cf-btn-ghost cf-btn-sm',
            text: 'Spausdinti',
            onClick: () => window.print()
          })
        ]),
        el('button', {
          type: 'button',
          class: 'cf-btn cf-btn-sm',
          text: 'Išsaugoti pastabas',
          onClick: async () => {
            try {
              const val = notesInput.value.trim();
              await updateDoc(doc(db, 'client_form_submissions', sub.id), {
                adminNotes: val,
                updatedAt: serverTimestamp()
              });
              sub.adminNotes = val;
              notify('Pastabos išsaugotos.', 'success');
            } catch (err) {
              console.error(err);
              notify('Nepavyko išsaugoti pastabų.', 'error');
            }
          }
        })
      ])
    ])
  ]);

  document.body.appendChild(modal);
}

function buildTabUI() {
  const root = document.getElementById('client-links-tab');
  if (!root || root.dataset.built === '1') return;
  root.dataset.built = '1';
  root.textContent = '';

  const labelInput = el('input', { type: 'text', maxlength: '120', placeholder: 'Pvz., Agnė – portretas Kaune' });
  const langSelect = el('select', {}, [
    el('option', { value: 'lt', text: 'Lietuvių (LT)' }),
    el('option', { value: 'en', text: 'English (EN)' }),
    el('option', { value: 'pl', text: 'Polski (PL)' }),
    el('option', { value: 'ru', text: 'Русский (RU)' }),
    el('option', { value: 'kr', text: '한국어 (KR)' })
  ]);
  const formatSelect = el('select', {}, [
    el('option', { value: 'choice', text: 'Klientas pasirenka (Paslauga / TFP)' }),
    el('option', { value: 'service', text: 'Paslauga' }),
    el('option', { value: 'tfp', text: 'TFP' })
  ]);
  const expirySelect = el('select', {}, [
    el('option', { value: '7', text: '7 dienos' }),
    el('option', { value: '14', text: '14 dienų', selected: true }),
    el('option', { value: '30', text: '30 dienų' }),
    el('option', { value: '90', text: '90 dienų' })
  ]);

  const generatedWrap = el('div');

  const createBtn = el('button', {
    type: 'button',
    class: 'cf-btn',
    text: 'Sukurti nuorodą klientui / modeliui',
    onClick: async () => {
      createBtn.disabled = true;
      try {
        const token = generateToken(32);
        const days = Number(expirySelect.value) || 14;
        const expiresAt = Timestamp.fromDate(new Date(Date.now() + days * 24 * 60 * 60 * 1000));
        const label = labelInput.value.trim();
        const language = langSelect.value;
        const defaultFormat = formatSelect.value;

        await setDoc(doc(db, 'client_form_links', token), {
          token,
          label,
          language,
          defaultFormat,
          status: 'pending',
          expiresAt,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });

        const url = buildFormUrl(token);
        const adminUrl = buildFormUrl(token, true);
        generatedWrap.textContent = '';
        generatedWrap.appendChild(el('div', { class: 'cf-generated' }, [
          el('code', { text: url }),
          el('div', { class: 'cf-actions' }, [
            el('button', { type: 'button', class: 'cf-btn cf-btn-ghost cf-btn-sm', text: 'Kopijuoti', onClick: () => copyText(url) }),
            el('a', { class: 'cf-btn cf-btn-ghost cf-btn-sm', href: url, target: '_blank', rel: 'noopener', text: 'Atidaryti' }),
            el('a', { class: 'cf-btn cf-btn-sm', href: adminUrl, target: '_blank', rel: 'noopener', text: 'Pildyti kaip Admin' })
          ])
        ]));

        labelInput.value = '';
        notify('Unikali anketos nuoroda sukurta.', 'success');
        await fetchData();
      } catch (err) {
        console.error('Failed to create form link:', err);
        notify('Nepavyko sukurti nuorodos.', 'error');
      } finally {
        createBtn.disabled = false;
      }
    }
  });

  const generatorPanel = el('div', { class: 'cf-panel' }, [
    el('h3', { text: 'Sukurti nuorodą klientui / modeliui' }),
    el('p', { class: 'cf-panel-sub', text: 'Sugeneruojama unikali, laiku ribota nuoroda be indexavimo (noindex). Klientas arba modelis gali pasirinkti Paslaugą arba TFP ir prisegti nuotraukas.' }),
    el('div', { class: 'cf-grid' }, [
      el('div', { class: 'cf-field' }, [el('label', { text: 'Pavadinimas / pastaba' }), labelInput]),
      el('div', { class: 'cf-field' }, [el('label', { text: 'Kalba' }), langSelect]),
      el('div', { class: 'cf-field' }, [el('label', { text: 'Numatytas formatas' }), formatSelect]),
      el('div', { class: 'cf-field' }, [el('label', { text: 'Galiojimas' }), expirySelect])
    ]),
    el('div', { style: 'margin-top:14px;' }, [createBtn]),
    generatedWrap
  ]);

  const linkFilterSelect = el('select', {
    onChange: (e) => {
      linkFilter = e.target.value;
      renderLinksTable();
    }
  }, [
    el('option', { value: 'all', text: 'Visos būsenos' }),
    el('option', { value: 'pending', text: 'Laukiama' }),
    el('option', { value: 'completed', text: 'Užpildyta' }),
    el('option', { value: 'archived', text: 'Archyvuota' })
  ]);

  const linksPanel = el('div', { class: 'cf-panel' }, [
    el('div', { class: 'cf-toolbar' }, [
      el('div', {}, [
        el('h3', { text: 'Sugeneruotos nuorodos' }),
        el('p', { class: 'cf-panel-sub', style: 'margin-bottom:0;', text: 'Nuorodos galiojimo ir užpildymo valdymas.' })
      ]),
      el('div', { class: 'cf-filters' }, [
        linkFilterSelect,
        el('button', { type: 'button', class: 'cf-btn cf-btn-ghost cf-btn-sm', text: 'Atnaujinti', onClick: fetchData })
      ])
    ]),
    el('div', { id: 'cf-links-table-wrap', class: 'cf-table-wrap' })
  ]);

  const subStatusSel = el('select', {
    onChange: (e) => {
      subStatusFilter = e.target.value;
      renderSubmissionsTable();
    }
  }, [
    el('option', { value: 'all', text: 'Visos būsenos' }),
    el('option', { value: 'pending', text: 'Laukiama' }),
    el('option', { value: 'completed', text: 'Užpildyta' }),
    el('option', { value: 'archived', text: 'Archyvuota' })
  ]);

  const subFormatSel = el('select', {
    onChange: (e) => {
      subFormatFilter = e.target.value;
      renderSubmissionsTable();
    }
  }, [
    el('option', { value: 'all', text: 'Visi formatai' }),
    el('option', { value: 'service', text: 'Paslauga' }),
    el('option', { value: 'tfp', text: 'TFP' })
  ]);

  const submissionsPanel = el('div', { class: 'cf-panel' }, [
    el('div', { class: 'cf-toolbar' }, [
      el('div', {}, [
        el('h3', { text: 'Pateiktos anketos' }),
        el('p', { class: 'cf-panel-sub', style: 'margin-bottom:0;', text: 'Peržiūra, prisegtų nuotraukų galerija, atsisiuntimas ir vidinės pastabos.' })
      ]),
      el('div', { class: 'cf-filters' }, [subStatusSel, subFormatSel])
    ]),
    el('div', { id: 'cf-submissions-table-wrap', class: 'cf-table-wrap' })
  ]);

  root.appendChild(generatorPanel);
  root.appendChild(submissionsPanel);
  root.appendChild(linksPanel);
}

window.initClientFormsAdmin = async () => {
  injectStyles();
  buildTabUI();
  await fetchData();
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    injectStyles();
    buildTabUI();
  });
} else {
  injectStyles();
  buildTabUI();
}
