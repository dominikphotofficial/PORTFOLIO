// Unified A4 PDF renderer used for downloads, print-ready blobs, and email attachments.
export async function makeDocumentPdf(source, filename, journal = false) {
    if (!window.html2pdf) {
        throw Error('PDF generatorius neįkeltas. Atnaujinkite puslapį ir bandykite dar kartą.');
    }
    if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
    }

    const sheet = source.cloneNode(true);
    sheet.removeAttribute('id');
    sheet.className = 'pdf-export-sheet doc-a4-sheet';
    sheet.querySelectorAll('[contenteditable]').forEach(el => el.removeAttribute('contenteditable'));
    sheet.querySelectorAll('.pdf-no-print').forEach(el => el.remove());

    // Inner A4 printable width (~190mm at 96 dpi with 10mm margins)
    sheet.style.cssText = [
        'width:716px',
        'min-width:716px',
        'max-width:716px',
        'height:auto',
        'min-height:0',
        'padding:0',
        'margin:0',
        'border:none',
        'box-sizing:border-box',
        'background:#ffffff',
        'color:#111111',
        'overflow-wrap:anywhere',
        'word-break:break-word'
    ].join(';');

    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-9999px;top:0;z-index:-1;pointer-events:none;width:716px;background:#ffffff;';
    host.append(sheet);
    document.body.append(host);

    try {
        // Gently compact typography/padding on receipts or contracts if just slightly over 1 page
        if (!journal && sheet.scrollHeight > 1020 && sheet.scrollHeight <= 1180) {
            const docRoot = sheet.querySelector('.single-page-doc') || sheet;
            docRoot.style.fontSize = '8pt';
            docRoot.style.lineHeight = '1.36';
            sheet.querySelectorAll('.pdf-clause-block').forEach(b => {
                b.style.marginBottom = '6px';
            });
        }

        const worker = window.html2pdf().set({
            filename,
            margin: [10, 10, 12, 10],
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: {
                scale: 2,
                windowWidth: 900,
                useCORS: true,
                logging: false,
                backgroundColor: '#ffffff'
            },
            jsPDF: {
                unit: 'mm',
                format: 'a4',
                orientation: 'portrait'
            },
            pagebreak: {
                mode: ['css', 'legacy'],
                avoid: ['.pdf-clause-block', '.doc-sign-row', 'tr']
            }
        }).from(sheet).toPdf();

        return await worker.get('pdf');
    } finally {
        host.remove();
    }
}

// Sanitize saved/loaded HTML drafts while preserving all invoice, contract, and VMI table styling.
export function documentMarkup(html) {
    const t = document.createElement('template');
    t.innerHTML = html;
    const allowedTags = new Set('div span p strong em b i u br h1 h2 h3 h4 table thead tbody tfoot tr th td code ul ol li button'.split(' '));
    const allowedClasses = new Set([
        'single-page-doc',
        'vmi-journal-doc',
        'pdf-clause-block',
        'doc-sign-row',
        'doc-status-badge',
        'inv-item-row',
        'inv-qty',
        'inv-unit-price',
        'inv-row-total',
        'pdf-no-print'
    ]);
    const allowedStyleProp = /^(font(-[a-z]+)?|line-height|letter-spacing|color|background(-color)?|border(-[a-z-]+)?|margin(-[a-z]+)?|padding(-[a-z]+)?|text-[a-z]+|width|max-width|min-width|height|display|flex|grid-template-columns|grid-column|gap|align-items|justify-content|vertical-align|table-layout|box-sizing|overflow-wrap|word-break|white-space|text-transform|font-variant-numeric|page-break-inside|break-inside|cursor)$/;

    for (const el of [...t.content.querySelectorAll('*')]) {
        if (!allowedTags.has(el.localName)) {
            el.replaceWith(document.createTextNode(el.textContent));
            continue;
        }
        for (const attr of [...el.attributes]) {
            if (attr.name === 'style') {
                for (const key of [...el.style]) {
                    const val = el.style.getPropertyValue(key);
                    if (!allowedStyleProp.test(key) || !/^[-#%.,()/: a-zA-Z0-9]+$/.test(val) || /url\s*\(/i.test(val) || /expression/i.test(val)) {
                        el.style.removeProperty(key);
                    }
                }
            } else if (attr.name === 'id' && /^(ctr|inv)-[a-z0-9-]+$/.test(attr.value)) {
                // keep known invoice/contract calculation IDs
            } else if (attr.name === 'class') {
                const kept = attr.value.split(/\s+/).filter(c => allowedClasses.has(c));
                if (kept.length) el.setAttribute('class', kept.join(' '));
                else el.removeAttribute('class');
            } else if (attr.name === 'data-inv-row') {
                // keep invoice item row marker
            } else if (['rowspan', 'colspan'].includes(attr.name) && /^\d{1,2}$/.test(attr.value)) {
                // keep table spans
            } else if (attr.name === 'type' && el.localName === 'button' && attr.value === 'button') {
                // keep button type
            } else if (attr.name === 'onclick' && el.localName === 'button' && /^removeInvoiceRow\(this\)$/.test(attr.value)) {
                // keep safe row delete handler
            } else {
                el.removeAttribute(attr.name);
            }
        }
    }
    return t.innerHTML;
}
