'use client';

import React, { useEffect, useState } from 'react';
import { Lock, User, AlertTriangle, ShieldCheck } from 'lucide-react';
import { PublicUser } from '@/types';
import { HRBrandLogo } from '@/components/icons/HRIcons';

interface LoginScreenProps {
  dbError: string | null;
  onLoginSuccess: (user: PublicUser) => Promise<void>;
}

export function LoginScreen({ dbError, onLoginSuccess }: LoginScreenProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(dbError);
  const [loginTitle, setLoginTitle] = useState('HR Modular Cloud Systems');
  const [loginSubtitle, setLoginSubtitle] = useState(
    'Studio Workspace • Dateien, Kalender, Aufgaben & Team-Chat'
  );

  useEffect(() => {
    fetch('/api/admin/workspace', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.config?.texts) {
          if (json.config.texts.loginTitle) setLoginTitle(json.config.texts.loginTitle);
          if (json.config.texts.loginSubtitle) setLoginSubtitle(json.config.texts.loginSubtitle);
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Anmeldung fehlgeschlagen.');
        return;
      }
      await onLoginSuccess(data.user);
    } catch {
      setError('Server nicht erreichbar.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#CCCCCC] dark:bg-[#222222] p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#EDEDED] dark:bg-[#323232] shadow-2xl border border-[#ADADAD] dark:border-[#4A4A4A] overflow-hidden">
        {/* Studio Kopfbalken */}
        <div className="bg-[#DFDFDF] dark:bg-[#282828] border-b border-[#BDBDBD] dark:border-[#444444] px-8 py-6 flex flex-col items-center text-center">
          <HRBrandLogo className="h-14 w-14 mb-3 shadow-md rounded-xl" />
          <h1 className="text-xl font-bold tracking-tight text-[#1E1E1E] dark:text-[#F2F2F2]">
            {loginTitle}
          </h1>
          <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3] mt-1">
            {loginSubtitle}
          </p>
        </div>

        <div className="p-7">
          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 p-3 text-xs text-rose-800 dark:text-rose-200">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4A4A4A] dark:text-[#B5B5B5] mb-1.5">
                Benutzername
              </label>
              <div className="relative">
                <User className="h-4 w-4 text-[#666666] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="z. B. admin"
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] pl-9 pr-3.5 py-2.5 text-sm text-[#1E1E1E] dark:text-[#F0F0F0] focus:border-[#1473e6] focus:ring-2 focus:ring-[#1473e6]/20 outline-none transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4A4A4A] dark:text-[#B5B5B5] mb-1.5">
                Passwort
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-[#666666] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] pl-9 pr-3.5 py-2.5 text-sm text-[#1E1E1E] dark:text-[#F0F0F0] focus:border-[#1473e6] focus:ring-2 focus:ring-[#1473e6]/20 outline-none transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white font-semibold py-2.5 px-4 text-sm shadow transition"
            >
              {loading ? 'Anmeldung laeuft...' : 'Anmelden'}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-[#CCCCCC] dark:border-[#444444] flex items-center gap-2 text-[11px] text-[#555555] dark:text-[#A0A0A0]">
            <ShieldCheck className="h-4 w-4 text-[#1473e6] shrink-0" />
            <span>
              Geschlossenes System: Benutzerkonten werden ausschliesslich durch den Administrator angelegt.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
