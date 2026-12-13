import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getCollections } from '@/lib/db';
import { createJmapToken, getLocalMailAddress } from '@/lib/mail-crypto';
import { resolvePublicOrigin } from '@/lib/jmap';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Nicht angemeldet' }, { status: 401 });

  const origin = resolvePublicOrigin(req);
  const { mailAccounts } = await getCollections();
  const extAccounts = await mailAccounts.find({ ownerId: user._id }).toArray();
  const defExt = extAccounts.find((a) => a.isDefault) || extAccounts[0] || null;

  return NextResponse.json(
    {
      sessionUrl: `${origin}/.well-known/jmap`,
      apiUrl: `${origin}/api/jmap`,
      username: defExt?.email || getLocalMailAddress(user.username),
      token: createJmapToken(user._id),
      bridgedAccounts: extAccounts.map((a) => a.email),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
