import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { recordActivity } from '@/lib/activity';
import { createNotifications } from '@/lib/notifications';
import { publishRealtimeEvent } from '@/lib/realtime';
import { formatMuteUntilDe } from '@/lib/chat-moderation';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { ChatWarningRecord } from '@/types';

export const dynamic = 'force-dynamic';

const moderationSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('mute'),
    targetUserId: z.string().min(1),
    /** 0 = dauerhaft, sonst Minuten (z. B. 15, 60, 1440, 10080) */
    durationMinutes: z.number().int().min(0).max(525600).default(0),
    reason: z.string().max(300).optional().default(''),
  }),
  z.object({
    action: z.literal('unmute'),
    targetUserId: z.string().min(1),
  }),
  z.object({
    action: z.literal('warn'),
    targetUserId: z.string().min(1),
    reason: z.string().trim().min(2, 'Bitte einen kurzen Grund für die Verwarnung angeben.').max(350),
  }),
  z.object({
    action: z.literal('clear_warning'),
    targetUserId: z.string().min(1),
    warningId: z.string().optional(),
  }),
  z.object({
    action: z.literal('acknowledge_warnings'),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();
    const parsed = moderationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungültige Moderationsdaten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const { users } = await getCollections();
    const now = new Date().toISOString();
    const actorName = user.profile.displayName || user.username;

    // 1. Benutzer quittiert eigene Verwarnungen
    if (d.action === 'acknowledge_warnings') {
      const existingWarnings = Array.isArray(user.chatWarnings) ? user.chatWarnings : [];
      const nextWarnings = existingWarnings.map((w) =>
        w.acknowledgedAt ? w : { ...w, acknowledgedAt: now }
      );
      await users.updateOne(
        { _id: user._id },
        { $set: { chatWarnings: nextWarnings, updatedAt: now } }
      );
      publishRealtimeEvent({
        topic: 'chat',
        action: 'moderation_updated',
        actorId: user._id,
        targetUserIds: [user._id],
      });
      return NextResponse.json({ ok: true, chatWarnings: nextWarnings });
    }

    const eff = await getEffectivePermissionsForUser(user);
    if (!eff.capabilities.canModerateChat) {
      return NextResponse.json(
        { error: 'Deine Rolle hat keine Chat-Moderationsrechte.' },
        { status: 403 }
      );
    }

    const target = await users.findOne({ _id: d.targetUserId });
    if (!target) {
      return NextResponse.json({ error: 'Benutzer nicht gefunden.' }, { status: 404 });
    }
    const targetName = target.profile.displayName || target.username;

    if (target.role === 'admin' || (!eff.isDeveloperAdmin && !eff.canTargetUser(target.role, target._id))) {
      return NextResponse.json(
        { error: 'Entwickler-Administratoren oder gleich-/höhergestellte Rollen können nicht moderiert werden.' },
        { status: 403 }
      );
    }

    // 2. STUMMSCHALTEN (MUTE)
    if (d.action === 'mute') {
      const mutedUntil =
        d.durationMinutes > 0
          ? new Date(Date.now() + d.durationMinutes * 60_000).toISOString()
          : null;
      const reasonClean = d.reason.trim() || null;

      await users.updateOne(
        { _id: target._id },
        {
          $set: {
            chatMuted: true,
            chatMutedUntil: mutedUntil,
            chatMuteReason: reasonClean,
            chatMutedBy: user._id,
            chatMutedByName: actorName,
            chatMutedAt: now,
            updatedAt: now,
          },
        }
      );

      const untilLabel = formatMuteUntilDe(mutedUntil);
      await recordActivity({
        action: 'chat_user_muted',
        actor: user,
        targetUserId: target._id,
        targetUsername: target.username,
        details: `${targetName} im Chat stummgeschaltet (${untilLabel})${reasonClean ? ` — Grund: „${reasonClean}“` : ''}.`,
      });

      await createNotifications([
        {
          userId: target._id,
          type: 'chat_moderation',
          title: 'Du wurdest im Chat stummgeschaltet',
          body: `${actorName} hat deine Schreibrechte im Chat ${untilLabel} gesperrt.${reasonClean ? ` Grund: „${reasonClean}“` : ''}`,
          targetModule: 'chat',
          actorName,
        },
      ]);

      publishRealtimeEvent({ topic: 'chat', action: 'moderation_updated', actorId: user._id });
      return NextResponse.json({
        ok: true,
        chatMuted: true,
        chatMutedUntil: mutedUntil,
        chatMuteReason: reasonClean,
      });
    }

    // 3. STUMMSCHALTUNG AUFHEBEN (UNMUTE)
    if (d.action === 'unmute') {
      await users.updateOne(
        { _id: target._id },
        {
          $set: {
            chatMuted: false,
            chatMutedUntil: null,
            chatMuteReason: null,
            chatMutedBy: null,
            chatMutedByName: null,
            chatMutedAt: null,
            updatedAt: now,
          },
        }
      );

      await recordActivity({
        action: 'chat_user_unmuted',
        actor: user,
        targetUserId: target._id,
        targetUsername: target.username,
        details: `Chat-Stummschaltung für ${targetName} aufgehoben.`,
      });

      await createNotifications([
        {
          userId: target._id,
          type: 'chat_moderation',
          title: 'Chat-Stummschaltung aufgehoben',
          body: `${actorName} hat deine Schreibrechte im Chat wieder freigegeben.`,
          targetModule: 'chat',
          actorName,
        },
      ]);

      publishRealtimeEvent({ topic: 'chat', action: 'moderation_updated', actorId: user._id });
      return NextResponse.json({ ok: true, chatMuted: false });
    }

    // 4. VERWARNEN (WARN)
    if (d.action === 'warn') {
      const warning: ChatWarningRecord = {
        id: crypto.randomUUID(),
        reason: d.reason.trim(),
        issuedBy: user._id,
        issuedByName: actorName,
        createdAt: now,
        acknowledgedAt: null,
      };
      const prevWarnings = Array.isArray(target.chatWarnings) ? target.chatWarnings : [];
      const nextWarnings = [warning, ...prevWarnings].slice(0, 30);

      await users.updateOne(
        { _id: target._id },
        { $set: { chatWarnings: nextWarnings, updatedAt: now } }
      );

      await recordActivity({
        action: 'chat_user_warned',
        actor: user,
        targetUserId: target._id,
        targetUsername: target.username,
        details: `${targetName} im Chat verwarnt: „${warning.reason}“ (Verwarnung #${nextWarnings.length}).`,
      });

      await createNotifications([
        {
          userId: target._id,
          type: 'chat_moderation',
          title: `Verwarnung im Team-Chat (#${nextWarnings.length})`,
          body: `${actorName} hat dich verwarnt: „${warning.reason}“`,
          targetModule: 'chat',
          actorName,
        },
      ]);

      publishRealtimeEvent({ topic: 'chat', action: 'moderation_updated', actorId: user._id });
      return NextResponse.json({ ok: true, warning, chatWarnings: nextWarnings });
    }

    // 5. VERWARNUNG ENTFERNEN (CLEAR_WARNING)
    if (d.action === 'clear_warning') {
      const prevWarnings = Array.isArray(target.chatWarnings) ? target.chatWarnings : [];
      const nextWarnings = d.warningId
        ? prevWarnings.filter((w) => w.id !== d.warningId)
        : [];
      await users.updateOne(
        { _id: target._id },
        { $set: { chatWarnings: nextWarnings, updatedAt: now } }
      );
      publishRealtimeEvent({ topic: 'chat', action: 'moderation_updated', actorId: user._id });
      return NextResponse.json({ ok: true, chatWarnings: nextWarnings });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('POST /api/chat/moderation error:', err);
    return NextResponse.json(
      { error: 'Moderationsaktion konnte nicht ausgeführt werden.' },
      { status: 500 }
    );
  }
}
