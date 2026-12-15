import { NextRequest, NextResponse } from 'next/server';
import { BUILTIN_ANIMATED_STICKERS, renderAnimatedStickerSvg } from '@/lib/chat-gifs';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const sticker = BUILTIN_ANIMATED_STICKERS.find((s) => s.id === id);
  if (!sticker) {
    return NextResponse.json({ error: 'Sticker nicht gefunden' }, { status: 404 });
  }

  const svg = renderAnimatedStickerSvg(sticker);
  return new NextResponse(svg, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=86400',
    },
  });
}
