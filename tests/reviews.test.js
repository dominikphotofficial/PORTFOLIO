import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, copyFile, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { escapeReviewText, safeReviewLink } from '../public/review-render-utils.js';

test('review values are escaped and links use web protocols', () => {
    assert.equal(escapeReviewText('<img src=x onerror="x">'), '&lt;img src=x onerror=&quot;x&quot;&gt;');
    assert.equal(safeReviewLink('javascript:alert(1)'), '');
    assert.equal(safeReviewLink('https://example.com/" onclick="x'), 'https://example.com/%22%20onclick=%22x');
    assert.equal(safeReviewLink('@example'), 'https://instagram.com/example');
});

test('review API enforces visibility and team permissions', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'portfolio-reviews-'));
    let server;
    try {
        for (const file of ['server.js', 'email-templates.js', 'firebase-applet-config.json', 'package.json']) {
            await copyFile(new URL(`../${file}`, import.meta.url), path.join(dir, file));
        }
        await symlink(path.resolve('node_modules'), path.join(dir, 'node_modules'), 'dir');
        await writeFile(path.join(dir, 'reviews.json'), JSON.stringify([
            { id: 'visible', visible: true, comment: 'public', token: 'private-token' },
            { id: 'hidden', visible: false, comment: 'private' }
        ]));
        await writeFile(path.join(dir, 'reviews-visibility.json'), '{"showReviews":true}');
        await writeFile(path.join(dir, 'mock.mjs'), `
            globalThis.fetch = async (url, options = {}) => {
                const u = String(url);
                if (u.includes('accounts:lookup')) {
                    const { idToken } = JSON.parse(options.body);
                    const users = {
                        owner: { localId: 'owner', email: 'info@dominikphotofficial.lt', emailVerified: true },
                        editor: { localId: 'editor', email: 'editor@example.com', emailVerified: true },
                        stranger: { localId: 'stranger', email: 'stranger@example.com', emailVerified: true }
                    };
                    return Response.json({ users: users[idToken] ? [users[idToken]] : [] });
                }
                if (u.includes('/admin_team/editor')) return Response.json({ fields: { active: { booleanValue: true }, permissions: { arrayValue: { values: [{ stringValue: 'Atsiliepimai' }] } } } });
                if (u.includes('/review_tokens/validtoken')) return Response.json({ fields: { token: { stringValue: 'validtoken' }, used: { booleanValue: true }, reviewId: { stringValue: 'actual' } } });
                return new Response('', { status: 404 });
            };
        `);
        // Pick a free port and close the probe before starting the isolated server.
        const net = await import('node:net');
        const probe = net.createServer();
        probe.listen(0, '127.0.0.1');
        await once(probe, 'listening');
        const port = probe.address().port;
        await new Promise(resolve => probe.close(resolve));
        server = spawn(process.execPath, ['--import', './mock.mjs', 'server.js'], { cwd: dir, env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
        await once(server.stdout, 'data');
        const base = `http://127.0.0.1:${port}`;
        const request = (url, token, method = 'GET', body) => fetch(base + url, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
        const publicReviews = await (await request('/api/reviews')).json();
        assert.deepEqual(publicReviews, [{ id: 'visible', visible: true, comment: 'public' }]);
        assert.equal((await request('/reviews.json')).status, 404);
        assert.equal((await request('/api/reviews-visibility', null, 'POST', { showReviews: false })).status, 403);
        assert.equal((await request('/api/reviews/visible', 'stranger', 'PATCH', { visible: false })).status, 403);
        assert.equal((await request('/api/reviews/visible', 'editor', 'DELETE')).status, 403);
        assert.equal((await request('/api/reviews', null, 'POST', { token: 'validtoken', id: 'other' })).status, 403);
        assert.equal((await request('/api/reviews', 'editor')).status, 200);
        assert.equal((await (await request('/api/reviews', 'editor')).json()).length, 2);
        assert.equal((await request('/api/reviews/visible', 'editor', 'PATCH', { visible: false })).status, 200);
        assert.equal((await (await request('/api/reviews')).json()).length, 0);
        assert.equal((await request('/api/reviews/hidden', 'owner', 'DELETE')).status, 200);
        assert.equal((await request('/api/reviews-visibility', 'owner', 'POST', { showReviews: false })).status, 200);
    } finally {
        if (server) { server.kill(); await once(server, 'exit'); }
        await rm(dir, { recursive: true, force: true });
    }
});
