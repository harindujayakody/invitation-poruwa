import { CHATS_PER_DAY, messageInput, scamFlags, shareInput, startChatInput } from '@suba/shared';
import { and, count, desc, eq, gt, inArray, isNull, ne, or } from 'drizzle-orm';
import { Hono } from 'hono';

import { planOf } from './billing';
import type { Db } from './db';
import { conversation, message, profile } from './db/schema';
import { conditions, liveViewer, notBlocked, toPublic, type Env } from './ads';
import { push } from './push';

const THREAD = 200;

// A pair has one conversation, stored with the smaller id first.
const pair = (a: string, b: string) => (a < b ? { profileA: a, profileB: b } : { profileA: b, profileB: a });
const mine = (me: string) => or(eq(conversation.profileA, me), eq(conversation.profileB, me));
const otherOf = (c: { profileA: string; profileB: string }, me: string) => (c.profileA === me ? c.profileB : c.profileA);

const findConversation = async (db: Db, a: string, b: string) => {
  const p = pair(a, b);
  return (await db.select().from(conversation).where(and(eq(conversation.profileA, p.profileA), eq(conversation.profileB, p.profileB))))[0];
};

// Photos open only when both sides have shared them.
function sharing(c: typeof conversation.$inferSelect, me: string) {
  const a = c.profileA === me;
  const mine = { photos: a ? c.aSharesPhotos : c.bSharesPhotos };
  const theirs = { photos: a ? c.bSharesPhotos : c.aSharesPhotos };
  return { mine, theirs, photos: mine.photos && theirs.photos };
}

// What two profiles share with each other in their chat, or null when there's no chat or a block either way.
export async function sharedWith(db: Db, me: string, other: string) {
  const convo = await findConversation(db, me, other);
  if (!convo) return null;
  const [ok] = await db.select({ id: profile.id }).from(profile).where(and(eq(profile.id, other), notBlocked(me)));
  return ok ? sharing(convo, me) : null;
}

// Profiles I may still see: live and not blocked either way.
async function livePublic(db: Db, me: string, ids: string[]) {
  const rows = ids.length ? await db.select().from(profile).where(and(inArray(profile.id, ids), eq(profile.status, 'live'), notBlocked(me))) : [];
  return new Map((await toPublic(db, rows, true)).map((p) => [p.id, p]));
}

