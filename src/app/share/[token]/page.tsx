import { PublicShareClient } from '@/components/files/PublicShareClient';

export default async function PublicSharePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <PublicShareClient token={token} />;
}
