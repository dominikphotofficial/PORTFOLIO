const {onDocumentCreated} = require('firebase-functions/v2/firestore');
const {initializeApp} = require('firebase-admin/app');
const {getFirestore, FieldValue} = require('firebase-admin/firestore');

initializeApp();

const database = 'ai-studio-dpportfoliolt-0d398e5b-e665-43c2-8ab2-94507a3cbbce';
const BRAND = {
    name: 'DP.PORTFOLIO',
    logoUrl: 'https://iili.io/fjNLbs4.png',
    websiteUrl: 'https://dominikphotofficial.lt',
    instagramUrl: 'https://instagram.com/dominikphotofficial',
    email: 'info@dominikphotofficial.lt'
};

const kinds = {
    service_requests: 'Mokamos fotosesijos užklausa',
    tfp_requests: 'TFP paraiška',
    contact_messages: 'Žinutė'
};

function escapeHtml(val) {
    return String(val ?? '').replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[ch]));
}

function getClientCopy(collectionName, lang, data) {
    const safeLang = lang === 'en' || lang === 'ru' ? lang : 'lt';
    const rawName = String(data.clientName || data.name || '').trim();
    const fallbackName = safeLang === 'en' ? 'there' : (safeLang === 'ru' ? 'друг' : 'kliente');
    const displayName = escapeHtml(rawName || fallbackName);

    const copy = {
        lt: {
            subtitle: 'ERDVĖ · ŠVIESA · EMOCIJA',
            footer: 'Fotografija ir vaizdo įrašai &bull; Kaunas &amp; Švenčionėliai, Lietuva',
            greeting: `Sveiki, ${displayName}!`,
            subject: collectionName === 'tfp_requests'
                ? 'DP.PORTFOLIO | TFP paraiška gauta'
                : collectionName === 'contact_messages'
                    ? 'DP.PORTFOLIO | Jūsų žinutė gauta'
                    : 'DP.PORTFOLIO | Užsakymo užklausa gauta',
            body: collectionName === 'tfp_requests'
                ? 'Ačiū už užpildytą TFP paraišką! Peržiūrėsiu jūsų idėją ir netrukus susisieksiu suderinti detalių.'
                : collectionName === 'contact_messages'
                    ? 'Ačiū už žinutę! Gavau jūsų pranešimą ir atsakysiu artimiausiu metu.'
                    : 'Dėkoju už užsakymą! Gavau jūsų užklausą, peržiūrėsiu kalendorių ir netrukus patvirtinsiu laiką.',
            summaryTitle: 'Pateikta informacija',
            dateLabel: 'Data / Laikas:',
            locLabel: 'Vieta:',
            srvLabel: 'Paslauga:',
            ideaLabel: 'Idėja / Žinutė:'
        },
        en: {
            subtitle: 'SPACE · LIGHT · EMOTION',
            footer: 'Photography &amp; Video &bull; Kaunas &amp; Švenčionėliai, Lithuania',
            greeting: `Hello, ${displayName}!`,
            subject: collectionName === 'tfp_requests'
                ? 'DP.PORTFOLIO | TFP Request Received'
                : collectionName === 'contact_messages'
                    ? 'DP.PORTFOLIO | Message Received'
                    : 'DP.PORTFOLIO | Booking Request Received',
            body: collectionName === 'tfp_requests'
                ? 'Thank you for submitting your TFP application! I will review your creative idea and get back to you shortly.'
                : collectionName === 'contact_messages'
                    ? 'Thank you for reaching out! I have received your message and will reply soon.'
                    : 'Thank you for your booking request! I will check availability and reply shortly to confirm.',
            summaryTitle: 'Submitted Details',
            dateLabel: 'Date / Time:',
            locLabel: 'Location:',
            srvLabel: 'Service:',
            ideaLabel: 'Idea / Message:'
        },
        ru: {
            subtitle: 'ПРОСТРАНСТВО · СВЕТ · ЭМОЦИИ',
            footer: 'Фотография и видео &bull; Каунас и Швенчёнеляй, Литва',
            greeting: `Здравствуйте, ${displayName}!`,
            subject: collectionName === 'tfp_requests'
                ? 'DP.PORTFOLIO | Заявка на TFP получена'
                : collectionName === 'contact_messages'
                    ? 'DP.PORTFOLIO | Ваше сообщение получено'
                    : 'DP.PORTFOLIO | Заявка на съемку получена',
            body: collectionName === 'tfp_requests'
                ? 'Спасибо за заявку на TFP! Я рассмотрю вашу идею и скоро свяжусь с вами.'
                : collectionName === 'contact_messages'
                    ? 'Спасибо за сообщение! Я получил ваше письмо и отвечу в ближайшее время.'
                    : 'Благодарим за заказ! Я проверю календарь и скоро свяжусь для подтверждения времени.',
            summaryTitle: 'Переданные данные',
            dateLabel: 'Дата / Время:',
            locLabel: 'Локация:',
            srvLabel: 'Услуга:',
            ideaLabel: 'Идея / Сообщение:'
        }
    }[safeLang];

    const dateVal = String(data.date_time || data.preferredDate || '').trim();
    const locVal = String(data.location || '').trim();
    const srvVal = String(data.serviceName || '').trim();
    const ideaVal = String(data.idea || data.message || '').trim().slice(0, 320);

    const rows = [
        srvVal ? `<tr><td style="width:130px;color:#607070;font-size:13px;">${copy.srvLabel}</td><td><b>${escapeHtml(srvVal)}</b></td></tr>` : '',
        dateVal ? `<tr><td style="width:130px;color:#607070;font-size:13px;">${copy.dateLabel}</td><td><b>${escapeHtml(dateVal)}</b></td></tr>` : '',
        locVal ? `<tr><td style="width:130px;color:#607070;font-size:13px;">${copy.locLabel}</td><td><b>${escapeHtml(locVal)}</b></td></tr>` : '',
        ideaVal ? `<tr><td style="width:130px;color:#607070;font-size:13px;vertical-align:top;">${copy.ideaLabel}</td><td><em>${escapeHtml(ideaVal)}</em></td></tr>` : ''
    ].filter(Boolean).join('');

    const summaryHtml = rows ? `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0;background-color:#FAFAF8;border:1px solid #E5E8E7;border-left:3px solid #113939;border-radius:2px;">
            <tr>
                <td style="padding:18px 20px;">
                    <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#113939;font-weight:700;margin-bottom:10px;">${copy.summaryTitle}</div>
                    <table role="presentation" width="100%" cellpadding="4" cellspacing="0" border="0" style="font-size:13.5px;color:#1A1A1A;">${rows}</table>
                </td>
            </tr>
        </table>
    ` : '';

    const html = `<!DOCTYPE html>
<html lang="${safeLang}">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#F4F5F4;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F4F5F4;padding:32px 14px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #E5E8E7;border-radius:2px;overflow:hidden;">
<tr><td align="center" style="background-color:#113939;padding:28px 24px;text-align:center;">
    <img src="${BRAND.logoUrl}" alt="${BRAND.name}" width="44" height="44" style="display:block;margin:0 auto 10px auto;border:0;">
    <div style="font-family:Montserrat,Arial,sans-serif;font-size:16px;letter-spacing:0.24em;text-transform:uppercase;color:#FFFFFF;font-weight:600;">${BRAND.name}</div>
    <div style="font-family:Montserrat,Arial,sans-serif;font-size:10px;letter-spacing:0.22em;text-transform:uppercase;color:#B4C8C6;margin-top:6px;">${copy.subtitle}</div>
</td></tr>
<tr><td style="height:2px;background-color:#1D5252;font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="padding:32px 28px;font-family:Montserrat,-apple-system,Segoe UI,Arial,sans-serif;color:#1A1A1A;">
    <h2 style="color:#113939;font-size:20px;font-weight:600;margin:0 0 14px 0;">${copy.greeting}</h2>
    <p style="margin:0 0 16px 0;font-size:14.5px;line-height:1.7;color:#2A3232;">${copy.body}</p>
    ${summaryHtml}
</td></tr>
<tr><td style="background-color:#FAFAF8;border-top:1px solid #E5E8E7;padding:22px 28px;text-align:center;font-family:Montserrat,Arial,sans-serif;font-size:12px;color:#607070;line-height:1.6;">
    <strong style="color:#113939;letter-spacing:0.18em;text-transform:uppercase;">${BRAND.name}</strong><br>
    ${copy.footer}<br>
    <a href="${BRAND.websiteUrl}" style="color:#113939;font-weight:600;">dominikphotofficial.lt</a> &bull;
    <a href="mailto:${BRAND.email}" style="color:#113939;font-weight:600;">${BRAND.email}</a>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

    const plainLines = [
        `${rawName ? (safeLang === 'en' ? `Hello, ${rawName}!` : safeLang === 'ru' ? `Здравствуйте, ${rawName}!` : `Sveiki, ${rawName}!`) : copy.greeting}`,
        copy.body,
        srvVal ? `${copy.srvLabel} ${srvVal}` : '',
        dateVal ? `${copy.dateLabel} ${dateVal}` : '',
        locVal ? `${copy.locLabel} ${locVal}` : '',
        ideaVal ? `${copy.ideaLabel} ${ideaVal}` : '',
        `--\nDP.PORTFOLIO | ${BRAND.email}\n${BRAND.websiteUrl}`
    ].filter(Boolean).join('\n\n');

    return { subject: copy.subject, text: plainLines, html };
}

for (const [collection, title] of Object.entries(kinds)) {
    exports[collection.replaceAll('_', '') + 'Received'] = onDocumentCreated({document: collection + '/{id}', database, retry: true}, async (event) => {
        const data = event.data?.data() || {};
        // Trigger Email may listen on the default database while bookings use a named one.
        const queue = getFirestore((collection === 'tfp_requests' && process.env.TFP_MAIL_DATABASE_ID) || database).collection('mail');

        if (collection === 'tfp_requests') {
            try {
                const adminHtml = `
                    <div style="font-family:Montserrat,Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #E5E8E7;border-top:3px solid #113939;background:#FFFFFF;padding:24px;color:#1A1A1A;">
                        <div style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#113939;font-weight:700;margin-bottom:8px;">DP.PORTFOLIO &bull; Nauja paraiška</div>
                        <h2 style="margin:0 0 12px 0;font-size:18px;color:#113939;">Gauta nauja TFP paraiška</h2>
                        <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;">
                            <strong>Vardas:</strong> ${escapeHtml(data.name || '-')}<br>
                            <strong>El. paštas:</strong> ${escapeHtml(data.email || '-')}<br>
                            <strong>Data / Laikas:</strong> ${escapeHtml(data.date_time || '-')}
                        </p>
                        <a href="https://dominikphotofficial.lt/admin/" style="display:inline-block;background:#113939;color:#FFFFFF;padding:11px 22px;text-decoration:none;font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;border-radius:2px;">Atidaryti valdymo skydą &rarr;</a>
                    </div>
                `;
                await queue.doc('owner_' + collection + '_' + event.params.id).create({
                    to: process.env.TFP_NOTIFY_EMAIL || 'info@dominikphotofficial.lt',
                    message: {
                        from: 'DP.PORTFOLIO <info@dominikphotofficial.lt>',
                        subject: 'DP.PORTFOLIO | Nauja TFP paraiška',
                        text: 'Gauta nauja TFP paraiška. Peržiūrėkite ją skiltyje „TFP užklausos“: https://dominikphotofficial.lt/admin/',
                        html: adminHtml
                    },
                    createdAt: FieldValue.serverTimestamp()
                });
            } catch (e) {
                if (e.code !== 6) throw e;
            }
        }

        const email = event.data?.get('email');
        if (typeof email !== 'string' || !/^\S+@\S+\.\S+$/.test(email)) return;

        const lang = event.data?.get('language') || 'lt';
        const mailPayload = getClientCopy(collection, lang, data);
        const mail = queue.doc(collection + '_' + event.params.id);
        try {
            await mail.create({
                to: email,
                from: BRAND.email,
                replyTo: BRAND.email,
                message: {
                    from: 'DP.PORTFOLIO <info@dominikphotofficial.lt>',
                    replyTo: BRAND.email,
                    subject: mailPayload.subject,
                    text: mailPayload.text,
                    html: mailPayload.html
                },
                createdAt: FieldValue.serverTimestamp()
            });
        } catch (e) {
            if (e.code !== 6) throw e;
        }
    });
}

// Enable only after the owner has rotated the old browser token.
if (process.env.TELEGRAM_ENABLED === 'true') {
    const {defineSecret} = require('firebase-functions/params');
    const token = defineSecret('TELEGRAM_BOT_TOKEN');
    for (const [collection, title] of Object.entries(kinds)) {
        exports[collection.replaceAll('_', '') + 'Notice'] = onDocumentCreated({
            document: collection + '/{id}', database, secrets: [token]
        }, async () => {
            const response = await fetch('https://api.telegram.org/bot' + token.value() + '/sendMessage', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({chat_id: process.env.TELEGRAM_CHAT_ID, text: title + ' · https://dominikphotofficial.lt/admin/'})
            });
            if (!response.ok) throw Error('Telegram notification failed: ' + response.status);
        });
    }
}
