import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { canUserManageShiftsEffective } from '@/lib/role-manager';
import { recordActivity } from '@/lib/activity';
import { computeDurationMinutes, normalizeHexColor } from '@/lib/shifts';
import { formatYmdShortDe, USER_ABSENCE_REASON_LABELS } from '@/lib/pony';
import { notifyParentsDirectChat } from '@/lib/parent-notify';
import { ShiftRoleSlot } from '@/types';

export const dynamic = 'force-dynamic';

const roleSlotSchema = z.object({
  id: z.string().min(1).max(80).optional(),
  label: z.string().min(1).max(60),
  maxHelpers: z.number().int().min(0).max(50).optional().default(1),
  assigneeIds: z.array(z.string()).optional().default([]),
});

const patchShiftSchema = z.object({
  action: z.enum(['update', 'join', 'leave']).optional().default('update'),
  slotId: z.string().nullable().optional(),
  eventId: z.string().nullable().optional(),
  eventTitle: z.string().max(140).nullable().optional(),
  areaId: z.string().nullable().optional(),
  areaName: z.string().max(80).nullable().optional(),
  maxHelpers: z.number().int().min(0).max(100).optional(),
  roleSlots: z.array(roleSlotSchema).max(40).optional(),
  title: z.string().min(1).max(140).optional(),
  shiftType: z.enum(['frueh', 'spaet', 'nacht', 'ganztag', 'event', 'bereitschaft', 'custom']).optional(),
  categoryId: z.string().nullable().optional(),
  categoryName: z.string().max(80).nullable().optional(),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  description: z.string().max(3000).optional(),
  location: z.string().max(160).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  columnSlot: z.union([z.literal(0), z.literal(1)]).optional(),
  assigneeIds: z.array(z.string()).optional(),
  pendingAssigneeIds: z.array(z.string()).optional(),
  color: z.enum(['blue', 'emerald', 'amber', 'rose', 'violet', 'slate']).optional(),
  scope: z.enum(['single', 'series']).optional().default('single'),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const { id } = await context.params;
    const { shifts, shiftCategories, userAbsences } = await getCollections();
    const existing = await shifts.findOne({ _id: id });
    if (!existing) return NextResponse.json({ error: 'Schicht nicht gefunden' }, { status: 404 });

    const body = await req.json();
    const parsed = patchShiftSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Aenderung' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const now = new Date().toISOString();
    const existingSlots = Array.isArray(existing.roleSlots) ? existing.roleSlots : [];

    // 1. SELBST-BEITRITT EINES BENUTZERS IN EINE SCHICHT ODER EINEN POSTEN (fuer alle Benutzer erlaubt!)
    if (d.action === 'join') {
      const absOnDay = await userAbsences.findOne({
        userId: user._id,
        startDate: { $lte: existing.date },
        endDate: { $gte: existing.date },
      });
      if (absOnDay) {
        return NextResponse.json(
          {
            error: `Du bist vom ${formatYmdShortDe(absOnDay.startDate)} bis ${formatYmdShortDe(absOnDay.endDate)} (${USER_ABSENCE_REASON_LABELS[absOnDay.reason]}) abwesend gemeldet und kannst keiner Schicht beitreten.`,
          },
          { status: 409 }
        );
      }

      // Bewusst KEINE Zeitueberschneidungs-Sperre: Helfer duerfen z. B. zusaetzlich als Springer eingetragen sein.
      const isChild =
        (Boolean(user.isChild) || (user.parentUserIds || []).length > 0) &&
        !(await canUserManageShiftsEffective(user));

      let chosenSlotLabel: string | null = null;
      let nextAssignees: string[];
      let nextRoleSlots: ShiftRoleSlot[] | undefined;

      if (existingSlots.length > 0) {
        if (!d.slotId) {
          return NextResponse.json(
            { error: 'Bitte waehle zuerst einen konkreten Posten / ein Pony aus.' },
            { status: 400 }
          );
        }
        const targetSlot = existingSlots.find((sl) => sl.id === d.slotId);
        if (!targetSlot) {
          return NextResponse.json({ error: 'Ausgewaehlter Posten nicht gefunden.' }, { status: 404 });
        }
        const alreadyInSlot = (targetSlot.assigneeIds || []).includes(user._id);
        const slotMax = typeof targetSlot.maxHelpers === 'number' ? targetSlot.maxHelpers : 1;
        if (!alreadyInSlot && slotMax > 0 && (targetSlot.assigneeIds || []).length >= slotMax) {
          return NextResponse.json(
            { error: `Der Posten „${targetSlot.label}“ ist bereits voll besetzt (${slotMax}/${slotMax}).` },
            { status: 409 }
          );
        }
        chosenSlotLabel = targetSlot.label;
        nextRoleSlots = existingSlots.map((sl) =>
          sl.id === targetSlot.id
            ? { ...sl, assigneeIds: Array.from(new Set([...(sl.assigneeIds || []), user._id])) }
            : sl
        );
        nextAssignees = Array.from(new Set(nextRoleSlots.flatMap((sl) => sl.assigneeIds || [])));
      } else {
        const alreadyJoined = (existing.assigneeIds || []).includes(user._id);
        const maxH = typeof existing.maxHelpers === 'number' ? existing.maxHelpers : 0;
        if (!alreadyJoined && maxH > 0 && (existing.assigneeIds || []).length >= maxH) {
          return NextResponse.json(
            { error: `Diese Schicht ist bereits voll besetzt (${maxH}/${maxH} Plaetze).` },
            { status: 409 }
          );
        }
        nextAssignees = Array.from(new Set([...(existing.assigneeIds || []), user._id]));
      }

      const nextPending = isChild
        ? Array.from(new Set([...(existing.pendingAssigneeIds || []), user._id]))
        : (existing.pendingAssigneeIds || []).filter((uid) => uid !== user._id);

      const setPayload: Record<string, unknown> = {
        assigneeIds: nextAssignees,
        pendingAssigneeIds: nextPending,
        updatedAt: now,
      };
      if (nextRoleSlots) setPayload.roleSlots = nextRoleSlots;

      await shifts.updateOne({ _id: existing._id }, { $set: setPayload });

      const slotSuffix = chosenSlotLabel ? ` (${chosenSlotLabel})` : '';
      await recordActivity({
        action: 'shift_joined',
        actor: user,
        details: isChild
          ? `${user.profile.displayName || user.username} ist der Schicht „${existing.title}${slotSuffix}“ (${existing.date}) als Geistereintrag beigetreten (wartet auf Eltern-Bestaetigung).`
          : `${user.profile.displayName || user.username} ist der Schicht „${existing.title}${slotSuffix}“ (${existing.date}, ${existing.startTime}–${existing.endTime}) beigetreten.`,
      });

      if (isChild) {
        const ctxLabel = existing.eventTitle
          ? `${existing.eventTitle} (${existing.areaName || existing.title}${chosenSlotLabel ? ` • ${chosenSlotLabel}` : ''})`
          : `${existing.title}${slotSuffix}`;
        await notifyParentsDirectChat({
          child: user,
          text:
            `👻 Eltern-Bestaetigung im Eventplaner erforderlich: **${user.profile.displayName || user.username}** moechte am ${formatYmdShortDe(existing.date)} (${existing.startTime}–${existing.endTime} Uhr) die Schicht **„${ctxLabel}“** uebernehmen. Bitte oben in der Cloud bestaetigen, aendern, uebernehmen oder loeschen.`,
        });
      }

      const updated = await shifts.findOne({ _id: existing._id });
      return NextResponse.json(
        { shift: updated, pendingParent: isChild, slotLabel: chosenSlotLabel },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // 2. SELBST-AUSTRAGEN AUS EINER SCHICHT ODER EINEM POSTEN
    if (d.action === 'leave') {
      let nextAssignees: string[];
      let nextRoleSlots: ShiftRoleSlot[] | undefined;
      let leftSlotLabel: string | null = null;

      if (existingSlots.length > 0) {
        if (d.slotId) {
          const targetSlot = existingSlots.find((sl) => sl.id === d.slotId);
          leftSlotLabel = targetSlot?.label || null;
          nextRoleSlots = existingSlots.map((sl) =>
            sl.id === d.slotId
              ? { ...sl, assigneeIds: (sl.assigneeIds || []).filter((uid) => uid !== user._id) }
              : sl
          );
        } else {
          nextRoleSlots = existingSlots.map((sl) => ({
            ...sl,
            assigneeIds: (sl.assigneeIds || []).filter((uid) => uid !== user._id),
          }));
        }
        nextAssignees = Array.from(new Set(nextRoleSlots.flatMap((sl) => sl.assigneeIds || [])));
      } else {
        nextAssignees = (existing.assigneeIds || []).filter((uid) => uid !== user._id);
      }

      const stillInShift = nextAssignees.includes(user._id);
      const nextPending = stillInShift
        ? (existing.pendingAssigneeIds || [])
        : (existing.pendingAssigneeIds || []).filter((uid) => uid !== user._id);

      const setPayload: Record<string, unknown> = {
        assigneeIds: nextAssignees,
        pendingAssigneeIds: nextPending,
        updatedAt: now,
      };
      if (nextRoleSlots) setPayload.roleSlots = nextRoleSlots;

      await shifts.updateOne({ _id: existing._id }, { $set: setPayload });

      await recordActivity({
        action: 'shift_left',
        actor: user,
        details: `${user.profile.displayName || user.username} hat sich aus der Schicht „${existing.title}${leftSlotLabel ? ` (${leftSlotLabel})` : ''}“ (${existing.date}) ausgetragen.`,
      });

      const updated = await shifts.findOne({ _id: existing._id });
      return NextResponse.json({ shift: updated }, { headers: { 'Cache-Control': 'no-store' } });
    }

    // 3. STRUKTURELLE BEARBEITUNG (nur Admin, Manager, Verwaltung oder berechtigte Rollen)
    if (!(await canUserManageShiftsEffective(user))) {
      return NextResponse.json(
        { error: 'Nur Admin, Manager oder Verwaltung duerfen Schichten bearbeiten.' },
        { status: 403 }
      );
    }

    const nextStart = d.startTime ?? existing.startTime;
    const nextEnd = d.endTime ?? existing.endTime;
    const updates: Record<string, unknown> = {
      updatedAt: now,
      durationMinutes: computeDurationMinutes(nextStart, nextEnd),
    };

    if (d.title !== undefined) updates.title = d.title.trim();
    if (d.maxHelpers !== undefined) updates.maxHelpers = d.maxHelpers;
    if (d.eventId !== undefined) updates.eventId = d.eventId;
    if (d.eventTitle !== undefined) updates.eventTitle = d.eventTitle;
    if (d.areaId !== undefined) {
      updates.areaId = d.areaId;
      const targetEvId = d.eventId !== undefined ? d.eventId : existing.eventId;
      if (targetEvId && d.areaId) {
        const { shiftEvents } = await getCollections();
        const ev = await shiftEvents.findOne({ _id: targetEvId });
        const matchedArea = (ev?.areas || []).find((a) => a.id === d.areaId);
        if (matchedArea) {
          updates.areaName = matchedArea.name;
          updates.categoryName = matchedArea.name;
          updates.colorHex = matchedArea.colorHex;
        }
      }
    }
    if (d.areaName !== undefined && updates.areaName === undefined) {
      updates.areaName = d.areaName;
    }
    if (d.shiftType !== undefined) updates.shiftType = d.shiftType;
    if (d.description !== undefined) updates.description = d.description.trim();
    if (d.location !== undefined) updates.location = d.location.trim();
    if (d.startTime !== undefined) updates.startTime = d.startTime;
    if (d.endTime !== undefined) updates.endTime = d.endTime;
    if (d.columnSlot !== undefined) updates.columnSlot = d.columnSlot;

    if (d.roleSlots !== undefined) {
      const normalizedSlots: ShiftRoleSlot[] = d.roleSlots
        .filter((sl) => sl.label.trim().length > 0)
        .map((sl) => ({
          id: (sl.id || crypto.randomUUID()).trim(),
          label: sl.label.trim().slice(0, 60),
          maxHelpers: typeof sl.maxHelpers === 'number' && sl.maxHelpers >= 0 ? sl.maxHelpers : 1,
          assigneeIds: Array.from(new Set(sl.assigneeIds || [])),
        }));

      if (normalizedSlots.length > 0) {
        const unionIds = Array.from(new Set(normalizedSlots.flatMap((sl) => sl.assigneeIds)));
        updates.roleSlots = normalizedSlots;
        updates.assigneeIds = unionIds;
        updates.maxHelpers = normalizedSlots.some((sl) => sl.maxHelpers === 0)
          ? 0
          : normalizedSlots.reduce((sum, sl) => sum + sl.maxHelpers, 0);
        updates.pendingAssigneeIds = (existing.pendingAssigneeIds || []).filter((pid) =>
          unionIds.includes(pid)
        );
      } else {
        updates.roleSlots = [];
      }
    }

    if (d.assigneeIds !== undefined && updates.assigneeIds === undefined) {
      const uniqueIds = Array.from(new Set(d.assigneeIds));
      updates.assigneeIds = uniqueIds;
      updates.pendingAssigneeIds = (existing.pendingAssigneeIds || []).filter(
        (pid) => uniqueIds.includes(pid) && !(d.assigneeIds || []).includes(pid)
      );
    }
    if (d.pendingAssigneeIds !== undefined) {
      updates.pendingAssigneeIds = Array.from(new Set(d.pendingAssigneeIds));
    }
    if (d.color !== undefined) updates.color = d.color;

    if (d.categoryId !== undefined) {
      updates.categoryId = d.categoryId;
      if (d.categoryId) {
        const cat = await shiftCategories.findOne({ _id: d.categoryId });
        if (cat) {
          updates.categoryName = cat.name;
          updates.colorHex = cat.colorHex;
        }
      } else if (d.categoryName !== undefined) {
        updates.categoryName = d.categoryName;
      }
    }
    if (d.colorHex !== undefined && d.colorHex !== null) {
      updates.colorHex = normalizeHexColor(d.colorHex, d.color || existing.color);
    }

    if (d.scope === 'series' && existing.seriesId) {
      await shifts.updateMany({ seriesId: existing.seriesId }, { $set: updates });
      await recordActivity({
        action: 'shift_updated',
        actor: user,
        details: `Schichtserie „${(updates.title as string) || existing.title}“ aktualisiert.`,
      });
    } else {
      if (d.date !== undefined) updates.date = d.date;
      await shifts.updateOne({ _id: existing._id }, { $set: updates });
      await recordActivity({
        action: 'shift_updated',
        actor: user,
        details: `Schicht „${(updates.title as string) || existing.title}“ (${(updates.date as string) || existing.date}) aktualisiert.`,
      });
    }

    const updated = await shifts.findOne({ _id: existing._id });
    return NextResponse.json({ shift: updated }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('PATCH /api/shifts/[id] error:', err);
    return NextResponse.json({ error: 'Schicht konnte nicht aktualisiert werden.' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    if (!(await canUserManageShiftsEffective(user))) {
      return NextResponse.json(
        { error: 'Nur Admin, Manager oder Verwaltung duerfen Schichten loeschen.' },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const scope = searchParams.get('scope') === 'series' ? 'series' : 'single';

    const { shifts } = await getCollections();
    const existing = await shifts.findOne({ _id: id });
    if (!existing) return NextResponse.json({ error: 'Schicht nicht gefunden' }, { status: 404 });

    if (scope === 'series' && existing.seriesId) {
      const res = await shifts.deleteMany({ seriesId: existing.seriesId });
      await recordActivity({
        action: 'shift_deleted',
        actor: user,
        details: `Schichtserie „${existing.title}“ (${res.deletedCount} Termine) geloescht.`,
      });
      return NextResponse.json({ ok: true, deletedCount: res.deletedCount });
    }

    await shifts.deleteOne({ _id: existing._id });
    await recordActivity({
      action: 'shift_deleted',
      actor: user,
      details: `Schicht „${existing.title}“ am ${existing.date} geloescht.`,
    });
    return NextResponse.json({ ok: true, deletedCount: 1 });
  } catch (err) {
    console.error('DELETE /api/shifts/[id] error:', err);
    return NextResponse.json({ error: 'Schicht konnte nicht geloescht werden.' }, { status: 500 });
  }
}
