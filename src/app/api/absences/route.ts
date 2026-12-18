import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { canManagePonyPlan } from '@/lib/roles';
import { recordActivity } from '@/lib/activity';
import { notifyPlannersOfShiftAbsence } from '@/lib/notifications';
import { publishRealtimeEvent } from '@/lib/realtime';
import { sendWebPushToUsers } from '@/lib/web-push';
import { formatYmdShortDe, USER_ABSENCE_REASON_LABELS } from '@/lib/pony';
import { formatDateYmd } from '@/lib/shifts';
import { UserAbsenceRecord } from '@/types';

export const dynamic = 'force-dynamic';

const createAbsenceSchema = z.object({
  userId: z.string().optional(),
  reason: z.enum(['krankheit', 'urlaub', 'sonstiges']).default('krankheit'),
  note: z.string().max(300).optional().default(''),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Startdatum im Format JJJJ-MM-TT erforderlich'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enddatum im Format JJJJ-MM-TT erforderlich'),
  markPonyDutiesAbsent: z.boolean().optional().default(true),
  notifyChat: z.boolean().optional().default(true),
});

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const includePast = searchParams.get('includePast') === '1';
    const todayStr = formatDateYmd(new Date());

    const { userAbsences } = await getCollections();
    const filter = includePast ? {} : { endDate: { $gte: todayStr } };
    const list = await userAbsences
      .find(filter)
      .sort({ startDate: 1, endDate: 1, createdAt: -1 })
      .limit(500)
      .toArray();

    return NextResponse.json(
      { absences: list, today: todayStr },
      { headers: { 'Cache-Control': 'no-store, must-revalidate' } }
    );
  } catch (err) {
    console.error('GET /api/absences error:', err);
    return NextResponse.json(
      { error: 'Abwesenheitsliste konnte nicht geladen werden.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();
    const parsed = createAbsenceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Abwesenheitsdaten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (d.endDate < d.startDate) {
      return NextResponse.json(
        { error: 'Das Enddatum darf nicht vor dem Startdatum liegen.' },
        { status: 400 }
      );
    }

    const isManager = canManagePonyPlan(user.role);
    const targetUserId = d.userId && d.userId.trim() ? d.userId.trim() : user._id;

    if (!isManager && targetUserId !== user._id) {
      return NextResponse.json(
        { error: 'Du kannst nur dich selbst abwesend melden.' },
        { status: 403 }
      );
    }

    const { userAbsences, ponyAssignments, shifts, users, channels, messages } = await getCollections();
    const targetUser = await users.findOne({ _id: targetUserId, active: true });
    if (!targetUser) {
      return NextResponse.json({ error: 'Benutzer nicht gefunden.' }, { status: 404 });
    }

    const now = new Date().toISOString();
    const targetDisplayName = targetUser.profile.displayName || targetUser.username;
    const actorDisplayName = user.profile.displayName || user.username;

    const doc: UserAbsenceRecord = {
      _id: crypto.randomUUID(),
      userId: targetUser._id,
      userDisplayName: targetDisplayName,
      username: targetUser.username,
      reason: d.reason,
      note: d.note.trim(),
      startDate: d.startDate,
      endDate: d.endDate,
      createdBy: user._id,
      createdByName: actorDisplayName,
      createdAt: now,
      updatedAt: now,
    };

    await userAbsences.insertOne(doc);

    // Bestehende Pony-Einteilungen im angegebenen Zeitraum automatisch als abwesend markieren (Ersatz gesucht!)
    let affectedPonyCount = 0;
    if (d.markPonyDutiesAbsent) {
      const res = await ponyAssignments.updateMany(
        {
          userId: targetUser._id,
          date: { $gte: d.startDate, $lte: d.endDate },
          isAbsent: { $ne: true },
        },
        {
          $set: {
            isAbsent: true,
            absenceReason: d.reason,
            absenceNote: d.note.trim() || null,
            absentAt: now,
            replacementUserId: null,
            replacementUserDisplayName: null,
            replacementUsername: null,
            replacedAt: null,
            updatedAt: now,
          },
        }
      );
      affectedPonyCount = res.modifiedCount || 0;
    }

    const periodLabel =
      d.startDate === d.endDate
        ? `am ${formatYmdShortDe(d.startDate)}`
        : `vom ${formatYmdShortDe(d.startDate)} bis ${formatYmdShortDe(d.endDate)}`;
    const reasonLabel = USER_ABSENCE_REASON_LABELS[d.reason];

    await recordActivity({
      action: 'absence_created',
      actor: user,
      targetUserId: targetUser._id,
      targetUsername: targetUser.username,
      details: `Abwesenheit eingetragen: ${targetDisplayName} (${reasonLabel}) ${periodLabel}.`,
    });

    if (d.notifyChat) {
      try {
        const generalChannel = await channels.findOne({ isPublic: true });
        if (generalChannel) {
          const extraPony =
            affectedPonyCount > 0
              ? ` (${affectedPonyCount} Pony-Einteilung${affectedPonyCount > 1 ? 'en' : ''} sucht jetzt Ersatz im Pony-Plan!)`
              : '';
          const notePart = d.note.trim() ? ` — Hinweis: „${d.note.trim()}“` : '';
          await messages.insertOne({
            _id: crypto.randomUUID(),
            channelId: generalChannel._id,
            senderId: user._id,
            senderUsername: user.username,
            senderDisplayName: actorDisplayName,
            senderAvatarUrl: user.profile.avatarUrl || null,
            content: `🚫 Abwesenheit (${reasonLabel}): **${targetDisplayName}** ist ${periodLabel} nicht verfuegbar${notePart}.${extraPony}`,
            createdAt: now,
          });
        }
      } catch {
        // Optionaler Chat-Post
      }
    }

    // Betroffene Event-Schichten im Zeitraum pruefen & Leitung benachrichtigen (Vertretungsplatz wird automatisch frei)
    const affectedShifts = await shifts
      .find({
        assigneeIds: targetUser._id,
        date: { $gte: d.startDate, $lte: d.endDate },
      })
      .toArray();
    for (const s of affectedShifts) {
      const slotLabels = (s.roleSlots || [])
        .filter((sl) => (sl.assigneeIds || []).includes(targetUser._id))
        .map((sl) => sl.label);
      await notifyPlannersOfShiftAbsence({
        shift: s,
        absentUser: targetUser,
        reason: d.reason,
        slotLabel: slotLabels.length > 0 ? slotLabels.join(', ') : null,
        note: d.note,
      });
    }

    publishRealtimeEvent({ topic: 'absences', action: 'created', actorId: user._id });
    publishRealtimeEvent({ topic: 'pony', action: 'absence', actorId: user._id });
    publishRealtimeEvent({ topic: 'shifts', action: 'absence', actorId: user._id });
    if (d.notifyChat) {
      publishRealtimeEvent({ topic: 'chat', action: 'absence_notice', actorId: user._id });
      publishRealtimeEvent({ topic: 'notifications', action: 'chat_unread', actorId: user._id });
      void (async () => {
        try {
          const allOtherUsers = await users
            .find({ _id: { $ne: user._id }, active: true }, { projection: { _id: 1 } })
            .toArray();
          const extraPony =
            affectedPonyCount > 0
              ? ` (${affectedPonyCount} Pony-Dienst${affectedPonyCount > 1 ? 'e' : ''} sucht Ersatz!)`
              : '';
          await sendWebPushToUsers(
            allOtherUsers.map((u) => u._id),
            {
              title: `Abwesenheit (${reasonLabel}): ${targetDisplayName}`,
              body: `${targetDisplayName} ist ${periodLabel} abwesend${extraPony}`,
              tag: `hr-absence-${doc._id}`,
              urgency: affectedPonyCount > 0 ? 'high' : 'normal',
              data: { targetModule: affectedPonyCount > 0 ? 'pony' : 'chat' },
            }
          );
        } catch {
          // ignorieren
        }
      })();
    }

    return NextResponse.json(
      { absence: doc, affectedPonyCount, affectedShiftCount: affectedShifts.length },
      { status: 201 }
    );
  } catch (err) {
    console.error('POST /api/absences error:', err);
    return NextResponse.json(
      { error: 'Abwesenheit konnte nicht gespeichert werden.' },
      { status: 500 }
    );
  }
}
