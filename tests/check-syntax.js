import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

for (const file of [
    'public/index.html',
    'public/admin/index.html',
    'public/review/index.html',
    'public/services/index.html',
    'public/fotosesijos/index.html',
    'public/tfp-booking/index.html',
    'public/form/index.html',
    'public/faq/index.html',
    'public/en/index.html',
    'public/pl/albums/zeimenos-zirgai/index.html'
]) {
    const html = readFileSync(file, 'utf8');
    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
        .filter(([, attrs]) => !/\bsrc\s*=/.test(attrs) && !/\btype\s*=\s*["']application\/ld\+json["']/i.test(attrs));
    for (const [, , source] of scripts) {
        const result = spawnSync(process.execPath, ['--check', '--input-type=module'], { input: source, encoding: 'utf8' });
        if (result.status !== 0) throw new Error(`${file}: ${result.stderr}`);
    }
    console.log(`${file}: ${scripts.length} inline scripts parse`);
}
for (const file of ['server.js', 'worker.js', 'public/reviews-manager.js', 'public/photo-compress.js', 'public/fotosesijos.js', 'public/client-gallery-admin.js', 'public/review-render-utils.js', 'tests/reviews.test.js']) {
    const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    if (result.status !== 0) throw new Error(`${file}: ${result.stderr}`);
    console.log(`${file}: parses`);
}
