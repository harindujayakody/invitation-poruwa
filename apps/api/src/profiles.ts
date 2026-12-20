import { CONSENT_VERSION, familyProfileInput, hasFeature, profileInput, type ProfileInput } from '@suba/shared';
import { z } from 'zod';
import { and, desc, eq, gte, isNull } from 'drizzle-orm';
import { Hono, type Context, type Next } from 'hono';

import { planOf } from './billing';
import type { Db } from './db';
import { consent, moderationItem, profile, profilePrompt } from './db/schema';
import { kycStatus } from './moderation';

type Me = { id: string; phoneNumber?: string | null };
type Env = { Variables: { user: Me | null } };

const HOUR = 3_600_000;
const WEEK = 7 * 24 * HOUR;

function fields(input: ProfileInput) {
  const { prompts: _prompts, ...rest } = input;
  return rest;
}

export function profileRoutes(db: Db) {
  const app = new Hono<Env>();

  async function withPrompts(row: typeof profile.$inferSelect) {
    const prompts = await db
      .select({ prompt: profilePrompt.prompt, answer: profilePrompt.answer })
      .from(profilePrompt)
      .where(eq(profilePrompt.profileId, row.id));
    return { ...row, prompts };
  }

  async function savePrompts(profileId: string, prompts: ProfileInput['prompts']) {
    await db.delete(profilePrompt).where(eq(profilePrompt.profileId, profileId));
    if (prompts.length) await db.insert(profilePrompt).values(prompts.map((p) => ({ profileId, ...p })));
  }

  app.use('*', async (c, next) => {
    if (!c.get('user')) return c.json({ error: 'unauthorized' }, 401);
    await next();
  });

  // My own profile, plus a profile a family member made for my number that waits for me to confirm it.
  // Profiles hold religion and other sensitive data, so writing one needs the member's recorded consent.
  const needsConsent = async (c: Context<Env>, next: Next) => {
    const [agreed] = await db.select().from(consent).where(eq(consent.userId, c.get('user')!.id));
    if (agreed?.version !== CONSENT_VERSION) return c.json({ error: 'consent_required' }, 409);
    await next();
  };
  app.put('/me', needsConsent);
  app.post('/managed', needsConsent);
  app.put('/managed/:id', needsConsent);
  app.post('/pending/:id/confirm', needsConsent);

  app.get('/me', async (c) => {
    const me = c.get('user')!;
    const [own] = await db.select().from(profile).where(eq(profile.userId, me.id));
    const [pending] = me.phoneNumber
      ? await db
          .select()
          .from(profile)
          .where(and(eq(profile.subjectPhone, me.phoneNumber), isNull(profile.userId)))
      : [];
    // The last moderator decision, so a member sees why a profile came back to draft.
    const [review] = own
      ? await db
          .select({ decision: moderationItem.decision, reason: moderationItem.reason, at: moderationItem.createdAt })
          .from(moderationItem)
          .where(eq(moderationItem.profileId, own.id))
          .orderBy(desc(moderationItem.createdAt))
          .limit(1)
      : [];
    return c.json({
      profile: own ? await withPrompts(own) : null,
      pending: pending ? await withPrompts(pending) : null,
      review: review ?? null,
      kyc: await kycStatus(db, me.id),
    });
  });

  // Create or update my own profile.
  app.put('/me', async (c) => {
    const me = c.get('user')!;
    const parsed = profileInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid', issues: parsed.error.issues }, 400);
    if (!me.phoneNumber) return c.json({ error: 'phone_required' }, 400);

    const [own] = await db.select().from(profile).where(eq(profile.userId, me.id));
    let id = own?.id;
    if (own) {
      // An edit to a reviewed profile goes back to review.
      const status = own.status === 'live' || own.status === 'in_review' ? 'in_review' : own.status;
      await db.update(profile).set({ ...fields(parsed.data), status, updatedAt: new Date() }).where(eq(profile.id, own.id));
    } else {
      const [taken] = await db.select({ id: profile.id }).from(profile).where(eq(profile.subjectPhone, me.phoneNumber));
      if (taken) return c.json({ error: 'pending_family_profile' }, 409);
      id = crypto.randomUUID();
      await db.insert(profile).values({
        id,
        userId: me.id,
        createdBy: me.id,
        subjectPhone: me.phoneNumber,
        confirmedAt: new Date(),
        ...fields(parsed.data),
      });
    }
    await savePrompts(id!, parsed.data.prompts);
    const [row] = await db.select().from(profile).where(eq(profile.id, id!));
    return c.json(await withPrompts(row), own ? 200 : 201);
  });

  // Send my confirmed profile for human review.
  app.post('/me/submit', async (c) => {
    const me = c.get('user')!;
    const [own] = await db.select().from(profile).where(eq(profile.userId, me.id));
    if (!own) return c.json({ error: 'not_found' }, 404);
    if (own.status !== 'draft') return c.json({ error: 'already_submitted' }, 409);
    await db.update(profile).set({ status: 'in_review', updatedAt: new Date() }).where(eq(profile.id, own.id));
    return c.json({ status: 'in_review' });
  });

  // Hide my live profile from everyone for a while. Chats and interests wait.
  app.post('/me/pause', async (c) => {
    const [row] = await db
      .update(profile)
      .set({ status: 'paused' })
      .where(and(eq(profile.userId, c.get('user')!.id), eq(profile.status, 'live')))
      .returning({ id: profile.id });
    if (!row) return c.json({ error: 'not_live' }, 409);
    return c.json({ status: 'paused' });
  });

  // Back to live, unless I edited the profile after its last approval: then it goes back to review.
  app.post('/me/resume', async (c) => {
    const [own] = await db.select().from(profile).where(and(eq(profile.userId, c.get('user')!.id), eq(profile.status, 'paused')));
    if (!own) return c.json({ error: 'not_paused' }, 409);
    const [approved] = await db
      .select({ at: moderationItem.createdAt })
      .from(moderationItem)
      .where(and(eq(moderationItem.profileId, own.id), eq(moderationItem.decision, 'approved'), gte(moderationItem.createdAt, own.updatedAt)))
      .limit(1);
    const status = approved ? 'live' : 'in_review';
    await db.update(profile).set({ status }).where(eq(profile.id, own.id));
    return c.json({ status });
  });

  // Platinum: hide my profile from search and matches, except from people I sent an interest to.
  app.post('/me/incognito', async (c) => {
    const me = c.get('user')!;
    const parsed = z.object({ on: z.boolean() }).safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid' }, 400);
    if (parsed.data.on && !hasFeature((await planOf(db, me.id)).plan, 'incognito')) return c.json({ error: 'plan_required', feature: 'incognito' }, 402);
    const [row] = await db.update(profile).set({ incognito: parsed.data.on }).where(eq(profile.userId, me.id)).returning({ id: profile.id });
    if (!row) return c.json({ error: 'not_found' }, 404);
    return c.json({ incognito: parsed.data.on });
  });

  // Platinum: show my live profile first in search for an hour, once a week.
  app.post('/me/boost', async (c) => {
    const me = c.get('user')!;
    if (!hasFeature((await planOf(db, me.id)).plan, 'boost')) return c.json({ error: 'plan_required', feature: 'boost' }, 402);
    const [own] = await db.select().from(profile).where(eq(profile.userId, me.id));
    if (own?.status !== 'live') return c.json({ error: 'not_live' }, 409);
    const now = Date.now();
    if (own.boostedUntil && +own.boostedUntil > now - WEEK + HOUR) return c.json({ error: 'boost_used', boostedUntil: own.boostedUntil }, 409);
    const boostedUntil = new Date(now + HOUR);
    await db.update(profile).set({ boostedUntil }).where(eq(profile.id, own.id));
    return c.json({ boostedUntil });
  });

  // Confirm a profile a family member made for my number. It becomes mine; it stays a draft until I submit it.
  app.post('/pending/:id/confirm', async (c) => {
    const me = c.get('user')!;
    const [own] = await db.select({ id: profile.id }).from(profile).where(eq(profile.userId, me.id));
    if (own) return c.json({ error: 'already_has_profile' }, 409);
    const updated = await db
      .update(profile)
      .set({ userId: me.id, confirmedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(profile.id, c.req.param('id')), eq(profile.subjectPhone, me.phoneNumber ?? ''), isNull(profile.userId)))
      .returning({ id: profile.id });
    if (!updated.length) return c.json({ error: 'not_found' }, 404);
    return c.json({ confirmed: true });
  });

  // Turn down a profile a family member made for my number. It is deleted.
  app.post('/pending/:id/decline', async (c) => {
    const me = c.get('user')!;
    const deleted = await db
      .delete(profile)
      .where(and(eq(profile.id, c.req.param('id')), eq(profile.subjectPhone, me.phoneNumber ?? ''), isNull(profile.userId)))
      .returning({ id: profile.id });
    if (!deleted.length) return c.json({ error: 'not_found' }, 404);
    return c.json({ declined: true });
  });

  // Profiles I made for family members.
  app.get('/managed', async (c) => {
    const me = c.get('user')!;
    const rows = await db.select().from(profile).where(eq(profile.createdBy, me.id));
    const others = rows.filter((r) => r.userId !== me.id);
    return c.json(await Promise.all(others.map(withPrompts)));
  });

  app.post('/managed', async (c) => {
    const me = c.get('user')!;
    const parsed = familyProfileInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid', issues: parsed.error.issues }, 400);
    const { subjectPhone, ...input } = parsed.data;
    if (subjectPhone === me.phoneNumber) return c.json({ error: 'use_own_profile' }, 400);
    const [taken] = await db.select({ id: profile.id }).from(profile).where(eq(profile.subjectPhone, subjectPhone));
    if (taken) return c.json({ error: 'phone_has_profile' }, 409);
    const id = crypto.randomUUID();
    await db.insert(profile).values({ id, userId: null, createdBy: me.id, subjectPhone, ...fields(input) });
    await savePrompts(id, input.prompts);
    const [row] = await db.select().from(profile).where(eq(profile.id, id));
    return c.json(await withPrompts(row), 201);
  });

  // A family member can keep editing a profile they made; the person sees the edits and can change them too.
  app.put('/managed/:id', async (c) => {
    const me = c.get('user')!;
    const parsed = profileInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid', issues: parsed.error.issues }, 400);
    const [row] = await db
      .select()
      .from(profile)
      .where(and(eq(profile.id, c.req.param('id')), eq(profile.createdBy, me.id)));
    if (!row || row.userId === me.id) return c.json({ error: 'not_found' }, 404);
    const status = row.status === 'live' || row.status === 'in_review' ? 'in_review' : row.status;
    await db.update(profile).set({ ...fields(parsed.data), status, updatedAt: new Date() }).where(eq(profile.id, row.id));
    await savePrompts(row.id, parsed.data.prompts);
    const [updated] = await db.select().from(profile).where(eq(profile.id, row.id));
    return c.json(await withPrompts(updated));
  });

  return app;
}
