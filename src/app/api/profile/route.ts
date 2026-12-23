import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser, sanitizeUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getEffectivePermissionsForUser } from '@/lib/role-manager';
import { hasAnyActiveAvatarEffect, normalizeAvatarEffectConfig } from '@/lib/avatar-effects';
import { getSupporterSettings } from '@/lib/avatar-supporter-server';

export const dynamic = 'force-dynamic';

const updateProfileSchema = z.object({
  displayName: z.string().min(1, 'Anzeigename darf nicht leer sein').max(80).optional(),
  email: z.string().max(120).optional(),
  phone: z.string().max(40).optional(),
  bio: z.string().max(500).optional(),
  website: z.string().max(160).optional(),
  location: z.string().max(80).optional(),
  status: z.enum(['online', 'away', 'dnd', 'invisible']).optional(),
  statusMessage: z.string().max(120).optional(),
  theme: z.enum(['light', 'dark']).optional(),
  language: z.enum(['de', 'en']).optional(),
  fontFamily: z.string().max(120).optional(),
  fontSize: z.enum(['normal', 'large', 'xlarge']).optional(),
  notificationSoundEnabled: z.boolean().optional(),
  notificationSoundPreset: z.enum(['chime', 'pop', 'melody', 'bell', 'stall', 'mute']).optional(),
  notificationSoundVolume: z.number().min(0.1).max(1.0).optional(),
  avatarEffect: z
    .object({
      effect: z.enum([
        'none',
        'flames',
        'lightning',
        'matrix',
        'aurora',
        'cyber_radar',
        'royal_crown',
        'galaxy_orbit',
        'frost',
        'rune_ring',
        'neon_pulse',
        'black_hole',
        'plasma_vortex',
        'solar_eclipse',
        'nordic_compass',
        'sakura_petals',
        'cyber_hex',
        'unicorn_horn',
        'golden_horseshoe',
        'galloping_hooves',
        'pegasus_wings',
        'western_lasso',
        'tournament_rosette',
      ]),
      color: z.string().regex(/^#[0-9a-fA-F]{3,6}$/),
      secondaryColor: z.string().regex(/^#[0-9a-fA-F]{3,6}$/).optional(),
      statusEffect: z.enum(['solid', 'blink', 'pulse', 'ping', 'strobe', 'rainbow']),
      nameEffect: z.enum(['none', 'glow', 'gradient']).optional(),
      intensity: z.enum(['subtle', 'normal', 'intense']).optional(),
      bannerEffect: z
        .enum([
          'none',
          'binary_rain',
          'fire_embers',
          'thunder_storm',
          'rune_magic',
          'starfield',
          'aurora_waves',
          'cyber_grid',
          'matrix_pulse',
          'hex_shield',
          'unicorn_magic',
          'golden_horseshoes',
          'horse_meadow',
        ])
        .optional(),
      bannerApplyToCard: z.boolean().optional(),
    })
    .nullable()
    .optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

  const { users } = await getCollections();
  const activeUsers = await users.find({ active: true }).sort({ username: 1 }).toArray();

  const myParents = activeUsers
    .filter((u) => (user.parentUserIds || []).includes(u._id))
    .map((u) => ({
      _id: u._id,
      username: u.username,
      displayName: u.profile.displayName || u.username,
      avatarUrl: u.profile.avatarUrl || null,
    }));

  const isChildAccount = Boolean(user.isChild) || myParents.length > 0;

  const myChildren = isChildAccount
    ? []
    : activeUsers
        .filter((u) => (u.parentUserIds || []).includes(user._id))
        .map((u) => ({
          _id: u._id,
          username: u.username,
          displayName: u.profile.displayName || u.username,
          avatarUrl: u.profile.avatarUrl || null,
        }));

  const [getEff, supporterSettings] = await Promise.all([
    getEffectivePermissionsForUser(user),
    getSupporterSettings(),
  ]);
  const canUseAvatarEffects =
    getEff.canAccessAdminPanel || Boolean(user.permissions?.canUseAvatarEffects);
  return NextResponse.json(
    {
      user: sanitizeUser(user),
      isChildAccount,
      canUseAvatarEffects,
      supporterSettings,
      myParents,
      myChildren,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

    const body = await req.json();

    // Strikte Sperre: Kinder-Modus & Eltern-Zuweisung duerfen NUR durch den Admin im Admin-Center geaendert werden!
    if (
      body &&
      typeof body === 'object' &&
      ('childUserIds' in body || 'parentUserIds' in body || 'isChild' in body)
    ) {
      return NextResponse.json(
        {
          error:
            'Nur der Administrator darf im Admin-Center den Kinder-Modus aktivieren und Elternteile zuweisen.',
        },
        { status: 403 }
      );
    }

    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Ungueltige Profildaten' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const now = new Date().toISOString();
    const setFields: Record<string, unknown> = {
      updatedAt: now,
    };

    if (d.displayName !== undefined) setFields['profile.displayName'] = d.displayName.trim();
    if (d.email !== undefined) setFields['profile.email'] = d.email.trim();
    if (d.phone !== undefined) setFields['profile.phone'] = d.phone.trim();
    if (d.bio !== undefined) setFields['profile.bio'] = d.bio.trim();
    if (d.website !== undefined) setFields['profile.website'] = d.website.trim();
    if (d.location !== undefined) setFields['profile.location'] = d.location.trim();
    if (d.status !== undefined) setFields['profile.status'] = d.status;
    if (d.statusMessage !== undefined) setFields['profile.statusMessage'] = d.statusMessage.trim();
    const eff = await getEffectivePermissionsForUser(user);
    if (eff.lockTheme) {
      const triesThemeChange = d.theme !== undefined && d.theme !== (user.profile.theme || 'dark');
      const triesFontChange =
        d.fontFamily !== undefined &&
        (d.fontFamily.trim() || 'system') !== (user.profile.fontFamily || 'system');
      if (triesThemeChange || triesFontChange) {
        return NextResponse.json(
          { error: 'Das Design / Theme ist fuer deine Rolle vom System-Admin fixiert und kann nicht geaendert werden.' },
          { status: 403 }
        );
      }
    }
    if (d.theme !== undefined && !eff.lockTheme) setFields['profile.theme'] = d.theme;
    if (d.language !== undefined) setFields['profile.language'] = d.language;
    if (d.fontFamily !== undefined && !eff.lockTheme) setFields['profile.fontFamily'] = d.fontFamily.trim() || 'system';
    if (d.fontSize !== undefined) setFields['profile.fontSize'] = d.fontSize;
    if (d.notificationSoundEnabled !== undefined) {
      setFields['profile.notificationSoundEnabled'] = d.notificationSoundEnabled;
    }
    if (d.notificationSoundPreset !== undefined) {
      setFields['profile.notificationSoundPreset'] = d.notificationSoundPreset;
    }
    if (d.notificationSoundVolume !== undefined) {
      setFields['profile.notificationSoundVolume'] = d.notificationSoundVolume;
    }
    if (d.avatarEffect !== undefined) {
      const normalizedFx = d.avatarEffect ? normalizeAvatarEffectConfig(d.avatarEffect) : null;
      const allowedAvatarFx =
        eff.canAccessAdminPanel || Boolean(user.permissions?.canUseAvatarEffects);
      if (normalizedFx && hasAnyActiveAvatarEffect(normalizedFx) && !allowedAvatarFx) {
        return NextResponse.json(
          { error: 'Animierte Profil-Effekte und Status-Leuchten müssen zuerst für dein Konto freigeschaltet werden.' },
          { status: 403 }
        );
      }
      setFields['profile.avatarEffect'] =
        normalizedFx && hasAnyActiveAvatarEffect(normalizedFx) ? normalizedFx : null;
    }

    const { users } = await getCollections();
    await users.updateOne({ _id: user._id }, { $set: setFields });

    const updated = await users.findOne({ _id: user._id });
    return NextResponse.json({ user: sanitizeUser(updated!) });
  } catch (err) {
    console.error('PATCH /api/profile error:', err);
    return NextResponse.json({ error: 'Profil konnte nicht gespeichert werden' }, { status: 500 });
  }
}
