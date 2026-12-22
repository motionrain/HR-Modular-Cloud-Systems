import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { getRoleManagerSettings, resolveUserCustomRoles } from '@/lib/role-manager';
import { resolveEffectivePermissions } from '@/lib/roles';
import { formatDateYmd } from '@/lib/shifts';
import { DEFAULT_SYSTEM_ROLE_STYLES } from '@/lib/roles';
import { getEffectiveChatMuteStatus } from '@/lib/chat-moderation';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });
    }
    if (currentUser.role !== 'admin' && !currentUser.permissions.canUseChat) {
      return NextResponse.json({ error: 'Keine Chat-Berechtigung' }, { status: 403 });
    }

    const { id } = await context.params;
    const { users, userAbsences, channels } = await getCollections();
    const targetUser = await users.findOne({ _id: id });
    if (!targetUser) {
      return NextResponse.json({ error: 'Benutzer nicht gefunden' }, { status: 404 });
    }

    const todayStr = formatDateYmd(new Date());
    const [roleSettings, activeAbsence, sharedChannelsRaw, allActiveUsers] = await Promise.all([
      getRoleManagerSettings(),
      userAbsences.findOne({
        userId: targetUser._id,
        startDate: { $lte: todayStr },
        endDate: { $gte: todayStr },
        approvalStatus: { $nin: ['pending', 'rejected'] },
      }),
      targetUser._id === currentUser._id
        ? Promise.resolve([])
        : channels
            .find({
              isDirect: false,
              isPublic: false,
              members: { $all: [currentUser._id, targetUser._id] },
            })
            .sort({ createdAt: 1 })
            .toArray(),
      users
        .find(
          { active: true },
          { projection: { _id: 1, username: 1, 'profile.displayName': 1, parentUserIds: 1 } }
        )
        .toArray(),
    ]);

    const actorEff = resolveEffectivePermissions(currentUser, roleSettings);
    const canModerateTarget = actorEff.capabilities.canModerateChat && targetUser.role !== 'admin' && actorEff.canTargetUser(targetUser.role, targetUser._id);
    const sysDef = DEFAULT_SYSTEM_ROLE_STYLES[targetUser.role];
    const sysCfg = roleSettings.systemRoles[targetUser.role];
    const customRoles = resolveUserCustomRoles(targetUser, roleSettings).map((cr) => ({
      id: cr.id,
      name: cr.name,
      colorHex: cr.colorHex,
    }));

    const userMap = new Map(allActiveUsers.map((u) => [u._id, u]));
    const parents = (targetUser.parentUserIds || [])
      .map((pid) => userMap.get(pid))
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .map((p) => p.profile?.displayName || p.username);

    const isChild = Boolean(targetUser.isChild) || parents.length > 0;
    const children = isChild
      ? []
      : allActiveUsers
          .filter((other) => (other.parentUserIds || []).includes(targetUser._id))
          .map((c) => c.profile?.displayName || c.username);

    return NextResponse.json(
      {
        profile: {
          _id: targetUser._id,
          username: targetUser.username,
          active: targetUser.active,
          isSelf: targetUser._id === currentUser._id,
          canModerate: canModerateTarget,
          chatMuted: getEffectiveChatMuteStatus(targetUser).isMuted,
          chatMutedUntil: getEffectiveChatMuteStatus(targetUser).mutedUntil,
          chatMuteReason:
            actorEff.capabilities.canModerateChat || targetUser._id === currentUser._id
              ? getEffectiveChatMuteStatus(targetUser).reason
              : null,
          chatMutedByName:
            actorEff.capabilities.canModerateChat || targetUser._id === currentUser._id
              ? getEffectiveChatMuteStatus(targetUser).mutedByName
              : null,
          chatWarnings:
            actorEff.capabilities.canModerateChat || targetUser._id === currentUser._id
              ? Array.isArray(targetUser.chatWarnings)
                ? targetUser.chatWarnings
                : []
              : [],
          displayName: targetUser.profile.displayName || targetUser.username,
          avatarUrl: targetUser.profile.avatarUrl || null,
          avatarEffect: targetUser.profile.avatarEffect || null,
          role: targetUser.role,
          roleLabel: sysCfg?.label || sysDef?.label || targetUser.role,
          roleColor: sysCfg?.colorHex || sysDef?.colorHex || '#1473e6',
          customRoles,
          isChild,
          parents,
          children,
          status: targetUser.profile.status || 'online',
          statusMessage: targetUser.profile.statusMessage || '',
          lastSeenAt: targetUser.lastSeenAt || null,
          isLoggedIn: Boolean(targetUser.isLoggedIn),
          createdAt: targetUser.createdAt,
          bio: targetUser.profile.bio || '',
          location: targetUser.profile.location || '',
          email: targetUser.profile.email || '',
          phone: targetUser.profile.phone || '',
          website: targetUser.profile.website || '',
          activeAbsence: activeAbsence
            ? {
                reason: activeAbsence.reason,
                startDate: activeAbsence.startDate,
                endDate: activeAbsence.endDate,
                note: activeAbsence.note || '',
              }
            : null,
          sharedGroups: sharedChannelsRaw.map((ch) => ({
            _id: ch._id,
            name: ch.name,
            groupIcon: ch.groupIcon || '👥',
            memberCount: (ch.members || []).length,
          })),
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('GET /api/chat/users/[id] error:', err);
    return NextResponse.json(
      { error: 'Benutzerprofil konnte nicht geladen werden' },
      { status: 500 }
    );
  }
}
