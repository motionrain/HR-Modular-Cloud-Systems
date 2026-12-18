'use client';

import React, { useEffect, useState } from 'react';
import { PublicUser, SystemSummary } from '@/types';
import { LoginScreen } from '@/components/LoginScreen';
import { CloudShell } from '@/components/CloudShell';
import { applyUserTypography } from '@/lib/fonts';
import { initAudioUnlock, setActiveSoundPrefs } from '@/lib/sound';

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

  useEffect(() => {
    initAudioUnlock();
  }, []);

  useEffect(() => {
    setActiveSoundPrefs({
      enabled: user?.profile?.notificationSoundEnabled !== false,
      preset: user?.profile?.notificationSoundPreset || 'chime',
      volume: user?.profile?.notificationSoundVolume ?? 0.65,
      isDnd: user?.profile?.status === 'dnd',
    });
  }, [
    user?.profile?.notificationSoundEnabled,
    user?.profile?.notificationSoundPreset,
    user?.profile?.notificationSoundVolume,
    user?.profile?.status,
  ]);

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
        try {
          if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
            const reg = await navigator.serviceWorker.getRegistration('/');
            const sub = await reg?.pushManager.getSubscription();
            if (sub?.endpoint) {
              await fetch('/api/push/subscribe', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ endpoint: sub.endpoint }),
              }).catch(() => {});
            }
          }
        } catch {
          // ignorieren
        }
        await fetch('/api/auth/logout', { method: 'POST' });
        setUser(null);
        setSummary(null);
      }}
    />
  );
}
