'use client';

import React, { useEffect, useState } from 'react';
import { PublicUser, SystemSummary } from '@/types';
import { LoginScreen } from '@/components/LoginScreen';
import { CloudShell } from '@/components/CloudShell';
import { applyUserTypography } from '@/lib/fonts';

interface AppEntryProps {
  initialUser: PublicUser | null;
  initialSummary: SystemSummary | null;
  dbError: string | null;
}

export function AppEntry({ initialUser, initialSummary, dbError }: AppEntryProps) {
  const [user, setUser] = useState<PublicUser | null>(initialUser);
  const [summary, setSummary] = useState<SystemSummary | null>(initialSummary);

  useEffect(() => {
    const theme = user?.profile?.theme || 'dark';
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [user?.profile?.theme]);

  useEffect(() => {
    applyUserTypography(user?.profile?.fontFamily, user?.profile?.fontSize);
  }, [user?.profile?.fontFamily, user?.profile?.fontSize]);

  const refreshMe = async () => {
    const res = await fetch('/api/auth/me', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setUser(data.user);
      setSummary(data.summary);
    } else {
      setUser(null);
      setSummary(null);
    }
  };

  if (!user) {
    return (
      <LoginScreen
        dbError={dbError}
        onLoginSuccess={async (loggedInUser) => {
          setUser(loggedInUser);
          await refreshMe();
        }}
      />
    );
  }

  return (
    <CloudShell
      user={user}
      summary={summary}
      onUserChange={setUser}
      onRefresh={refreshMe}
      onLogout={async () => {
        await fetch('/api/auth/logout', { method: 'POST' });
        setUser(null);
        setSummary(null);
      }}
    />
  );
}
