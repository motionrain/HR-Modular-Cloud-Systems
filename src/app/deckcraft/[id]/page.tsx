import { DeckCraftEditorClient } from '@/components/deckcraft/DeckCraftEditorClient';

export default async function DeckCraftFilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <DeckCraftEditorClient initialNodeId={id} />;
}
