import { GridCraftEditorClient } from '@/components/gridcraft/GridCraftEditorClient';

export default async function GridCraftFilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <GridCraftEditorClient initialNodeId={id} />;
}
