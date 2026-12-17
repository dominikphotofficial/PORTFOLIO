// Review data can come from clients, so escape text and only allow web links.
export function escapeReviewText(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
}

export function safeReviewLink(value) {
    const raw = String(value ?? '').trim();
    const candidate = raw.startsWith('@') ? `https://instagram.com/${raw.slice(1)}` : raw;
    try {
        const url = new URL(candidate);
        return (url.protocol === 'http:' || url.protocol === 'https:') ? url.href : '';
    } catch {
        return '';
    }
}
