import { WordCraftEditorClient } from '@/components/wordcraft/WordCraftEditorClient';

export default async function WordCraftFilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <WordCraftEditorClient initialNodeId={id} />;
}
