import { INTERESTS_PER_DAY, interestInput, messageInput, scamFlags } from '@suba/shared';
import { and, count, desc, eq, gt, inArray, isNull, ne, or } from 'drizzle-orm';
import { Hono } from 'hono';

import { planOf } from './billing';
import type { Db } from './db';
import { conversation, interest, message, profile } from './db/schema';
import { conditions, liveViewer, notBlocked, toPublic, type Env } from './people';

const THREAD = 200;

// A pair has one conversation, stored with the smaller id first.
const pair = (a: string, b: string) => (a < b ? { profileA: a, profileB: b } : { profileA: b, profileB: a });
const mine = (me: string) => or(eq(conversation.profileA, me), eq(conversation.profileB, me));
const otherOf = (c: { profileA: string; profileB: string }, me: string) => (c.profileA === me ? c.profileB : c.profileA);

async function openConversation(db: Db, a: string, b: string) {
  const p = pair(a, b);
  await db.insert(conversation).values({ id: crypto.randomUUID(), ...p }).onConflictDoNothing();
  const [row] = await db
    .select({ id: conversation.id })
    .from(conversation)
    .where(and(eq(conversation.profileA, p.profileA), eq(conversation.profileB, p.profileB)));
  return row.id;
}

// Profiles I may still see: live and not blocked either way.
async function livePublic(db: Db, me: string, ids: string[]) {
  const rows = ids.length ? await db.select().from(profile).where(and(inArray(profile.id, ids), eq(profile.status, 'live'), notBlocked(me))) : [];
  return new Map((await toPublic(db, rows)).map((p) => [p.id, p]));
}

