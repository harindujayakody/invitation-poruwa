import { MAX_PHOTO_BYTES, MAX_PHOTOS } from '@suba/shared';
import { and, asc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';

import { sharedWith } from './chats';
import type { Db } from './db';
import { profile, profilePhoto } from './db/schema';
import { memoryRead, type Store } from './storage';

type Me = { id: string; role?: string | null };
type Env = { Variables: { user: Me | null } };

const isJpeg = (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

// Every stored file key of a member's profile, to remove from storage when the account goes.
export async function photoKeysOf(db: Db, userId: string) {
  const rows = await db
    .select({ key: profilePhoto.key })
    .from(profilePhoto)
    .innerJoin(profile, eq(profile.id, profilePhoto.profileId))
    .where(eq(profile.userId, userId));
  return rows.map((r) => r.key);
}

// Profile photos: the owner manages them; others see them only as `canSee` allows.
export function photoRoutes(db: Db, store: Store | null) {
  const app = new Hono<Env>();

  // Dev and test file reads; the signature is the access check, as with R2's signed URLs.
  app.get('/file/:key', (c) => {
    const bytes = memoryRead(c.req.param('key'), Number(c.req.query('exp')), c.req.query('sig') ?? '');
    return bytes ? c.body(bytes, 200, { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=600' }) : c.json({ error: 'not_found' }, 404);
  });

  app.use('*', async (c, next) => {
    if (!c.get('user')) return c.json({ error: 'unauthorized' }, 401);
    await next();
  });

  const ownProfileId = async (userId: string) => (await db.select({ id: profile.id }).from(profile).where(eq(profile.userId, userId)))[0]?.id;

  // The owner and staff always; anyone else only once both sides share photos in their chat.
  async function canSee(me: Me, profileId: string) {
    const mine = await ownProfileId(me.id);
    if (mine === profileId || me.role === 'moderator' || me.role === 'admin') return true;
    return !!mine && !!(await sharedWith(db, mine, profileId))?.photos;
  }

  // ?profileId= someone else's; without it, my own.
  app.get('/', async (c) => {
    const me = c.get('user')!;
    const profileId = c.req.query('profileId') ?? (await ownProfileId(me.id));
    if (!profileId) return c.json({ photos: [] });
    if (!(await canSee(me, profileId))) return c.json({ error: 'not_shared' }, 403);
    const rows = await db.select().from(profilePhoto).where(eq(profilePhoto.profileId, profileId)).orderBy(asc(profilePhoto.createdAt));
    return c.json({ photos: await Promise.all(rows.map(async (r) => ({ id: r.id, url: store ? await store.url(r.key) : null }))) });
  });

  // Multipart upload of one JPEG as `file`.
  app.post('/', bodyLimit({ maxSize: MAX_PHOTO_BYTES + 64_000, onError: (c) => c.json({ error: 'too_large' }, 413) }), async (c) => {
    if (!store) return c.json({ error: 'storage_not_configured' }, 503);
    const profileId = await ownProfileId(c.get('user')!.id);
    if (!profileId) return c.json({ error: 'no_profile' }, 404);
    const form = await c.req.parseBody().catch(() => null);
    const file = form?.file;
    if (!(file instanceof File)) return c.json({ error: 'invalid' }, 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length > MAX_PHOTO_BYTES) return c.json({ error: 'too_large' }, 413);
    if (!isJpeg(bytes)) return c.json({ error: 'not_jpeg' }, 400);

    const existing = await db.select({ id: profilePhoto.id }).from(profilePhoto).where(eq(profilePhoto.profileId, profileId));
    if (existing.length >= MAX_PHOTOS) return c.json({ error: 'too_many', max: MAX_PHOTOS }, 409);
    const id = crypto.randomUUID();
    const key = `${id}.jpg`;
    await store.put(key, bytes);
    await db.insert(profilePhoto).values({ id, profileId, key });
    return c.json({ id }, 201);
  });

  app.delete('/:id', async (c) => {
    const profileId = await ownProfileId(c.get('user')!.id);
    const [row] = profileId
      ? await db.delete(profilePhoto).where(and(eq(profilePhoto.id, c.req.param('id')), eq(profilePhoto.profileId, profileId))).returning()
      : [];
    if (!row) return c.json({ error: 'not_found' }, 404);
    await store?.remove([row.key]);
    return c.json({ deleted: true });
  });

  return app;
}
