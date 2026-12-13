import { NextRequest, NextResponse } from 'next/server';
import {
  authenticateJmapRequest,
  buildJmapCorsHeaders,
  buildJmapSession,
  dispatchJmapMethod,
} from '@/lib/jmap';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: buildJmapCorsHeaders(req) });
}

export async function GET(req: NextRequest) {
  const cors = buildJmapCorsHeaders(req);
  const user = await authenticateJmapRequest(req);
  if (!user) {
    return NextResponse.json(
      { error: 'JMAP-Authentifizierung erforderlich' },
      { status: 401, headers: { ...cors, 'WWW-Authenticate': 'Bearer realm="HR-Cloud-JMAP"' } }
    );
  }
  const session = await buildJmapSession(req, user);
  return NextResponse.json(session, { headers: cors });
}

export async function POST(req: NextRequest) {
  const cors = buildJmapCorsHeaders(req);
  try {
    const user = await authenticateJmapRequest(req);
    if (!user) {
      return NextResponse.json({ error: 'Nicht autorisiert' }, { status: 401, headers: cors });
    }

    const body = await req.json();
    const calls = Array.isArray(body?.methodCalls) ? body.methodCalls : [];
    const methodResponses: Array<[string, Record<string, unknown>, string]> = [];

    for (const call of calls) {
      if (!Array.isArray(call) || call.length < 3) continue;
      const [method, args, callId] = call;
      const res = await dispatchJmapMethod(
        String(method),
        (args && typeof args === 'object' ? args : {}) as Record<string, unknown>,
        String(callId),
        user
      );
      methodResponses.push(res);
    }

    return NextResponse.json(
      { methodResponses, sessionState: 'hr-v3' },
      { headers: cors }
    );
  } catch (err) {
    console.error('POST /api/jmap error:', err);
    return NextResponse.json(
      { type: 'urn:ietf:params:jmap:error:serverFail', status: 500, detail: 'Interner JMAP-Fehler' },
      { status: 500, headers: cors }
    );
  }
}
