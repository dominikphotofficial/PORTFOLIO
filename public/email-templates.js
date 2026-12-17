// ==============================================================================
// DP.PORTFOLIO - El. pašto šablonai (HTML + Plain Text)
// DP.PORTFOLIO • Fotografija ir vaizdo įrašai • Kaunas & Švenčionėliai
// ==============================================================================

const BRAND = {
    name: "DP.PORTFOLIO",
    author: "Dominik Šuškevič",
    logoUrl: "https://iili.io/fjNLbs4.png",
    websiteUrl: "https://dominikphotofficial.lt",
    instagramUrl: "https://instagram.com/dominikphotofficial",
    instagramHandle: "@dominikphotofficial",
    email: "info@dominikphotofficial.lt",
    supportEmail: "info@dominikphotofficial.lt",
    colors: {
        darkGreen: "#113939",
        accentHover: "#1D5252",
        surfaceWarm: "#FAFAF8",
        surfaceMint: "#F3F6F5",
        cardBg: "#FFFFFF",
        textDark: "#1A1A1A",
        textMuted: "#607070",
        borderLight: "#E5E8E7"
    }
};

const WRAPPER_TEXTS = {
    lt: {
        preheader: "DP.PORTFOLIO • Pranešimas dėl jūsų fotosesijos arba užsakymo.",
        subtitle: "ERDVĖ · ŠVIESA · EMOCIJA",
        footerLine: "Fotografija ir vaizdo įrašai &bull; Kaunas &amp; Švenčionėliai, Lietuva",
        rights: "Visos teisės saugomos."
    },
    en: {
        preheader: "DP.PORTFOLIO • Update regarding your photoshoot or inquiry.",
        subtitle: "SPACE · LIGHT · EMOTION",
        footerLine: "Photography &amp; Video &bull; Kaunas &amp; Švenčionėliai, Lithuania",
        rights: "All rights reserved."
    },
    ru: {
        preheader: "DP.PORTFOLIO • Информация по вашей фотосессии или заказу.",
        subtitle: "ПРОСТРАНСТВО · СВЕТ · ЭМОЦИИ",
        footerLine: "Фотография и видео &bull; Каунас и Швенчёнеляй, Литва",
        rights: "Все права защищены."
    }
};

export function escapeEmailHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[ch]));
}

