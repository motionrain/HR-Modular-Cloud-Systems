import { NextRequest, NextResponse } from 'next/server';
import { authenticateJmapRequest, buildJmapCorsHeaders, buildJmapSession } from '@/lib/jmap';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildJmapCorsHeaders(req) });
}

export async function GET(req: NextRequest) {
  const cors = buildJmapCorsHeaders(req);
  const user = await authenticateJmapRequest(req);
  if (!user) {
    return NextResponse.json(
      { error: 'JMAP-Authentifizierung erforderlich (Bearer Token)' },
      { status: 401, headers: { ...cors, 'WWW-Authenticate': 'Bearer realm="HR-Cloud-JMAP"' } }
    );
  }
  const session = await buildJmapSession(req, user);
  return NextResponse.json(session, { headers: cors });
}
