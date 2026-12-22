import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import {
  formatCareActivitiesText,
  getWeekParityInfo,
  PONY_ABSENCE_LABELS,
  PONY_CARE_MOOD_MAP,
  PONY_TASK_META,
} from '@/lib/pony';
import { parseYmd } from '@/lib/shifts';

export const dynamic = 'force-dynamic';

function csvCell(v: string): string {
  return `"${String(v ?? '').replace(/"/g, '""')}"`;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const eff = await getEffectivePermissionsForUser(user);
    if (!eff.capabilities.canViewPonyHistory) {
      return NextResponse.json(
        { error: 'Export der Pony-Historie ist nur fuer Administrator und Manager erlaubt.' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const from = (searchParams.get('from') || '').trim();
    const to = (searchParams.get('to') || '').trim();
    const horseId = searchParams.get('horseId') || 'all';
    const userId = searchParams.get('userId') || 'all';
    const status = searchParams.get('status') || 'all';
    const q = (searchParams.get('q') || '').trim().toLowerCase();

    const { ponyAssignments } = await getCollections();
    const mongoFilter: Record<string, unknown> = {};
    if (from || to) {
      const dateCond: Record<string, string> = {};
      if (from) dateCond.$gte = from;
      if (to) dateCond.$lte = to;
      mongoFilter.date = dateCond;
    }
    if (horseId !== 'all') mongoFilter.horseId = horseId;
    if (userId !== 'all') {
      mongoFilter.$or = [
        { userId },
        { replacementUserId: userId },
        { careLoggedBy: userId },
      ];
    }

    const rawEntries = await ponyAssignments
      .find(mongoFilter)
      .sort({ date: -1, createdAt: -1 })
      .limit(5000)
      .toArray();

    const filtered = rawEntries.filter((e) => {
      if (status === 'documented' && !e.careCompleted) return false;
      if (status === 'pending_doc' && (e.careCompleted || (e.isAbsent && !e.replacementUserId))) {
        return false;
      }
      if (status === 'absent' && !e.isAbsent) return false;
      if (status === 'issue' && !e.careHasIssue) return false;
      if (q) {
        const actsText = formatCareActivitiesText(e.careActivities);
        const hay = `${e.horseName} ${e.userDisplayName} ${e.replacementUserDisplayName || ''} ${e.careLoggedByName || ''} ${e.careNote || ''} ${e.note || ''} ${actsText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const header = [
      'Datum',
      'Wochentag',
      'Woche_KW',
      'Pony_Pferd',
      'Eingeteilter_Benutzer',
      'Vertretung',
      'Tatsaechlicher_Pfleger',
      'Geplante_Aufgabe',
      'Status',
      'Dokumentiert',
      'Erledigte_Arbeiten',
      'Stimmung',
      'Auffaelligkeit_Vorfall',
      'Pflege_Doku_Notiz',
      'Schicht_Notiz',
      'Dokumentiert_Am',
      'Dokumentiert_Von',
    ];

    const rows = filtered.map((e) => {
      const dObj = parseYmd(e.date);
      const weekday = dObj.toLocaleDateString('de-DE', { weekday: 'long' });
      const parity = getWeekParityInfo(e.date);
      const effectiveCarer =
        e.isAbsent && e.replacementUserDisplayName
          ? e.replacementUserDisplayName
          : e.isAbsent
          ? '— (Ausfall ohne Vertretung)'
          : e.userDisplayName;

      let statusLabel = 'Aktiv';
      if (e.approvalStatus === 'pending_parent') statusLabel = 'Geistereintrag (wartet auf Eltern)';
      else if (e.isAbsent && e.replacementUserId) statusLabel = 'Abwesend (Vertreten)';
      else if (e.isAbsent) {
        statusLabel = `Abwesend (${e.absenceReason ? PONY_ABSENCE_LABELS[e.absenceReason] : 'Ausfall'})`;
      } else if (e.careCompleted) statusLabel = 'Erledigt & Dokumentiert';

      const loggedAtDe = e.careLoggedAt
        ? new Date(e.careLoggedAt).toLocaleString('de-DE', {
            dateStyle: 'short',
            timeStyle: 'short',
          })
        : '';

      return [
        e.date,
        weekday,
        parity.shortLabel,
        e.horseName,
        e.userDisplayName,
        e.replacementUserDisplayName || '',
        effectiveCarer,
        PONY_TASK_META[e.taskKind]?.label || e.taskKind,
        statusLabel,
        e.careCompleted ? 'Ja' : 'Nein',
        formatCareActivitiesText(e.careActivities),
        e.careMood ? PONY_CARE_MOOD_MAP[e.careMood]?.label || e.careMood : '',
        e.careHasIssue ? 'JA' : 'Nein',
        e.careNote || '',
        e.note || '',
        loggedAtDe,
        e.careLoggedByName || '',
      ];
    });

    const csv =
      '\uFEFF' +
      [header, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n');

    const suffix = from && to ? `${from}_bis_${to}` : 'gesamt';
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="HR-Pony-Pflege-Historie-${suffix}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('GET /api/pony/history/export error:', err);
    return NextResponse.json({ error: 'CSV-Export fehlgeschlagen.' }, { status: 500 });
  }
}