export function htmlToPlainText(html) {
    return String(html ?? '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|tr|li|h1|h2|h3|h4|ol|ul|table)>/gi, '\n')
        .replace(/<(td|th)[^>]*>/gi, ' ')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&middot;/gi, '·')
        .replace(/&bull;/gi, '•')
        .replace(/&rarr;/gi, '->')
        .replace(/&darr;/gi, '↓')
        .replace(/&ndash;|&mdash;/gi, '-')
        .replace(/&euro;/gi, 'EUR')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

function buildEmailWrapperStart(lang = 'lt') {
    const safeLang = WRAPPER_TEXTS[lang] ? lang : 'lt';
    const w = WRAPPER_TEXTS[safeLang];
    return `<!DOCTYPE html>
<html lang="${safeLang}">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>DP.PORTFOLIO</title>
    <style>
        @media only screen and (max-width: 620px) {
            .dp-mail-outer { padding: 18px 10px !important; }
            .dp-mail-body { padding: 26px 20px !important; }
            .dp-mail-header { padding: 26px 20px !important; }
            .dp-mail-footer { padding: 22px 20px !important; }
        }
    </style>
</head>
<body style="margin: 0; padding: 0; background-color: #F4F5F4; -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%;">
    <div style="display: none; max-height: 0; overflow: hidden; mso-hide: all; font-size: 1px; line-height: 1px; color: #F4F5F4;">
        ${w.preheader}
    </div>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="dp-mail-outer" style="background-color: #F4F5F4; padding: 36px 14px;">
        <tr>
            <td align="center">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; background-color: #FFFFFF; border-radius: 2px; overflow: hidden; border: 1px solid #E5E8E7;">
                    <tr>
                        <td align="center" class="dp-mail-header" style="background-color: #113939; padding: 30px 28px; text-align: center;">
                            <a href="${BRAND.websiteUrl}" target="_blank" style="text-decoration: none; display: inline-block;">
                                <img src="${BRAND.logoUrl}" alt="${BRAND.name}" width="46" height="46" style="display: block; margin: 0 auto 12px auto; border: 0; outline: none;">
                                <div style="font-family: 'Montserrat', -apple-system, BlinkMacSystemFont, Arial, sans-serif; font-size: 16px; letter-spacing: 0.24em; text-transform: uppercase; color: #FFFFFF; font-weight: 600; line-height: 1.2;">${BRAND.name}</div>
                                <div style="font-family: 'Montserrat', -apple-system, BlinkMacSystemFont, Arial, sans-serif; font-size: 10px; letter-spacing: 0.22em; text-transform: uppercase; color: #B4C8C6; margin-top: 6px;">${w.subtitle}</div>
                            </a>
                        </td>
                    </tr>
                    <tr>
                        <td style="height: 2px; background-color: #1D5252; font-size: 0; line-height: 0;">&nbsp;</td>
                    </tr>
                    <tr>
                        <td class="dp-mail-body" style="padding: 36px 32px; font-family: 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1A1A1A;">`;
}

function buildEmailWrapperEnd(lang = 'lt') {
    const safeLang = WRAPPER_TEXTS[lang] ? lang : 'lt';
    const w = WRAPPER_TEXTS[safeLang];
    return `
                        </td>
                    </tr>
                    <tr>
                        <td class="dp-mail-footer" style="background-color: #FAFAF8; border-top: 1px solid #E5E8E7; padding: 24px 32px; text-align: center; font-family: 'Montserrat', -apple-system, BlinkMacSystemFont, Arial, sans-serif;">
                            <p style="margin: 0 0 6px 0; font-size: 12px; letter-spacing: 0.2em; text-transform: uppercase; color: #113939; font-weight: 600;">
                                DP.PORTFOLIO
                            </p>
                            <p style="margin: 0 0 12px 0; font-size: 12.5px; color: #607070; line-height: 1.6;">
                                ${w.footerLine}<br>
                                <a href="${BRAND.websiteUrl}" target="_blank" style="color: #113939; text-decoration: underline; font-weight: 600;">dominikphotofficial.lt</a> &bull;
                                <a href="${BRAND.instagramUrl}" target="_blank" style="color: #113939; text-decoration: underline; font-weight: 600;">${BRAND.instagramHandle}</a> &bull;
                                <a href="mailto:${BRAND.email}" style="color: #113939; text-decoration: underline; font-weight: 600;">${BRAND.email}</a>
                            </p>
                            <p style="margin: 0; font-size: 11px; color: #92A0A0; line-height: 1.4;">
                                &copy; 2026 DP.PORTFOLIO. ${w.rights}
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>`;
}

const PAYMENT_LABELS = {
    lt: {
        paypalInfoTitle: "Apmokėjimo informacija (PayPal)",
        paypalDetailsTitle: "PayPal apmokėjimo rekvizitai",
        paypalRecipient: "Gavėjo PayPal:",
        paypalNote: "Atlikę pervedimą, mokėjimo pastaboje nurodykite savo vardą ir atsakykite į šį laišką patvirtinimui.",
        bankInfoTitle: "Apmokėjimo informacija",
        bankDetailsTitle: "Bankinio pavedimo rekvizitai",
        recipient: "Gavėjas:",
        iban: "IBAN sąskaita:",
        bank: "Bankas:",
        deposit: "Mokėtinas avansas (50%):",
        purpose: "Mokėjimo paskirtis:",
        purposeVal: "Avansas už fotosesiją",
        bankNote: "Rezervacijos laikas galutinai užfiksuojamas gavus avansą. Atlikę pavedimą, informuokite atsakydami į šį laišką.",
        sessionDefault: "Fotosesija"
    },
    en: {
        paypalInfoTitle: "Payment Details (PayPal)",
        paypalDetailsTitle: "PayPal Payment Details",
        paypalRecipient: "PayPal Account:",
        paypalNote: "After transferring, include your name in the note and reply to this email for confirmation.",
        bankInfoTitle: "Payment Information",
        bankDetailsTitle: "Bank Transfer Details",
        recipient: "Recipient:",
        iban: "IBAN Account:",
        bank: "Bank:",
        deposit: "Deposit Due (50%):",
        purpose: "Payment Reference:",
        purposeVal: "Photoshoot Deposit",
        bankNote: "Your date is finalized once the deposit is received. Please reply to this email after completing the transfer.",
        sessionDefault: "Photoshoot"
    },
    ru: {
        paypalInfoTitle: "Информация об оплате (PayPal)",
        paypalDetailsTitle: "Реквизиты PayPal",
        paypalRecipient: "Счет PayPal:",
        paypalNote: "После перевода укажите свое имя в примечании и ответьте на это письмо для подтверждения.",
        bankInfoTitle: "Информация об оплате",
        bankDetailsTitle: "Банковские реквизиты",
        recipient: "Получатель:",
        iban: "Счет IBAN:",
        bank: "Банк:",
        deposit: "Аванс к оплате (50%):",
        purpose: "Назначение платежа:",
        purposeVal: "Аванс за фотосессию",
        bankNote: "Время съемки фиксируется после поступления аванса. После перевода ответьте на это письмо.",
        sessionDefault: "Фотосессия"
    }
};

/**
 * Generates localized payment block HTML and Plain Text.
 * Sensitive bank/IBAN data is NEVER hardcoded in public JS.
 * Pass `paymentDetails = { recipient, iban, bank, paypal }` only from server env or authenticated Admin billing settings.
 */
export function getPaymentDetailsContent(method, depositAmount, clientName, paymentDetails = null, lang = 'lt') {
    const safeLang = PAYMENT_LABELS[lang] ? lang : 'lt';
    const pl = PAYMENT_LABELS[safeLang];
    const formattedDeposit = Number(depositAmount || 0).toFixed(2);
    const rawClient = String(clientName || pl.sessionDefault);
    const safeClient = escapeEmailHtml(rawClient);
    const details = paymentDetails || {};
    const recipient = details.recipient ? String(details.recipient).trim() : '';
    const iban = details.iban ? String(details.iban).trim() : '';
    const bank = details.bank ? String(details.bank).trim() : '';
    const paypal = details.paypal ? String(details.paypal).trim() : '';

    if (method === 'PayPal') {
        if (!paypal) {
            const noteText = safeLang === 'en'
                ? `PayPal payment details for the 50% deposit (${formattedDeposit} EUR) will be sent in a separate message once your session date and time are confirmed.`
                : safeLang === 'ru'
                ? `Реквизиты PayPal для оплаты 50% аванса (${formattedDeposit} EUR) будут отправлены отдельным письмом после подтверждения даты и времени.`
                : `PayPal apmokėjimo rekvizitus 50% avansui (${formattedDeposit} EUR) atsiųsime atskiru pranešimu, kai suderinsime jūsų pasirinktą datą ir laiką.`;
            const html = `
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 22px 0; background-color: #FAFAF8; border: 1px solid #E5E8E7; border-left: 3px solid #113939; border-radius: 2px;">
                    <tr>
                        <td style="padding: 18px 20px; font-size: 14px; color: #1A1A1A; line-height: 1.6;">
                            <strong style="display: block; color: #113939; text-transform: uppercase; font-size: 11px; letter-spacing: 0.14em; margin-bottom: 6px;">${pl.paypalInfoTitle}</strong>
                            ${escapeEmailHtml(noteText)}
                        </td>
                    </tr>
                </table>
            `;
            return { html, text: `${pl.paypalInfoTitle}:\n${noteText}` };
        }

        const html = `
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 22px 0; background-color: #FFFFFF; border: 1px solid #D5DFE8; border-left: 3px solid #003087; border-radius: 2px;">
                <tr>
                    <td style="padding: 20px 22px;">
                        <div style="font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: #003087; font-weight: 700; margin-bottom: 12px;">
                            ${pl.paypalDetailsTitle}
                        </div>
                        <table role="presentation" width="100%" cellpadding="5" cellspacing="0" border="0" style="font-size: 14px; color: #1A1A1A;">
                            <tr>
                                <td style="width: 155px; color: #607070; font-size: 13px;">${pl.paypalRecipient}</td>
                                <td><span style="background-color: #F2F5FA; padding: 3px 8px; border-radius: 2px; font-family: monospace; font-size: 13.5px; font-weight: bold; color: #003087;">${escapeEmailHtml(paypal)}</span></td>
                            </tr>
                            ${recipient ? `
                            <tr>
                                <td style="color: #607070; font-size: 13px;">${pl.recipient}</td>
                                <td><b>${escapeEmailHtml(recipient)}</b></td>
                            </tr>` : ''}
                            <tr>
                                <td style="color: #607070; font-size: 13px;">${pl.deposit}</td>
                                <td><b style="color: #003087; font-size: 15px;">${formattedDeposit} &euro;</b></td>
                            </tr>
                            <tr>
                                <td style="color: #607070; font-size: 13px;">${pl.purpose}</td>
                                <td><em>${pl.purposeVal} (${safeClient})</em></td>
                            </tr>
                        </table>
                        <div style="margin-top: 12px; padding-top: 10px; border-top: 1px solid #EEF1F4; font-size: 12px; color: #607070; line-height: 1.55;">
                            ${pl.paypalNote}
                        </div>
                    </td>
                </tr>
            </table>
        `;
        const text = [
            `${pl.paypalDetailsTitle}:`,
            `- ${pl.paypalRecipient} ${paypal}`,
            recipient ? `- ${pl.recipient} ${recipient}` : null,
            `- ${pl.deposit} ${formattedDeposit} EUR`,
            `- ${pl.purpose} ${pl.purposeVal} (${rawClient})`,
            pl.paypalNote
        ].filter(Boolean).join('\n');
        return { html, text };
    }

    if (!iban) {
        const noteText = safeLang === 'en'
            ? `Bank transfer details for the 50% deposit (${formattedDeposit} EUR) will be sent privately once your session date and time are confirmed.`
            : safeLang === 'ru'
            ? `Банковские реквизиты для оплаты 50% аванса (${formattedDeposit} EUR) будут отправлены в ответном письме после подтверждения даты и времени.`
            : `Bankinio pavedimo rekvizitus 50% avansui (${formattedDeposit} EUR) atsiųsime privačiai el. paštu, kai patvirtinsime jūsų fotosesijos datą ir laiką.`;
        const html = `
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 22px 0; background-color: #FAFAF8; border: 1px solid #E5E8E7; border-left: 3px solid #113939; border-radius: 2px;">
                <tr>
                    <td style="padding: 18px 20px; font-size: 14px; color: #1A1A1A; line-height: 1.6;">
                        <strong style="display: block; color: #113939; text-transform: uppercase; font-size: 11px; letter-spacing: 0.14em; margin-bottom: 6px;">${pl.bankInfoTitle}</strong>
                        ${escapeEmailHtml(noteText)}
                    </td>
                </tr>
            </table>
        `;
        return { html, text: `${pl.bankInfoTitle}:\n${noteText}` };
    }

    const html = `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 22px 0; background-color: #FFFFFF; border: 1px solid #C8D6D4; border-left: 3px solid #113939; border-radius: 2px;">
            <tr>
                <td style="padding: 20px 22px;">
                    <div style="font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: #113939; font-weight: 700; margin-bottom: 12px;">
                        ${pl.bankDetailsTitle}
                    </div>
                    <table role="presentation" width="100%" cellpadding="5" cellspacing="0" border="0" style="font-size: 14px; color: #1A1A1A;">
                        ${recipient ? `
                        <tr>
                            <td style="width: 155px; color: #607070; font-size: 13px;">${pl.recipient}</td>
                            <td><b>${escapeEmailHtml(recipient)}</b></td>
                        </tr>` : ''}
                        <tr>
                            <td style="width: 155px; color: #607070; font-size: 13px;">${pl.iban}</td>
                            <td>
                                <span style="background-color: #F3F6F5; border: 1px solid #D5E2E0; padding: 3px 8px; border-radius: 2px; font-family: monospace; font-size: 14px; font-weight: bold; color: #113939;">${escapeEmailHtml(iban)}</span>
                            </td>
                        </tr>
                        ${bank ? `
                        <tr>
                            <td style="color: #607070; font-size: 13px;">${pl.bank}</td>
                            <td>${escapeEmailHtml(bank)}</td>
                        </tr>` : ''}
                        <tr>
                            <td style="color: #607070; font-size: 13px;">${pl.deposit}</td>
                            <td><b style="color: #113939; font-size: 15px;">${formattedDeposit} &euro;</b></td>
                        </tr>
                        <tr>
                            <td style="color: #607070; font-size: 13px;">${pl.purpose}</td>
                            <td><em>${pl.purposeVal} (${safeClient})</em></td>
                        </tr>
                    </table>
                    <div style="margin-top: 12px; padding-top: 10px; border-top: 1px solid #E5E8E7; font-size: 12px; color: #607070; line-height: 1.55;">
                        ${pl.bankNote}
                    </div>
                </td>
            </tr>
        </table>
    `;

    const text = [
        `${pl.bankDetailsTitle}:`,
        recipient ? `- ${pl.recipient} ${recipient}` : null,
        `- ${pl.iban} ${iban}`,
        bank ? `- ${pl.bank} ${bank}` : null,
        `- ${pl.deposit} ${formattedDeposit} EUR`,
        `- ${pl.purpose} ${pl.purposeVal} (${rawClient})`,
        pl.bankNote
    ].filter(Boolean).join('\n');

    return { html, text };
}

export function getPaymentDetailsHtml(method, depositAmount, clientName, paymentDetails = null, lang = 'lt') {
    return getPaymentDetailsContent(method, depositAmount, clientName, paymentDetails, lang).html;
}

export function getPreparationTipsHtml(lang) {
    const safeLang = texts[lang] ? lang : 'lt';
    const t = texts[safeLang].tips;

    return `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 22px 0; background-color: #FAFAF8; border: 1px solid #E5E8E7; border-radius: 2px;">
            <tr>
                <td style="padding: 18px 20px;">
                    <div style="font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: #113939; font-weight: 700; margin-bottom: 10px;">
                        ${t.title}
                    </div>
                    <ul style="margin: 0; padding-left: 18px; font-size: 13.5px; line-height: 1.75; color: #4A5555;">
                        <li>${t.tip1}</li>
                        <li>${t.tip2}</li>
                        <li>${t.tip3}</li>
                    </ul>
                </td>
            </tr>
        </table>
    `;
}

export const texts = {
    lt: {
        greeting: "Sveiki, {{name}}!",
        badgeConfirmed: "Patvirtinta",
        badgePending: "Užklausa gauta",
        badgeCompleted: "Galerija paruošta",
        badgeCancelled: "Atšaukta",
        TFPNew: {
            sub: "DP.PORTFOLIO | TFP paraiška gauta",
            txt: "Ačiū už užpildytą TFP anketą ir pasidalintą idėją.\n\nPeržiūrėsiu jūsų užklausą ir netrukus susisieksiu suderinti detalių bei tinkamiausios datos."
        },
        TFPConfirmed: {
            sub: "DP.PORTFOLIO | TFP fotosesija patvirtinta",
            txt: "Jūsų TFP fotosesija patvirtinta.\n\nŽemiau pateikiama suderinta data, laikas ir susitikimo vieta. Iki pasimatymo!"
        },
        TFPRescheduled: {
            sub: "DP.PORTFOLIO | Pakeistas fotosesijos laikas arba vieta",
            txt: "Atnaujinome jūsų TFP fotosesijos datą, laiką arba lokaciją.\n\nPeržiūrėkite naują informaciją žemiau – jei prireiks korekcijų, atsakykite į šį laišką."
        },
        TFPCancelled: {
            sub: "DP.PORTFOLIO | TFP fotosesija atšaukta",
            txt: "Informuoju, kad planuota TFP fotosesija šį kartą yra atšaukta.\n\nDėkoju už susidomėjimą – esant poreikiui mielai sugrįšime prie idėjos ateityje."
        },
        TFPCompleted: {
            sub: "DP.PORTFOLIO | Jūsų nuotraukos paruoštos",
            txt: "Ačiū už sklandų bendradarbiavimą fotosesijos metu!\n\nAtrinkti ir sutvarkyti kadrai jau įkelti į asmeninę galeriją – ją atidarysite spustelėję mygtuką žemiau."
        },
        ServiceNew: {
            sub: "DP.PORTFOLIO | Užsakymas gautas",
            txt: "Dėkoju už pateiktą fotosesijos ar video užsakymą.\n\nŽemiau matote savo užsakymo santrauką. Peržiūrėsiu kalendorių ir netrukus susisieksiu dėl datos patvirtinimo."
        },
        ServiceConfirmed: {
            sub: "DP.PORTFOLIO | Užsakymas patvirtintas – Avanso rekvizitai",
            txt: "Jūsų pasirinktas laikas patvirtintas.\n\nNorėdami galutinai užfiksuoti rezervaciją, perveskite 50 % avansą pagal žemiau pateiktus rekvizitus."
        },
        ServiceDepositPaid: {
            sub: "DP.PORTFOLIO | Avansas gautas – Data rezervuota",
            txt: "50 % avansas sėkmingai gautas – jūsų fotosesijos laikas galutinai rezervuotas.\n\nLikusi suma apmokama po fotosesijos. Iki susitikimo!"
        },
        ServiceFullyPaid: {
            sub: "DP.PORTFOLIO | Pilnas apmokėjimas gautas",
            txt: "Patvirtinu, kad pilnas apmokėjimas gautas.\n\nNuoširdžiai dėkoju už pasitikėjimą ir bendrą darbą!"
        },
        ServiceCompleted: {
            sub: "DP.PORTFOLIO | Jūsų galerija paruošta",
            txt: "Visi darbai baigti, o sutvarkytos nuotraukos jau įkeltos į asmeninę Wfolio galeriją.\n\nSpustelėkite žemiau esantį mygtuką peržiūrai ir pilnos raiškos atsisiuntimui."
        },
        ServiceCancelled: {
            sub: "DP.PORTFOLIO | Užsakymas atšauktas",
            txt: "Informuoju, kad jūsų užsakymas atšauktas.\n\nJei turite klausimų ar norėtumėte pasirinkti kitą datą, atsakykite į šį laišką."
        },
        ServiceStatusUpdate: {
            sub: "DP.PORTFOLIO | Užsakymo būsena atnaujinta",
            txt: "Jūsų užsakymo būsena sistemoje buvo atnaujinta. Peržiūrėkite naujausią informaciją žemiau."
        },
        labels: {
            date: "Data ir laikas:",
            loc: "Lokacija:",
            price: "Bendra kaina:",
            dep: "Avansas (50%):",
            rem: "Likutis po fotosesijos:",
            srv: "Paslauga:",
            status: "Būsena:",
            payMethod: "Apmokėjimas:",
            notes: "Pastabos / Idėja:"
        },
        gallery: {
            title: "Nuotraukų galerija paruošta",
            desc: "Atverkite savo privačią galeriją ir atsisiųskite kadrus pilna raiška:",
            btn: "Atidaryti galeriją &rarr;",
            note: "Nuotraukas patogiai atsisiųsite tiek po vieną, tiek visu albumu."
        },
        receipt: {
            title: "Dokumentas / Sąskaita",
            desc: "Su šiuo laišku paruoštas mokėjimo arba paslaugos dokumentas:",
            filesPrefix: "Failai:",
            btn: "Atsisiųsti PDF &darr;",
            downloadPrefix: "Atsisiųsti:",
            attachedNote: "Dokumentas (-ai) pridėti prie šio el. laiško"
        },
        tips: {
            title: "Trumpa atmintinė prieš fotosesiją",
            tip1: "<b>Apranga:</b> Rinkitės 1–2 derinius be ryškių logotipų – natūralūs, žemės ar vienspalviai tonai kadre atrodo švariausiai.",
            tip2: "<b>Atvykimas:</b> Atvykite 5–10 minučių anksčiau, kad ramiai aptartume eigą ir išnaudotume geriausią šviesą.",
            tip3: "<b>Eiga:</b> Nereikia mokėti pozuoti – visko lengvai pakreipsiu eigoje."
        }
    },
    en: {
        greeting: "Hello, {{name}}!",
        badgeConfirmed: "Confirmed",
        badgePending: "Request Received",
        badgeCompleted: "Gallery Ready",
        badgeCancelled: "Cancelled",
        TFPNew: {
            sub: "DP.PORTFOLIO | TFP Request Received",
            txt: "Thank you for submitting your TFP application and creative idea.\n\nI will review your details and get back to you shortly to coordinate the concept and date."
        },
        TFPConfirmed: {
            sub: "DP.PORTFOLIO | TFP Photoshoot Confirmed",
            txt: "Your TFP photoshoot is confirmed.\n\nPlease review the agreed date, location, and quick preparation notes below."
        },
        TFPRescheduled: {
            sub: "DP.PORTFOLIO | Updated TFP Time or Location",
            txt: "Your TFP photoshoot schedule or meeting spot has been updated.\n\nPlease review the new details below and reply directly if you need adjustments."
        },
        TFPCancelled: {
            sub: "DP.PORTFOLIO | TFP Photoshoot Cancelled",
            txt: "This planned TFP session has been cancelled.\n\nThank you very much for reaching out — feel free to reconnect for future creative projects."
        },
        TFPCompleted: {
            sub: "DP.PORTFOLIO | Your Photos Are Ready",
            txt: "Thank you for collaborating on this shoot!\n\nYour final edited photos have been uploaded to your private gallery below."
        },
        ServiceNew: {
            sub: "DP.PORTFOLIO | Booking Request Received",
            txt: "Thank you for booking with DP.PORTFOLIO.\n\nYour booking summary is below. I will check availability and follow up shortly to confirm."
        },
        ServiceConfirmed: {
            sub: "DP.PORTFOLIO | Booking Confirmed – Deposit Details",
            txt: "Your session time is confirmed.\n\nTo lock in your date, please send the 50% deposit using the details below."
        },
        ServiceDepositPaid: {
            sub: "DP.PORTFOLIO | Deposit Received – Date Reserved",
            txt: "Your 50% deposit has been received and your session date is officially reserved.\n\nThe remaining balance is due after the shoot. See you soon!"
        },
        ServiceFullyPaid: {
            sub: "DP.PORTFOLIO | Full Payment Confirmed",
            txt: "We confirm that full payment for your session has been received. Thank you for your trust!"
        },
        ServiceCompleted: {
            sub: "DP.PORTFOLIO | Your Gallery Is Ready",
            txt: "Your session editing is complete and uploaded to your private gallery.\n\nClick the button below to view and download full-resolution files."
        },
        ServiceCancelled: {
            sub: "DP.PORTFOLIO | Booking Cancelled",
            txt: "Your booking has been cancelled.\n\nIf you have any questions or wish to reschedule, simply reply to this email."
        },
        ServiceStatusUpdate: {
            sub: "DP.PORTFOLIO | Booking Status Updated",
            txt: "Your booking status has been updated. Review the latest details below."
        },
        labels: {
            date: "Date & Time:",
            loc: "Location:",
            price: "Total Price:",
            dep: "Deposit (50%):",
            rem: "Remaining Balance:",
            srv: "Service:",
            status: "Status:",
            payMethod: "Payment:",
            notes: "Notes / Idea:"
        },
        gallery: {
            title: "Your Photo Gallery Is Ready",
            desc: "Open your private gallery to view and download your images in full resolution:",
            btn: "Open Gallery &rarr;",
            note: "Individual and full-set downloads are available inside."
        },
        receipt: {
            title: "Official Document / Receipt",
            desc: "Your booking or payment document is ready:",
            filesPrefix: "Files:",
            btn: "Download PDF &darr;",
            downloadPrefix: "Download:",
            attachedNote: "Document(s) attached to this email"
        },
        tips: {
            title: "Quick Preparation Notes",
            tip1: "<b>Outfits:</b> Choose 1–2 coordinated looks without large logos; solid or earthy tones photograph best.",
            tip2: "<b>Timing:</b> Arrive 5–10 minutes early so we can ease into the shoot and catch the best light.",
            tip3: "<b>Guidance:</b> No posing experience needed — I will guide you naturally throughout."
        }
    },
    ru: {
        greeting: "Здравствуйте, {{name}}!",
        badgeConfirmed: "Подтверждено",
        badgePending: "Заявка получена",
        badgeCompleted: "Галерея готова",
        badgeCancelled: "Отменено",
        TFPNew: {
            sub: "DP.PORTFOLIO | Заявка на TFP получена",
            txt: "Спасибо за вашу анкету и творческую идею.\n\nЯ рассмотрю заявку и скоро свяжусь с вами для согласования деталей и даты."
        },
        TFPConfirmed: {
            sub: "DP.PORTFOLIO | TFP фотосессия подтверждена",
            txt: "Ваша TFP фотосессия подтверждена.\n\nНиже указаны согласованная дата, место встречи и короткие советы по подготовке."
        },
        TFPRescheduled: {
            sub: "DP.PORTFOLIO | Обновлено время или место съемки",
            txt: "Дата, время или локация вашей TFP фотосессии изменились.\n\nПожалуйста, проверьте обновленные детали ниже."
        },
        TFPCancelled: {
            sub: "DP.PORTFOLIO | TFP фотосессия отменена",
            txt: "Запланированная TFP фотосессия отменена.\n\nБлагодарим за интерес — будем рады сотрудничеству в будущих проектах."
        },
        TFPCompleted: {
            sub: "DP.PORTFOLIO | Ваши фотографии готовы",
            txt: "Спасибо за отличную съемку!\n\nОтобранные и обработанные кадры уже загружены в вашу персональную галерею."
        },
        ServiceNew: {
            sub: "DP.PORTFOLIO | Заказ получен",
            txt: "Благодарим за оформление заказа.\n\nСводка по бронированию приведена ниже — скоро свяжусь для подтверждения времени."
        },
        ServiceConfirmed: {
            sub: "DP.PORTFOLIO | Заказ подтвержден – Реквизиты аванса",
            txt: "Время вашей съемки подтверждено.\n\nДля окончательной фиксации даты переведите 50% аванса по реквизитам ниже."
        },
        ServiceDepositPaid: {
            sub: "DP.PORTFOLIO | Аванс получен – Дата забронирована",
            txt: "50% аванс получен, время съемки забронировано за вами.\n\nОстаток оплачивается после фотосессии. До встречи!"
        },
        ServiceFullyPaid: {
            sub: "DP.PORTFOLIO | Полная оплата получена",
            txt: "Подтверждаем получение полной оплаты. Благодарим за доверие!"
        },
        ServiceCompleted: {
            sub: "DP.PORTFOLIO | Ваша галерея готова",
            txt: "Обработка завершена, фотографии загружены в вашу персональную галерею.\n\nОткройте галерею по кнопке ниже для просмотра и скачивания."
        },
        ServiceCancelled: {
            sub: "DP.PORTFOLIO | Заказ отменен",
            txt: "Ваш заказ отменен. Если у вас есть вопросы или хотите выбрать новую дату, ответьте на это письмо."
        },
        ServiceStatusUpdate: {
            sub: "DP.PORTFOLIO | Статус заказа обновлен",
            txt: "Статус вашего заказа обновлен. Актуальная информация указана ниже."
        },
        labels: {
            date: "Дата и время:",
            loc: "Локация:",
            price: "Общая стоимость:",
            dep: "Аванс (50%):",
            rem: "Остаток после съемки:",
            srv: "Услуга:",
            status: "Статус:",
            payMethod: "Оплата:",
            notes: "Пожелания / Идея:"
        },
        gallery: {
            title: "Ваша галерея готова",
            desc: "Откройте персональную галерею для просмотра и скачивания снимков в полном качестве:",
            btn: "Открыть галерею &rarr;",
            note: "Фотографии можно скачивать по одной или всем альбомом."
        },
        receipt: {
            title: "Документ / Квитанция",
            desc: "Ваш платежный или служебный документ готов:",
            filesPrefix: "Файлы:",
            btn: "Скачать PDF &darr;",
            downloadPrefix: "Скачать:",
            attachedNote: "Документы прикреплены к этому письму"
        },
        tips: {
            title: "Короткие советы перед съемкой",
            tip1: "<b>Одежда:</b> Выберите 1–2 образа без крупных логотипов — чистые спокойные оттенки смотрятся лучше всего.",
            tip2: "<b>Время:</b> Приходите за 5–10 минут до начала, чтобы спокойно настроиться.",
            tip3: "<b>Процесс:</b> Опыт позирования не нужен — я помогу с позами и ракурсами."
        }
    }
};

export function getDefaultContent(templateType, lang, data = {}) {
    const safeLang = texts[lang] ? lang : 'lt';
    const t = texts[safeLang];
    const template = t[templateType] || t.ServiceStatusUpdate;

    const subject = template.sub;
    const rawName = data.name || data.clientName || '';
    const fallbackGuest = safeLang === 'en' ? 'there' : (safeLang === 'ru' ? 'друг' : 'kliente');
    const displayName = rawName ? escapeEmailHtml(rawName) : fallbackGuest;
    const greeting = t.greeting.replace('{{name}}', displayName);
    const greetingPlain = t.greeting.replace('{{name}}', rawName || fallbackGuest);
    const text = template.txt;

    let boxHtml = '';
    const textSections = [greetingPlain, text];

    if (data.finalPrice !== undefined && data.finalPrice !== null && data.finalPrice !== '') {
        const finalPriceNum = Number(data.finalPrice) || 0;
        const depositNum = data.depositAmount !== undefined ? Number(data.depositAmount) : finalPriceNum / 2;
        const remainingNum = data.remainingAmount !== undefined ? Number(data.remainingAmount) : (finalPriceNum - depositNum);
        const finalPriceFormatted = finalPriceNum.toFixed(2);
        const depositFormatted = depositNum.toFixed(2);
        const remainingFormatted = remainingNum.toFixed(2);
        const payMethod = String(data.paymentMethod || 'Bank Transfer');

        boxHtml = `
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 22px 0; background-color: #FAFAF8; border: 1px solid #E5E8E7; border-left: 3px solid #113939; border-radius: 2px;">
                <tr>
                    <td style="padding: 20px 22px;">
                        <div style="font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: #113939; font-weight: 700; margin-bottom: 12px;">
                            ${safeLang === 'en' ? 'Order Summary' : (safeLang === 'ru' ? 'Детали заказа' : 'Užsakymo Suvestinė')}
                        </div>
                        <table role="presentation" width="100%" cellpadding="5" cellspacing="0" border="0" style="font-size: 14px; color: #1A1A1A;">
                            ${data.serviceName ? `
                            <tr>
                                <td style="width: 155px; color: #607070; font-size: 13px;">${t.labels.srv}</td>
                                <td><b>${escapeEmailHtml(data.serviceName)}</b></td>
                            </tr>` : ''}
                            ${data.date_time ? `
                            <tr>
                                <td style="color: #607070; font-size: 13px;">${t.labels.date}</td>
                                <td><b>${escapeEmailHtml(data.date_time)}</b></td>
                            </tr>` : ''}
                            ${data.location ? `
                            <tr>
                                <td style="color: #607070; font-size: 13px;">${t.labels.loc}</td>
                                <td><b>${escapeEmailHtml(data.location)}</b></td>
                            </tr>` : ''}
                            <tr>
                                <td style="color: #607070; font-size: 13px; border-top: 1px solid #E5E8E7; padding-top: 9px;">${t.labels.price}</td>
                                <td style="border-top: 1px solid #E5E8E7; padding-top: 9px;"><b>${finalPriceFormatted} &euro;</b></td>
                            </tr>
                            <tr>
                                <td style="color: #113939; font-size: 13px; font-weight: bold;">${t.labels.dep}</td>
                                <td><b style="color: #113939; font-size: 15px;">${depositFormatted} &euro;</b></td>
                            </tr>
                            <tr>
                                <td style="color: #607070; font-size: 13px;">${t.labels.rem}</td>
                                <td>${remainingFormatted} &euro;</td>
                            </tr>
                            <tr>
                                <td style="color: #607070; font-size: 13px;">${t.labels.payMethod}</td>
                                <td><span style="background-color: #EDF2F1; padding: 2px 8px; border-radius: 2px; font-size: 12.5px; font-weight: 600; color: #113939;">${escapeEmailHtml(payMethod)}</span></td>
                            </tr>
                        </table>
                    </td>
                </tr>
            </table>
        `;

        textSections.push([
            safeLang === 'en' ? 'Order Summary:' : (safeLang === 'ru' ? 'Детали заказа:' : 'Užsakymo suvestinė:'),
            data.serviceName ? `- ${t.labels.srv} ${data.serviceName}` : null,
            data.date_time ? `- ${t.labels.date} ${data.date_time}` : null,
            data.location ? `- ${t.labels.loc} ${data.location}` : null,
            `- ${t.labels.price} ${finalPriceFormatted} EUR`,
            `- ${t.labels.dep} ${depositFormatted} EUR`,
            `- ${t.labels.rem} ${remainingFormatted} EUR`,
            `- ${t.labels.payMethod} ${payMethod}`
        ].filter(Boolean).join('\n'));

        if (templateType === 'ServiceConfirmed' || templateType === 'ServiceNew' || templateType === 'ServiceStatusUpdate') {
            const paymentContent = getPaymentDetailsContent(payMethod, depositFormatted, rawName, data.paymentDetails || null, safeLang);
            boxHtml += paymentContent.html;
            textSections.push(paymentContent.text);
            boxHtml += getPreparationTipsHtml(safeLang);
        } else if (templateType === 'ServiceDepositPaid') {
            boxHtml += getPreparationTipsHtml(safeLang);
        }
    } else if (data.date_time || data.location) {
        boxHtml = `
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 22px 0; background-color: #FAFAF8; border: 1px solid #E5E8E7; border-left: 3px solid #113939; border-radius: 2px;">
                <tr>
                    <td style="padding: 20px 22px;">
                        <div style="font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: #113939; font-weight: 700; margin-bottom: 12px;">
                            ${safeLang === 'en' ? 'Photoshoot Session Details' : (safeLang === 'ru' ? 'Детали фотосессии' : 'Fotosesijos Detalės')}
                        </div>
                        <table role="presentation" width="100%" cellpadding="5" cellspacing="0" border="0" style="font-size: 14px; color: #1A1A1A;">
                            ${data.date_time ? `
                            <tr>
                                <td style="width: 140px; color: #607070; font-size: 13px;">${t.labels.date}</td>
                                <td><b>${escapeEmailHtml(data.date_time)}</b></td>
                            </tr>` : ''}
                            ${data.location ? `
                            <tr>
                                <td style="color: #607070; font-size: 13px;">${t.labels.loc}</td>
                                <td><b>${escapeEmailHtml(data.location)}</b></td>
                            </tr>` : ''}
                            ${data.idea ? `
                            <tr>
                                <td style="color: #607070; font-size: 13px;">${t.labels.notes}</td>
                                <td><em>${escapeEmailHtml(data.idea)}</em></td>
                            </tr>` : ''}
                            ${data.status ? `
                            <tr>
                                <td style="color: #607070; font-size: 13px;">${t.labels.status}</td>
                                <td><b style="color: #113939; text-transform: uppercase; font-size: 12.5px; letter-spacing: 0.08em;">${escapeEmailHtml(data.status)}</b></td>
                            </tr>` : ''}
                        </table>
                    </td>
                </tr>
            </table>
        `;

        textSections.push([
            data.date_time ? `- ${t.labels.date} ${data.date_time}` : null,
            data.location ? `- ${t.labels.loc} ${data.location}` : null,
            data.idea ? `- ${t.labels.notes} ${data.idea}` : null,
            data.status ? `- ${t.labels.status} ${data.status}` : null
        ].filter(Boolean).join('\n'));

        if (templateType === 'TFPConfirmed' || templateType === 'TFPRescheduled') {
            boxHtml += getPreparationTipsHtml(safeLang);
        }
    } else if (data.status) {
        boxHtml = `
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 20px 0; background-color: #FAFAF8; border: 1px solid #E5E8E7; border-left: 3px solid #113939; border-radius: 2px;">
                <tr>
                    <td style="padding: 16px 20px; font-size: 14px; color: #1A1A1A;">
                        <b style="color: #607070;">${t.labels.status}</b>
                        <span style="color: #113939; font-weight: bold; text-transform: uppercase; letter-spacing: 0.08em; margin-left: 8px;">${escapeEmailHtml(data.status)}</span>
                    </td>
                </tr>
            </table>
        `;
        textSections.push(`${t.labels.status} ${data.status}`);
    }

    textSections.push(`--\nDP.PORTFOLIO | ${BRAND.email}\n${BRAND.websiteUrl}`);
    const plainText = textSections.filter(Boolean).join('\n\n');

    return { subject, greeting, text, boxHtml, plainText };
}

export function getGalleryHtml(lang, url) {
    const safeLang = texts[lang] ? lang : 'lt';
    const t = texts[safeLang].gallery;
    const safeUrl = escapeEmailHtml(url);

    return `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 26px 0; background-color: #113939; border-radius: 2px;">
            <tr>
                <td align="center" style="padding: 30px 24px; text-align: center;">
                    <div style="font-size: 15px; letter-spacing: 0.14em; text-transform: uppercase; color: #FFFFFF; font-weight: 600; margin-bottom: 8px;">
                        ${t.title}
                    </div>
                    <p style="margin: 0 0 20px 0; color: #C2D6D4; font-size: 13.5px; line-height: 1.6; max-width: 460px;">
                        ${t.desc}
                    </p>
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin: 0 auto 14px auto;">
                        <tr>
                            <td align="center" style="background-color: #FFFFFF; border-radius: 2px;">
                                <a href="${safeUrl}" target="_blank" style="display: inline-block; padding: 13px 32px; font-size: 12px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: #113939; text-decoration: none;">
                                    ${t.btn}
                                </a>
                            </td>
                        </tr>
                    </table>
                    <div style="font-size: 12px; color: #B4C8C6;">
                        ${t.note}
                    </div>
                </td>
            </tr>
        </table>
    `;
}

export function getReceiptHtml(lang, urlOrLinks, fileName = 'Dokumentas.pdf') {
    const safeLang = texts[lang] ? lang : 'lt';
    const t = texts[safeLang].receipt;

    let linksHtml = '';
    if (Array.isArray(urlOrLinks) && urlOrLinks.length > 0) {
        const itemsHtml = urlOrLinks.map(item => {
            const u = escapeEmailHtml(item?.url || '');
            const fn = escapeEmailHtml(item?.filename || 'Dokumentas');
            if (!u) return '';
            return `<div style="margin-bottom: 8px;"><a href="${u}" target="_blank" style="display: inline-block; padding: 10px 22px; background-color: #113939; border-radius: 2px; font-size: 11.5px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: #FFFFFF; text-decoration: none;">${t.downloadPrefix} ${fn} &darr;</a></div>`;
        }).filter(Boolean).join('');
        linksHtml = itemsHtml || `<div style="display: inline-block; padding: 7px 14px; background: #F3F6F5; border: 1px solid #113939; border-radius: 2px; color: #113939; font-size: 12px; font-weight: 600;">${t.attachedNote}</div>`;
    } else {
        const safeUrl = escapeEmailHtml(typeof urlOrLinks === 'string' ? urlOrLinks : '');
        linksHtml = safeUrl ? `
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center">
                <tr>
                    <td align="center" style="background-color: #113939; border-radius: 2px;">
                        <a href="${safeUrl}" target="_blank" style="display: inline-block; padding: 11px 26px; font-size: 11.5px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: #FFFFFF; text-decoration: none;">
                            ${t.btn}
                        </a>
                    </td>
                </tr>
            </table>
        ` : `
            <div style="display: inline-block; padding: 7px 14px; background: #F3F6F5; border: 1px solid #C8D6D4; border-radius: 2px; color: #113939; font-size: 12px; font-weight: 600;">
                ${t.attachedNote}
            </div>
        `;
    }

    const safeFile = escapeEmailHtml(fileName);

    return `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 22px 0; background-color: #F3F6F5; border: 1px solid #C8D6D4; border-radius: 2px;">
            <tr>
                <td align="center" style="padding: 20px 20px; text-align: center;">
                    <div style="font-size: 12px; letter-spacing: 0.14em; text-transform: uppercase; color: #113939; font-weight: 700; margin-bottom: 6px;">
                        ${t.title}
                    </div>
                    <p style="margin: 0 0 14px 0; font-size: 13px; color: #607070; line-height: 1.6;">
                        ${t.desc}<br>
                        <strong style="color: #113939;">${t.filesPrefix} ${safeFile}</strong>
                    </p>
                    ${linksHtml}
                </td>
            </tr>
        </table>
    `;
}

export function buildFinalHtml(greeting, text, boxHtml = '', galleryHtml = '', receiptHtml = '', lang = 'lt') {
    const formattedText = String(text || '').replace(/\n/g, '<br>');

    return `${buildEmailWrapperStart(lang)}
        <h2 style="color: #113939; font-size: 20px; font-weight: 600; margin: 0 0 14px 0; letter-spacing: -0.01em;">
            ${greeting}
        </h2>
        <div style="color: #2A3232; font-size: 14.5px; line-height: 1.7; margin-bottom: 18px;">
            ${formattedText}
        </div>
        ${boxHtml || ''}
        ${receiptHtml || ''}
        ${galleryHtml || ''}
    ${buildEmailWrapperEnd(lang)}`;
}

export function buildEmail(templateType, lang, data = {}) {
    const safeLang = texts[lang] ? lang : 'lt';
    const typeKey = templateType === 'New' ? 'TFPNew' : templateType;
    const { subject, greeting, text, boxHtml, plainText } = getDefaultContent(typeKey, safeLang, data);
    const html = buildFinalHtml(greeting, escapeEmailHtml(text), boxHtml, '', '', safeLang);
    return { subject, text: plainText, html };
}

export const EMAIL_CONFIG = {
    system: {
        email: "info@dominikphotofficial.lt",
        from: "DP.PORTFOLIO Sistema <info@dominikphotofficial.lt>",
        replyTo: "info@dominikphotofficial.lt",
        noReplyNote: "Šis el. laiškas išsiųstas automatiškai iš DP.PORTFOLIO valdymo sistemos."
    },
    general: {
        email: "info@dominikphotofficial.lt",
        from: "DP.PORTFOLIO <info@dominikphotofficial.lt>",
        replyTo: "info@dominikphotofficial.lt"
    }
};

export function buildInvitationEmail({ name, email, role, loginUrl }) {
    const roleLabels = {
        superadmin: 'Super Administratorius',
        manager: 'Vadybininkas / Asistentas',
        photographer: 'Fotografas / Partneris',
        accountant: 'Buhalteris'
    };
    const roleName = roleLabels[role] || role || 'Komandos narys';
    const targetUrl = loginUrl || `${BRAND.websiteUrl}/admin/`;
    const safeName = escapeEmailHtml(name || 'kolega');
    const safeEmail = escapeEmailHtml(email || '');

    const subject = `DP.PORTFOLIO | Kvietimas prisijungti prie valdymo skydo`;
    const greeting = `Sveiki, ${safeName}!`;
    const bodyHtmlText = `Jums suteikta prieiga prie <strong>DP.PORTFOLIO</strong> administravimo sistemos.`;

    const boxHtml = `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 22px 0; background-color: #FAFAF8; border: 1px solid #E5E8E7; border-left: 3px solid #113939; border-radius: 2px;">
            <tr>
                <td style="padding: 22px;">
                    <div style="font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: #113939; font-weight: 700; margin-bottom: 12px;">
                        Paskyros duomenys ir rolė
                    </div>
                    <p style="margin: 0 0 8px 0; font-size: 14px; color: #1A1A1A; line-height: 1.6;">
                        <strong>El. paštas:</strong> <code style="background: #F3F6F5; padding: 2px 7px; border-radius: 2px; font-weight: bold; color: #113939;">${safeEmail}</code><br>
                        <strong>Rolė:</strong> <span style="display: inline-block; background: #EDF2F1; color: #113939; padding: 2px 8px; border-radius: 2px; font-weight: 600; font-size: 12px; margin-top: 4px;">${escapeEmailHtml(roleName)}</span>
                    </p>
                    <div style="border-top: 1px solid #E5E8E7; padding-top: 14px; margin-top: 14px;">
                        <strong style="color: #113939; font-size: 13.5px;">Kaip prisijungti pirmą kartą:</strong>
                        <ol style="margin: 8px 0 0 0; padding-left: 20px; font-size: 13.5px; color: #4A5555; line-height: 1.7;">
                            <li>Atidarykite valdymo skydą: <a href="${escapeEmailHtml(targetUrl)}" style="color: #113939; font-weight: 600;">${escapeEmailHtml(targetUrl)}</a>.</li>
                            <li>Prisijunkite su savo <strong>Google paskyra</strong> arba paspauskite <em>„Pamiršote slaptažodį?“</em>, įveskite <strong>${safeEmail}</strong> ir susikurkite slaptažodį.</li>
                        </ol>
                    </div>
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin: 22px auto 4px auto;">
                        <tr>
                            <td align="center" style="background-color: #113939; border-radius: 2px;">
                                <a href="${escapeEmailHtml(targetUrl)}" target="_blank" style="display: inline-block; padding: 13px 28px; font-size: 12px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: #FFFFFF; text-decoration: none;">
                                    Atidaryti valdymo skydą &rarr;
                                </a>
                            </td>
                        </tr>
                    </table>
                </td>
            </tr>
        </table>
        <div style="font-size: 12px; color: #607070; line-height: 1.55; background: #F3F6F5; padding: 11px 14px; border-radius: 2px; margin-top: 16px;">
            ${EMAIL_CONFIG.system.noReplyNote} Kilus klausimams rašykite: <a href="mailto:${EMAIL_CONFIG.general.email}" style="color: #113939; font-weight: 600;">${EMAIL_CONFIG.general.email}</a>.
        </div>
    `;

    const html = buildFinalHtml(greeting, bodyHtmlText, boxHtml, '', '', 'lt');
    const text = `Sveiki, ${name || 'kolega'}!\n\nJums suteikta prieiga prie DP.PORTFOLIO valdymo skydo.\n- El. paštas: ${email}\n- Rolė: ${roleName}\n- Nuoroda: ${targetUrl}\n\nPrisijunkite su savo Google paskyra arba nustatykite slaptažodį prisijungimo lange.\n\n--\nDP.PORTFOLIO | ${EMAIL_CONFIG.general.email}`;
    return { subject, text, html };
}

export function buildPasswordResetInstructionEmail({ name, email, loginUrl }) {
    const targetUrl = loginUrl || `${BRAND.websiteUrl}/admin/`;
    const subject = `DP.PORTFOLIO | Slaptažodžio nustatymo instrukcija`;
    const greeting = `Sveiki, ${escapeEmailHtml(name || 'kolega')}!`;
    const bodyHtmlText = `Siunčiame trumpą instrukciją, kaip atstatyti arba susikurti slaptažodį prisijungimui prie DP.PORTFOLIO valdymo skydo.`;

    const boxHtml = `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 22px 0; background-color: #FAFAF8; border: 1px solid #E5E8E7; border-left: 3px solid #113939; border-radius: 2px;">
            <tr>
                <td style="padding: 22px;">
                    <div style="font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: #113939; font-weight: 700; margin-bottom: 12px;">
                        Slaptažodžio atstatymo žingsniai
                    </div>
                    <ol style="margin: 0; padding-left: 20px; font-size: 13.5px; color: #2A3232; line-height: 1.75;">
                        <li>Atidarykite prisijungimo puslapį: <a href="${escapeEmailHtml(targetUrl)}" target="_blank" style="color: #113939; font-weight: 600;">${escapeEmailHtml(targetUrl)}</a></li>
                        <li>Spustelėkite „Pamiršote slaptažodį?“</li>
                        <li>Įrašykite autorizuotą el. paštą: <strong>${escapeEmailHtml(email)}</strong></li>
                        <li>Paspauskite el. paštu gautą nuorodą naujam slaptažodžiui įvesti.</li>
                    </ol>
                </td>
            </tr>
        </table>
    `;

    const html = buildFinalHtml(greeting, bodyHtmlText, boxHtml, '', '', 'lt');
    const text = `Sveiki, ${name || 'kolega'}!\n\nSlaptažodžio atstatymo žingsniai:\n1. Atidarykite: ${targetUrl}\n2. Pasirinkite slaptažodžio nustatymo nuorodą\n3. Įveskite el. paštą: ${email}\n4. Paspauskite gautą nuorodą.\n\n--\nDP.PORTFOLIO | ${EMAIL_CONFIG.general.email}`;
    return { subject, text, html };
}

export function buildReviewInvitationEmail({ clientName, sessionTitle, type, galleryUrl, reviewUrl, token, lang = 'lt' }) {
    const safeLang = texts[lang] ? lang : 'lt';
    const cleanType = type === 'tfp' ? 'tfp' : 'service';
    const targetReviewUrl = reviewUrl || (token
        ? `${BRAND.websiteUrl}/review/?token=${encodeURIComponent(token)}`
        : `${BRAND.websiteUrl}/review/?name=${encodeURIComponent(clientName || '')}&type=${cleanType}`);

    const copy = safeLang === 'en' ? {
        subject: 'Share Your Feedback | DP.PORTFOLIO',
        greeting: `Hello, ${escapeEmailHtml(clientName || 'there')}!`,
        greetingPlain: `Hello, ${clientName || 'there'}!`,
        intro: `Thank you for shooting with <strong>DP.PORTFOLIO</strong>${sessionTitle ? ` (${escapeEmailHtml(sessionTitle)})` : ''}.\n\nYour honest review helps future clients and collaborators decide with confidence. Click below to leave a short note — your session details are pre-filled:`,
        boxTitle: 'Leave a Review',
        btn: 'Leave a Review &rarr;',
        plain: `Thank you for shooting with DP.PORTFOLIO${sessionTitle ? ` (${sessionTitle})` : ''}.\nPlease share a short review here: ${targetReviewUrl}`
    } : safeLang === 'ru' ? {
        subject: 'Поделитесь отзывом о фотосессии | DP.PORTFOLIO',
        greeting: `Здравствуйте, ${escapeEmailHtml(clientName || 'друг')}!`,
        greetingPlain: `Здравствуйте, ${clientName || 'друг'}!`,
        intro: `Спасибо за сотрудничество с <strong>DP.PORTFOLIO</strong>${sessionTitle ? ` (${escapeEmailHtml(sessionTitle)})` : ''}.\n\nВаш отзыв помогает другим клиентам и моделям. Нажмите на кнопку ниже — данные вашей съемки уже подставлены:`,
        boxTitle: 'Оставить отзыв',
        btn: 'Оставить отзыв &rarr;',
        plain: `Спасибо за съемку с DP.PORTFOLIO${sessionTitle ? ` (${sessionTitle})` : ''}.\nОставить отзыв можно по персональной ссылке: ${targetReviewUrl}`
    } : {
        subject: 'Pasidalykite atsiliepimu apie fotosesiją | DP.PORTFOLIO',
        greeting: `Sveiki, ${escapeEmailHtml(clientName || 'kliente')}!`,
        greetingPlain: `Sveiki, ${clientName || 'kliente'}!`,
        intro: `Dėkojame, kad pasirinkote <strong>DP.PORTFOLIO</strong> ${cleanType === 'tfp' ? 'kūrybiniam TFP projektui' : 'fotosesijai'}${sessionTitle ? ` („${escapeEmailHtml(sessionTitle)}“)` : ''}.\n\nJūsų nuomonė padeda kitiems klientams ir modeliams lengviau apsispręsti. Spustelėjus mygtuką žemiau, sesijos duomenys bus atpažinti automatiškai:`,
        boxTitle: 'Palikti atsiliepimą',
        btn: 'Palikti atsiliepimą &rarr;',
        plain: `Dėkojame už bendradarbiavimą su DP.PORTFOLIO${sessionTitle ? ` (${sessionTitle})` : ''}.\nPalikite atsiliepimą per asmeninę nuorodą čia: ${targetReviewUrl}`
    };

    const boxHtml = `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 22px 0; background-color: #FAFAF8; border: 1px solid #E5E8E7; border-left: 3px solid #113939; border-radius: 2px;">
            <tr>
                <td style="padding: 22px; text-align: center;">
                    <div style="font-size: 12px; letter-spacing: 0.14em; text-transform: uppercase; color: #113939; font-weight: 700; margin-bottom: 14px;">
                        ${copy.boxTitle}
                    </div>
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin: 0 auto;">
                        <tr>
                            <td align="center" style="background-color: #113939; border-radius: 2px;">
                                <a href="${escapeEmailHtml(targetReviewUrl)}" target="_blank" style="display: inline-block; padding: 13px 28px; font-size: 12px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: #FFFFFF; text-decoration: none;">
                                    ${copy.btn}
                                </a>
                            </td>
                        </tr>
                    </table>
                </td>
            </tr>
        </table>
    `;

    const galleryHtml = galleryUrl ? getGalleryHtml(safeLang, galleryUrl) : '';
    const html = buildFinalHtml(copy.greeting, copy.intro, boxHtml, galleryHtml, '', safeLang);
    const text = `${copy.greetingPlain}\n\n${copy.plain}${galleryUrl ? `\n${galleryUrl}` : ''}\n\n--\nDP.PORTFOLIO | ${BRAND.email}`;
    return { subject: copy.subject, text, html };
}
