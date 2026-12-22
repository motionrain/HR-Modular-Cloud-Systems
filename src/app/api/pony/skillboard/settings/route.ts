import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import {
  getHorseSkillConfig,
  resetHorseSkillConfig,
  saveHorseSkillConfig,
} from '@/lib/horse-skill-settings';
import { recordActivity } from '@/lib/activity';
import { publishRealtimeEvent } from '@/lib/realtime';

export const dynamic = 'force-dynamic';

const updateConfigSchema = z.object({
  reset: z.boolean().optional().default(false),
  activityXp: z.record(z.string(), z.number().int().min(0).max(250)).optional(),
  moodBonusXp: z
    .object({
      sehr_gut: z.number().int().min(0).max(50),
      gut: z.number().int().min(0).max(50),
      mittel: z.number().int().min(0).max(50),
      nicht_gut: z.number().int().min(0).max(50),
      unzufrieden: z.number().int().min(0).max(50),
    })
    .optional(),
  levelBaseXp: z.number().int().min(5).max(500).optional(),
  levelStepXp: z.number().int().min(0).max(500).optional(),
  maxXpPerSession: z.number().int().min(0).max(250).optional(),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const config = await getHorseSkillConfig();
    return NextResponse.json(
      { config, canEditConfig: (await getEffectivePermissionsForUser(user)).capabilities.canManageSkillBoard },
      { headers: { 'Cache-Control': 'no-store, must-revalidate' } }
    );
  } catch (err) {
    console.error('GET /api/pony/skillboard/settings error:', err);
    return NextResponse.json(
      { error: 'XP-Einstellungen konnten nicht geladen werden.' },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    const eff = await getEffectivePermissionsForUser(user);
    if (!eff.capabilities.canManageSkillBoard) {
      return NextResponse.json(
        { error: 'Nur Administratoren duerfen XP-Punkte und Stufen-Kurve anpassen.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = updateConfigSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige XP-Einstellungen' },
        { status: 400 }
      );
    }

    const actorName = user.profile.displayName || user.username;
    const saved = parsed.data.reset
      ? await resetHorseSkillConfig(actorName)
      : await saveHorseSkillConfig(parsed.data, actorName);

    await recordActivity({
      action: 'pony_updated',
      actor: user,
      details: parsed.data.reset
        ? 'Horse Skill Board XP-Punkte & Stufen-Kurve (G–A) auf Standardwerte zurueckgesetzt.'
        : `Horse Skill Board XP-Regeln angepasst (Stufe G: ${saved.levelBaseXp} XP/Lv, +${saved.levelStepXp} XP je Stufe, Max/Einheit: ${saved.maxXpPerSession || 'unbegrenzt'}).`,
    });

    publishRealtimeEvent({ topic: 'pony', action: 'skillboard_config_updated', actorId: user._id });
    return NextResponse.json({ config: saved });
  } catch (err) {
    console.error('PUT /api/pony/skillboard/settings error:', err);
    return NextResponse.json(
      { error: 'XP-Einstellungen konnten nicht gespeichert werden.' },
      { status: 500 }
    );
  }
}
