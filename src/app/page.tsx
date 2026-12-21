import { getCurrentUser, sanitizeUser } from '@/lib/auth';
import { getSystemSummary } from '@/lib/summary';
import { PublicUser, SystemSummary } from '@/types';
import { AppEntry } from '@/components/AppEntry';
import { ensureDeployMonitorStarted } from '@/lib/deploy-monitor';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  ensureDeployMonitorStarted();
  let initialUser: PublicUser | null = null;
  let initialSummary: SystemSummary | null = null;
  let dbError: string | null = null;

  try {
    const user = await getCurrentUser();
    if (user) {
      initialUser = sanitizeUser(user);
      initialSummary = await getSystemSummary(user._id);
    }
  } catch (err) {
    console.error('Initial load error:', err);
    dbError = 'Keine Verbindung zu MongoDB. Bitte pruefe ob MongoDB laeuft (z.B. docker compose up -d mongodb).';
  }

  return (
    <AppEntry
      initialUser={initialUser}
      initialSummary={initialSummary}
      dbError={dbError}
    />
  );
}
