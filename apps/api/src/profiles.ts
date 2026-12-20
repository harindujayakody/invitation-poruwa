import { CONSENT_VERSION, profileInput, type ProfileInput } from '@suba/shared';
import { and, desc, eq, gte } from 'drizzle-orm';
import { Hono, type Context, type Next } from 'hono';

import type { Db } from './db';
import { consent, moderationItem, profile, profilePrompt } from './db/schema';
import { kycStatus } from './moderation';

type Me = { id: string; phoneNumber?: string | null };
type Env = { Variables: { user: Me | null } };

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

  // Profiles hold religion and other sensitive data, so writing one needs the member's recorded consent.
  const needsConsent = async (c: Context<Env>, next: Next) => {
    const [agreed] = await db.select().from(consent).where(eq(consent.userId, c.get('user')!.id));
    if (agreed?.version !== CONSENT_VERSION) return c.json({ error: 'consent_required' }, 409);
    await next();
  };
  app.put('/me', needsConsent);

  app.get('/me', async (c) => {
    const me = c.get('user')!;
    const [own] = await db.select().from(profile).where(eq(profile.userId, me.id));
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
      review: review ?? null,
      kyc: await kycStatus(db, me.id),
    });
  });

  // Create or update my own profile.
  app.put('/me', async (c) => {
    const me = c.get('user')!;
    const parsed = profileInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid', issues: parsed.error.issues }, 400);

    const [own] = await db.select().from(profile).where(eq(profile.userId, me.id));
    let id = own?.id;
    if (own) {
      // An edit to a reviewed profile goes back to review.
      const status = own.status === 'live' || own.status === 'in_review' ? 'in_review' : own.status;
      await db.update(profile).set({ ...fields(parsed.data), status, updatedAt: new Date() }).where(eq(profile.id, own.id));
    } else {
      id = crypto.randomUUID();
      await db.insert(profile).values({ id, userId: me.id, ...fields(parsed.data) });
    }
    await savePrompts(id!, parsed.data.prompts);
    const [row] = await db.select().from(profile).where(eq(profile.id, id!));
    return c.json(await withPrompts(row), own ? 200 : 201);
  });

  // Send my profile for human review.
  app.post('/me/submit', async (c) => {
    const me = c.get('user')!;
    const [own] = await db.select().from(profile).where(eq(profile.userId, me.id));
    if (!own) return c.json({ error: 'not_found' }, 404);
    if (own.status !== 'draft') return c.json({ error: 'already_submitted' }, 409);
    await db.update(profile).set({ status: 'in_review', updatedAt: new Date() }).where(eq(profile.id, own.id));
    return c.json({ status: 'in_review' });
  });

  // Hide my live profile from everyone for a while. Chats wait.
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

  return app;
}