// Interests between live profiles. Accepting one, or sending one back, opens a chat.
// A declined interest stays "waiting" for the sender: a no is never announced.
export function interestRoutes(db: Db) {
  const app = new Hono<Env>();
  app.use('*', liveViewer(db));

  app.get('/', async (c) => {
    const me = c.get('me').id;
    const rows = await db
      .select()
      .from(interest)
      .where(or(eq(interest.fromProfileId, me), eq(interest.toProfileId, me)))
      .orderBy(desc(interest.createdAt));
    const convos = await db.select().from(conversation).where(mine(me));
    const chatWith = new Map(convos.map((x) => [otherOf(x, me), x.id]));
    const other = (r: typeof interest.$inferSelect) => (r.fromProfileId === me ? r.toProfileId : r.fromProfileId);
    const people = await livePublic(db, me, rows.map(other));

    const out = { received: [] as unknown[], sent: [] as unknown[], accepted: [] as unknown[] };
    for (const r of rows) {
      const id = other(r);
      const p = people.get(id);
      if (!p) continue;
      const item = { id: r.id, note: r.note, createdAt: r.createdAt, profile: p, conversationId: chatWith.get(id) ?? null };
      if (r.status === 'accepted') out.accepted.push(item);
      else if (chatWith.has(id)) continue;
      else if (r.fromProfileId === me) out.sent.push(item);
      else if (r.status === 'pending') out.received.push(item);
    }
    return c.json(out);
  });

  // Tab badges: interests waiting for me and messages I haven't read.
  app.get('/counts', async (c) => {
    const me = c.get('me').id;
    const [{ n: interests }] = await db
      .select({ n: count() })
      .from(interest)
      .innerJoin(profile, eq(profile.id, interest.fromProfileId))
      .where(and(eq(interest.toProfileId, me), eq(interest.status, 'pending'), eq(profile.status, 'live'), notBlocked(me)));
    const [{ n: messages }] = await db
      .select({ n: count() })
      .from(message)
      .innerJoin(conversation, eq(conversation.id, message.conversationId))
      .where(and(mine(me), ne(message.senderProfileId, me), isNull(message.readAt), notBlocked(me, message.senderProfileId)));
    return c.json({ interests, messages });
  });

  // Where I stand with one profile, for its page: none, sent, received or connected.
  app.get('/with/:profileId', async (c) => {
    const me = c.get('me').id;
    const otherId = c.req.param('profileId');
    const p = pair(me, otherId);
    const [convo] = await db
      .select({ id: conversation.id })
      .from(conversation)
      .where(and(eq(conversation.profileA, p.profileA), eq(conversation.profileB, p.profileB)));
    if (convo) return c.json({ state: 'connected', conversationId: convo.id });
    const rows = await db
      .select()
      .from(interest)
      .where(
        or(
          and(eq(interest.fromProfileId, me), eq(interest.toProfileId, otherId)),
          and(eq(interest.fromProfileId, otherId), eq(interest.toProfileId, me)),
        ),
      );
    const received = rows.find((r) => r.fromProfileId === otherId && r.status === 'pending');
    if (received) return c.json({ state: 'received', interestId: received.id });
    if (rows.some((r) => r.fromProfileId === me)) return c.json({ state: 'sent' });
    return c.json({ state: 'none' });
  });

  app.post('/', async (c) => {
    const me = c.get('me');
    const parsed = interestInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid', issues: parsed.error.issues }, 400);
    const { profileId, note } = parsed.data;
    const [target] = await db
      .select({ id: profile.id })
      .from(profile)
      .where(and(eq(profile.id, profileId), conditions(me, {})));
    if (!target) return c.json({ error: 'not_found' }, 404);

    // They already sent me one: sending back is accepting it.
    const [theirs] = await db
      .update(interest)
      .set({ status: 'accepted', respondedAt: new Date() })
      .where(and(eq(interest.fromProfileId, profileId), eq(interest.toProfileId, me.id), eq(interest.status, 'pending')))
      .returning();
    if (theirs) return c.json({ status: 'accepted', conversationId: await openConversation(db, me.id, profileId) });

    const [{ n }] = await db
      .select({ n: count() })
      .from(interest)
      .where(and(eq(interest.fromProfileId, me.id), gt(interest.createdAt, new Date(Date.now() - 86_400_000))));
    const { plan } = await planOf(db, me.userId!);
    if (n >= INTERESTS_PER_DAY[plan]) return c.json({ error: 'daily_limit', plan, limit: INTERESTS_PER_DAY[plan] }, 429);

    const inserted = await db
      .insert(interest)
      .values({ id: crypto.randomUUID(), fromProfileId: me.id, toProfileId: profileId, note: note || null })
      .onConflictDoNothing()
      .returning({ id: interest.id });
    if (!inserted.length) return c.json({ error: 'already_sent' }, 409);
    return c.json({ id: inserted[0].id, status: 'pending' }, 201);
  });

  for (const [action, status] of [
    ['accept', 'accepted'],
    ['decline', 'declined'],
  ] as const) {
    app.post(`/:id/${action}`, async (c) => {
      const me = c.get('me').id;
      const [row] = await db
        .update(interest)
        .set({ status, respondedAt: new Date() })
        .where(and(eq(interest.id, c.req.param('id')), eq(interest.toProfileId, me), eq(interest.status, 'pending')))
        .returning();
      if (!row) return c.json({ error: 'not_found' }, 404);
      if (status === 'declined') return c.json({ status });
      return c.json({ status, conversationId: await openConversation(db, row.fromProfileId, me) });
    });
  }

  return app;
}

// Chats between two profiles that accepted each other.
export function chatRoutes(db: Db) {
  const app = new Hono<Env>();
  app.use('*', liveViewer(db));

  const blockedWith = async (me: string, other: string) =>
    (await db.select({ id: profile.id }).from(profile).where(and(eq(profile.id, other), notBlocked(me)))).length === 0;

  const myConversation = async (me: string, id: string) =>
    (await db.select().from(conversation).where(and(eq(conversation.id, id), mine(me))))[0];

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
      messages: rows.reverse().map((m) => ({ id: m.id, body: m.body, createdAt: m.createdAt, mine: m.senderProfileId === me, flags: scamFlags(m.body) })),
    });
  });

  app.post('/:id/messages', async (c) => {
    const me = c.get('me').id;
    const convo = await myConversation(me, c.req.param('id'));
    if (!convo) return c.json({ error: 'not_found' }, 404);
    const parsed = messageInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid', issues: parsed.error.issues }, 400);
    const [other] = await db.select({ status: profile.status }).from(profile).where(eq(profile.id, otherOf(convo, me)));
    if (other?.status !== 'live' || (await blockedWith(me, otherOf(convo, me)))) return c.json({ error: 'unavailable' }, 409);
    const [m] = await db
      .insert(message)
      .values({ id: crypto.randomUUID(), conversationId: convo.id, senderProfileId: me, body: parsed.data.body })
      .returning();
    return c.json({ id: m.id, body: m.body, createdAt: m.createdAt, mine: true, flags: scamFlags(m.body) }, 201);
  });

  return app;
}
