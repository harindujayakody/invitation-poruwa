import { MAX_PHOTO_BYTES, MAX_PHOTOS } from '@suba/shared';
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';

import { profilePhoto, user } from '../src/db/schema';
import { memoryFiles } from '../src/storage';
import { makeApp } from './helpers';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

let t: Awaited<ReturnType<typeof makeApp>>;
let kasun: Awaited<ReturnType<typeof t.member>>, amaya: typeof kasun, nimali: typeof kasun;
beforeAll(async () => {
  t = await makeApp();
  kasun = await t.member('+94777000001', { displayName: 'Kasun' });
  amaya = await t.member('+94777000002', { displayName: 'Amaya', gender: 'woman' }, { plan: 'standard' });
  nimali = await t.member('+94777000003', { displayName: 'Nimali', gender: 'woman' }, { plan: 'standard' });
});

const upload = async (cookie: string | undefined, bytes: Uint8Array = JPEG) => {
  const form = new FormData();
  form.append('file', new File([bytes as Uint8Array<ArrayBuffer>], 'p.jpg', { type: 'image/jpeg' }));
  const r = await t.app.request('/api/photos', { method: 'POST', body: form, headers: { origin: 'http://localhost:8081', ...(cookie ? { cookie } : {}) } });
  return { status: r.status, body: await r.json() };
};
const list = (cookie: string | undefined, profileId?: string) => t.json('GET', `/api/photos${profileId ? `?profileId=${profileId}` : ''}`, cookie);

describe('photos', () => {
  it('accepts JPEGs from members with a profile, up to the limit, and refuses everything else', async () => {
    expect((await upload(undefined)).status).toBe(401);
    expect((await upload(kasun.c, new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).body.error).toBe('not_jpeg');
    expect((await upload(kasun.c, new Uint8Array(MAX_PHOTO_BYTES + 100_000).fill(0xff))).status).toBe(413);
    for (let i = 0; i < MAX_PHOTOS; i++) expect((await upload(amaya.c)).status).toBe(201);
    expect((await upload(amaya.c)).body).toEqual({ error: 'too_many', max: MAX_PHOTOS });
    const noProfile = await t.signIn('+94777000009');
    expect((await upload(noProfile)).body.error).toBe('no_profile');
  });

  it('shows my own photos through signed links that expire', async () => {
    const { body } = await list(amaya.c);
    expect(body.photos).toHaveLength(MAX_PHOTOS);
    const url = new URL(body.photos[0].url);
    expect((await t.app.request(url.pathname + url.search)).status).toBe(200);
    expect((await t.app.request(url.pathname + url.search.replace(/sig=../, 'sig=00'))).status).toBe(404);
    expect((await t.app.request(url.pathname + '?exp=1&sig=' + url.searchParams.get('sig'))).status).toBe(404);
  });

  it('hides photos from guests and strangers, and from chat partners until both share', async () => {
    expect((await list(undefined, amaya.id)).status).toBe(401);
    expect((await list(nimali.c, amaya.id)).body.error).toBe('not_shared');
    const { body: chat } = await t.json('POST', '/api/chats', kasun.c, { profileId: amaya.id });
    const share = (c: string, photos: boolean) => t.json('PUT', `/api/chats/${chat.id}/sharing`, c, { photos });
    await share(amaya.c, true);
    expect((await list(kasun.c, amaya.id)).status).toBe(403); // Kasun hasn't shared his
    await share(kasun.c, true);
    expect((await list(kasun.c, amaya.id)).body.photos).toHaveLength(MAX_PHOTOS);
    expect((await list(nimali.c, amaya.id)).status).toBe(403); // still nobody else
    await share(amaya.c, false);
    expect((await list(kasun.c, amaya.id)).status).toBe(403);
    // A block closes them too.
    await share(amaya.c, true);
    await t.json('POST', '/api/blocks', amaya.c, { profileId: kasun.id });
    expect((await list(kasun.c, amaya.id)).status).toBe(403);
  });

  it('lets moderators see any profile’s photos', async () => {
    const mod = await t.signIn('+94777000010');
    await t.db.update(user).set({ role: 'moderator' }).where(eq(user.phoneNumber, '+94777000010'));
    expect((await list(mod, amaya.id)).body.photos).toHaveLength(MAX_PHOTOS);
  });

  it('deletes only my own photos, and removes the files', async () => {
    const { body } = await list(amaya.c);
    const [first] = await t.db.select().from(profilePhoto).where(eq(profilePhoto.id, body.photos[0].id));
    expect((await t.json('DELETE', `/api/photos/${first.id}`, nimali.c)).status).toBe(404);
    expect((await t.json('DELETE', `/api/photos/${first.id}`, amaya.c)).body).toEqual({ deleted: true });
    expect(memoryFiles.has(first.key)).toBe(false);
  });

  it('exports my photo list, and removes every file when I delete my account', async () => {
    expect((await t.json('GET', '/api/me/export', amaya.c)).body.photos).toHaveLength(MAX_PHOTOS - 1);
    const keys = (await t.db.select().from(profilePhoto).where(eq(profilePhoto.profileId, amaya.id))).map((r) => r.key);
    expect(keys.every((k) => memoryFiles.has(k))).toBe(true);
    expect((await t.json('DELETE', '/api/me', amaya.c)).status).toBe(200);
    expect(keys.some((k) => memoryFiles.has(k))).toBe(false);
  });
});
