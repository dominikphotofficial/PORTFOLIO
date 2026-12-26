// Shared photo compression, run in the browser before every upload.

export const PHOTO_PRESETS = {
    // Finished photos for a client: full pixel size, visually lossless JPEG, camera and author data kept.
    delivery: { type: 'image/jpeg', quality: 0.92, minQuality: 0.84, maxBytes: 14 * 1024 * 1024, keepExif: true },
    // Reference photos that clients attach to a booking.
    reference: { type: 'image/webp', quality: 0.84, minQuality: 0.72, maxDim: 2200, maxBytes: 1024 * 1024 },
    // Photos attached to an e-mail, which must fit the inline attachment budget.
    email: { type: 'image/jpeg', quality: 0.86, minQuality: 0.7, maxDim: 2200, maxBytes: 480 * 1024 }
};

const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const MIN_DIM = 900;
// Re-encoding costs a little quality, so a file that is already lean stays as it is.
const WORTHWHILE = 0.9;

async function loadImage(file) {
    const url = URL.createObjectURL(file);
    try {
        // An <img> applies the EXIF rotation in every browser; createImageBitmap does not.
        const img = new Image();
        img.src = url;
        await img.decode();
        return img;
    } finally {
        URL.revokeObjectURL(url);
    }
}

function draw(img, scale) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    // iPhones silently return an empty canvas when a photo exceeds their size limit.
    return ctx.getImageData(0, 0, 1, 1).data[3] === 255 ? canvas : null;
}

async function encode(canvas, type, quality) {
    const toBlob = (t) => new Promise((resolve) => canvas.toBlob(resolve, t, quality));
    const blob = await toBlob(type);
    // Safari cannot write WebP and answers with a PNG instead.
    return blob?.type === type ? blob : toBlob('image/jpeg');
}

// Copies the EXIF block of a JPEG (author, copyright, camera) into the compressed JPEG.
async function withExif(original, compressed) {
    const src = new DataView(await original.slice(0, 256 * 1024).arrayBuffer());
    if (src.byteLength < 4 || src.getUint16(0) !== 0xffd8) return compressed;
    let pos = 2;
    while (pos + 10 <= src.byteLength) {
        const marker = src.getUint16(pos), length = src.getUint16(pos + 2);
        if (marker < 0xffe0 || marker === 0xffda || length < 2) break;
        if (marker === 0xffe1 && src.getUint32(pos + 4) === 0x45786966) {
            const end = pos + 2 + length, tiff = pos + 10;
            if (end > src.byteLength || tiff + 8 > end) break;
            const little = src.getUint16(tiff) === 0x4949;
            const ifd = tiff + src.getUint32(tiff + 4, little);
            if (ifd + 2 > end) break;
            const count = src.getUint16(ifd, little);
            for (let i = 0; i < count && ifd + 14 + i * 12 <= end; i++) {
                const entry = ifd + 2 + i * 12;
                // The pixels are already upright, so the rotation flag has to be reset.
                if (src.getUint16(entry, little) === 0x0112) src.setUint16(entry + 8, 1, little);
            }
            return new Blob([compressed.slice(0, 2), src.buffer.slice(pos, end), compressed.slice(2)], { type: compressed.type });
        }
        pos += 2 + length;
    }
    return compressed;
}

/**
 * Returns a compressed File, or the original when it is already lean, animated (GIF),
 * or in a format this browser cannot open (HEIC outside Safari).
 */
export async function compressPhoto(file, preset, maxBytes = preset.maxBytes) {
    if (file.type === 'image/gif' || file.type === 'image/svg+xml') return file;
    let img;
    try {
        img = await loadImage(file);
    } catch {
        return file;
    }

    const longest = Math.max(img.naturalWidth, img.naturalHeight);
    let dim = Math.min(longest, preset.maxDim || longest), best = null;
    while (true) {
        const canvas = draw(img, dim / longest);
        if (!canvas) {
            if (!preset.maxDim) break; // Never shrink a delivery photo just because the device is weak.
        } else {
            for (let quality = preset.quality; quality >= preset.minQuality - 0.001; quality -= 0.04) {
                const blob = await encode(canvas, preset.type, quality);
                if (blob && (!best || blob.size < best.size)) best = blob;
                if (best && best.size <= maxBytes) break;
            }
            canvas.width = canvas.height = 0; // Frees the memory at once on phones.
        }
        if ((best && best.size <= maxBytes) || dim * 0.8 < MIN_DIM) break;
        dim *= 0.8;
    }

    if (!best || (file.size <= maxBytes && best.size > file.size * WORTHWHILE)) return file;
    if (preset.keepExif && best.type === 'image/jpeg') best = await withExif(file, best);
    const name = (file.name || 'photo').replace(/\.[^.]*$/, '') + '.' + (EXTENSIONS[best.type] || 'jpg');
    return new File([best], name, { type: best.type, lastModified: file.lastModified });
}