// Chats between members with approved profiles. Writing to an ad starts one; each plan caps new chats a day.
export function chatRoutes(db: Db) {
  const app = new Hono<Env>();
  app.use('*', liveViewer(db));

  const blockedWith = async (me: string, other: string) =>
    (await db.select({ id: profile.id }).from(profile).where(and(eq(profile.id, other), notBlocked(me)))).length === 0;

  const myConversation = async (me: string, id: string) =>
    (await db.select().from(conversation).where(and(eq(conversation.id, id), mine(me))))[0];

  // Message an ad. Reopening a chat I already have is free; a new one counts against today's limit.
  app.post('/', async (c) => {
    const me = c.get('me');
    const parsed = startChatInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid', issues: parsed.error.issues }, 400);
    const existing = await findConversation(db, me.id, parsed.data.profileId);
    if (existing && !(await blockedWith(me.id, parsed.data.profileId))) return c.json({ id: existing.id });
    const [target] = await db
      .select({ id: profile.id, sample: profile.sample })
      .from(profile)
      .where(and(eq(profile.id, parsed.data.profileId), conditions(me, {}, true)));
    if (!target) return c.json({ error: 'not_found' }, 404);
    // Sample ads are examples; there's nobody to write to.
    if (target.sample) return c.json({ error: 'sample_profile' }, 409);

    const [{ n }] = await db
      .select({ n: count() })
      .from(conversation)
      .where(and(eq(conversation.startedBy, me.id), gt(conversation.createdAt, new Date(Date.now() - 86_400_000))));
    const { plan } = await planOf(db, me.userId);
    if (n >= CHATS_PER_DAY[plan]) return c.json({ error: 'daily_limit', plan, limit: CHATS_PER_DAY[plan] }, 429);

    const id = crypto.randomUUID();
    await db.insert(conversation).values({ id, ...pair(me.id, target.id), startedBy: me.id }).onConflictDoNothing();
    return c.json({ id: (await findConversation(db, me.id, target.id)).id }, 201);
  });

  app.get('/unread', async (c) => {
    const me = c.get('me').id;
    const [{ n }] = await db
      .select({ n: count() })
      .from(message)
      .innerJoin(conversation, eq(conversation.id, message.conversationId))
      .where(and(mine(me), ne(message.senderProfileId, me), isNull(message.readAt), notBlocked(me, message.senderProfileId)));
    return c.json({ messages: n });
  });

  app.get('/', async (c) => {
    const me = c.get('me').id;
    const convos = await db.select().from(conversation).where(mine(me));
    const ids = convos.map((x) => x.id);
    const last = ids.length
      ? await db
          .selectDistinctOn([message.conversationId])
          .from(message)
          .where(inArray(message.conversationId, ids))
          .orderBy(message.conversationId, desc(message.createdAt))
      : [];
    const unread = ids.length
      ? await db
          .select({ id: message.conversationId, n: count() })
          .from(message)
          .where(and(inArray(message.conversationId, ids), ne(message.senderProfileId, me), isNull(message.readAt)))
          .groupBy(message.conversationId)
      : [];
    const people = await livePublic(db, me, convos.map((x) => otherOf(x, me)));
    const out = convos.flatMap((x) => {
      const p = people.get(otherOf(x, me));
      if (!p) return [];
      const m = last.find((l) => l.conversationId === x.id);
      return [
        {
          id: x.id,
          profile: p,
          last: m ? { body: m.body, createdAt: m.createdAt, mine: m.senderProfileId === me } : null,
          unread: unread.find((u) => u.id === x.id)?.n ?? 0,
          at: (m?.createdAt ?? x.createdAt).toISOString(),
        },
      ];
    });
    return c.json(out.sort((a, b) => b.at.localeCompare(a.at)));
  });

  // shortcut: the app polls this every few seconds and gets the latest 200 messages; move to a socket and paging when chats grow.
  app.get('/:id', async (c) => {
    const me = c.get('me').id;
    const convo = await myConversation(me, c.req.param('id'));
    if (!convo) return c.json({ error: 'not_found' }, 404);
    const [p] = (await livePublic(db, me, [otherOf(convo, me)])).values();
    if (!p && (await blockedWith(me, otherOf(convo, me)))) return c.json({ error: 'not_found' }, 404);
    await db
      .update(message)
      .set({ readAt: new Date() })
      .where(and(eq(message.conversationId, convo.id), ne(message.senderProfileId, me), isNull(message.readAt)));
    const rows = await db
      .select()
      .from(message)
      .where(eq(message.conversationId, convo.id))
      .orderBy(desc(message.createdAt))
      .limit(THREAD);
    return c.json({
      id: convo.id,
      profile: p ?? null,
      sharing: sharing(convo, me),
      messages: rows.reverse().map((m) => ({ id: m.id, body: m.body, createdAt: m.createdAt, mine: m.senderProfileId === me, flags: scamFlags(m.body) })),
    });
  });

  // Turn my photo sharing on or off for this chat.
  app.put('/:id/sharing', async (c) => {
    const me = c.get('me').id;
    const convo = await myConversation(me, c.req.param('id'));
    if (!convo) return c.json({ error: 'not_found' }, 404);
    const parsed = shareInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid', issues: parsed.error.issues }, 400);
    const a = convo.profileA === me;
    const set: Partial<typeof conversation.$inferInsert> = {};
    if (parsed.data.photos !== undefined) set[a ? 'aSharesPhotos' : 'bSharesPhotos'] = parsed.data.photos;
    if (!Object.keys(set).length) return c.json(sharing(convo, me));
    const [row] = await db.update(conversation).set(set).where(eq(conversation.id, convo.id)).returning();
    return c.json(sharing(row, me));
  });

  app.post('/:id/messages', async (c) => {
    const me = c.get('me').id;
    const convo = await myConversation(me, c.req.param('id'));
    if (!convo) return c.json({ error: 'not_found' }, 404);
    const parsed = messageInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid', issues: parsed.error.issues }, 400);
    const [other] = await db.select({ status: profile.status, userId: profile.userId }).from(profile).where(eq(profile.id, otherOf(convo, me)));
    if (other?.status !== 'live' || (await blockedWith(me, otherOf(convo, me)))) return c.json({ error: 'unavailable' }, 409);
    const [prev] = await db
      .select({ at: message.createdAt })
      .from(message)
      .where(and(eq(message.conversationId, convo.id), eq(message.senderProfileId, me)))
      .orderBy(desc(message.createdAt))
      .limit(1);
    const [m] = await db
      .insert(message)
      .values({ id: crypto.randomUUID(), conversationId: convo.id, senderProfileId: me, body: parsed.data.body })
      .returning();
    // One push per burst: nothing if I wrote in this chat in the last 2 minutes. The text stays off the lock screen.
    if (!prev || Date.now() - prev.at.getTime() > 120_000) {
      await push(db, [other.userId], { title: c.get('me').displayName, body: 'New message on suba.lk', url: `/chat/${convo.id}` });
    }
    return c.json({ id: m.id, body: m.body, createdAt: m.createdAt, mine: true, flags: scamFlags(m.body) }, 201);
  });

  return app;
}
