'use client';

import React from 'react';
import { RefreshCw, CheckCircle2 } from 'lucide-react';
import { ModuleId, PublicUser, SystemSummary } from '@/types';
import { formatBytesClient } from '@/lib/format';
import { canAccessAdminPanel, canManageFinance, getRoleLabel } from '@/lib/roles';
import { WeatherWidget } from '@/components/dashboard/WeatherWidget';
import {
  HRBrandLogo,
  IconFiles,
  IconKanban,
  IconCalendar,
  IconPony,
  IconShifts,
  IconFinance,
  IconMail,
  IconTeam,
  IconChat,
  IconManual,
  IconPlugins,
  IconAdmin,
  IconProfile,
  IconStorage,
} from '@/components/icons/HRIcons';

interface DashboardViewProps {
  user: PublicUser;
  summary: SystemSummary | null;
  onNavigate: (mod: ModuleId) => void;
  onRefresh: () => Promise<void>;
}

export function DashboardView({ user, summary, onNavigate, onRefresh }: DashboardViewProps) {
  const hour = new Date().getHours();
  const greeting =
    hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Guten Tag' : 'Guten Abend';

  const hasAdminPanel = canAccessAdminPanel(user.role);
  const hasFinanceAccess = canManageFinance(user.role);

  const modules: Array<{
    id: ModuleId;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    adminPanelOnly?: boolean;
    financeOnly?: boolean;
  }> = [
    {
      id: 'pony',
      title: 'Pony- & Pferde-Einteilungsplan',
      desc: 'Pflege, Misten & Bewegen (Lotti, Gusti, Hummel, Bella, Murmel), Woche A/B, Wiederholung & Vertretung.',
      icon: IconPony,
    },
    {
      id: 'files',
      title: 'Dateien, Office & Vorschau',
      desc: 'Ordnerstruktur, Globaler Ordner, Bild-Thumbnails, WordCraft (.docx), GridCraft (.xlsx) & DeckCraft (.pptx).',
      icon: IconFiles,
    },
    {
      id: 'tasks',
      title: 'Aufgaben-Board (Kanban)',
      desc: 'Trello-aehnliche Spalten, Drag & Drop, Checklisten, Prioritaeten & Team-Zuweisungen.',
      icon: IconKanban,
    },
    {
      id: 'calendar',
      title: 'Team-Kalender & .ics Export',
      desc: 'Gemeinsame Termine fuer alle Mitglieder inkl. .ics-Download fuer Outlook, Apple & Google.',
      icon: IconCalendar,
    },
    {
      id: 'shifts',
      title: 'Schichtplaner & Statistik',
      desc: '1/2/4/6-Wochen-Zeitskala (07–22 Uhr), 2 Spalten pro Tag, Farb-Taetigkeiten & Team-Analyse.',
      icon: IconShifts,
    },
    {
      id: 'finance',
      title: 'Vereins-Finanzen & Buchhaltung',
      desc: 'Einnahmen & Ausgaben (SKR 42), Bankkonten & Barkasse, Pony- & Event-Kostenstellen mit Erinnerungen.',
      icon: IconFinance,
      financeOnly: true,
    },
    {
      id: 'mail',
      title: 'Mail & MailCraft (Lokal & Extern)',
      desc: 'Interne Cloud-Postfaecher, externe IMAP/SMTP-Konten & MailCraft Web (JMAP-Bridge).',
      icon: IconMail,
    },
    {
      id: 'chat',
      title: 'Interner Team-Chat',
      desc: 'Kanaele, 1:1-Chats, Emojis, Reaktionen, Antworten, Pins, Datei-Vorschau & YouTube-Player.',
      icon: IconChat,
    },
    {
      id: 'team',
      title: 'Benutzer-Uebersicht',
      desc: 'Alle Teammitglieder mit echtem Online-Status, Zuletzt-online-Zeit & Direkt-Chat.',
      icon: IconTeam,
    },
    {
      id: 'manual',
      title: 'Handbuch & Anleitung',
      desc: 'Schritt-fuer-Schritt-Dokumentation fuer Einsteiger, FAQ, Support & WordCraft-DOCX Download.',
      icon: IconManual,
    },
    {
      id: 'plugins',
      title: 'Plugin-Engine',
      desc: 'WordCraft, GridCraft, DeckCraft, MailCraft (WebAssembly), Wetter-Station, Python & Java.',
      icon: IconPlugins,
    },
    {
      id: 'admin',
      title: user.role === 'admin' ? 'Admin-Center & Quotas' : 'Admin-Panel (Sperren & Log)',
      desc:
        user.role === 'admin'
          ? 'Benutzer anlegen, Rollen (Admin/Manager/Verwaltung/Benutzer), Globaler Ordner, Quotas & Logs.'
          : 'Benutzerkonten sperren/entsperren und Aktivitaets- sowie Online-Log einsehen.',
      icon: IconAdmin,
      adminPanelOnly: true,
    },
    {
      id: 'profile',
      title: 'Mein Profil & Passwort',
      desc: 'Avatar hochladen, Online-Status, Standort fuers Wetter, Design & Passwort verwalten.',
      icon: IconProfile,
    },
  ];

  return (
    <div className="w-full space-y-5">
      {/* Studio Banner */}
      <div className="rounded-2xl bg-[#2E3238] text-[#F2F2F2] border border-[#454A52] p-5 sm:p-6 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <HRBrandLogo className="h-14 w-14 shrink-0" />
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#93C5FD] mb-1">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              HR Modular Cloud Systems • Rolle: {getRoleLabel(user.role)}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {greeting}, {user.profile.displayName || user.username}
            </h1>
            <p className="text-sm text-[#C2C8D0] mt-0.5">
              Zentrale Datenablage, Craft Office Suite, Schichtplaner, Team-Kalender, Mail &amp; Aufgaben-Board.
            </p>
          </div>
        </div>

        <button
          onClick={onRefresh}
          className="self-start sm:self-center inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-4 py-2.5 text-sm font-semibold transition"
        >
          <RefreshCw className="h-4 w-4" />
          Aktualisieren
        </button>
      </div>

      {/* 6 Klickbare Kennzahlen-Karten (groessere Icons & besser lesbare Schrift) */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <StatCard
          icon={IconCalendar}
          label="Ausstehende Termine"
          value={`${summary?.upcomingEvents ?? 0}`}
          sub="Heute & kommend"
          accent="text-sky-400"
          onClick={() => onNavigate('calendar')}
        />
        <StatCard
          icon={IconKanban}
          label="Offene Aufgaben"
          value={`${summary?.openTasks ?? 0}`}
          sub="Im Aufgaben-Board"
          accent="text-amber-400"
          onClick={() => onNavigate('tasks')}
        />
        <StatCard
          icon={IconStorage}
          label="Speicherplatz"
          value={formatBytesClient(user.usedBytes)}
          sub={`Limit: ${formatBytesClient(user.quotaBytes)}`}
          onClick={() => onNavigate('files')}
        />
        <StatCard
          icon={IconFiles}
          label="Eigene Daten"
          value={`${summary?.totalFiles ?? 0} Dateien`}
          sub={`${summary?.totalFolders ?? 0} Ordner`}
          onClick={() => onNavigate('files')}
        />
        <StatCard
          icon={IconTeam}
          label="Team-Mitglieder"
          value={`${summary?.totalUsers ?? 1}`}
          sub={`${summary?.totalChannels ?? 1} Chat-Kanaele`}
          onClick={() => onNavigate('team')}
        />
        <StatCard
          icon={IconMail}
          label="Ungelesene Mails"
          value={`${summary?.unreadMails ?? 0}`}
          sub={`${summary?.upcomingShifts ?? 0} kommende Schichten`}
          accent="text-emerald-400"
          onClick={() => onNavigate('mail')}
        />
      </div>

      {/* Pro Wetterstation mit 7-Tage-Kurve, Windrose, 24h-Details & Live-Karten */}
      <WeatherWidget defaultCity={user.profile.location || 'Rheinfelden'} />

      {/* Modul-Kacheln mit GROSSEN Icons & verbesserter Lesbarkeit */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {modules
          .filter((m) => (!m.adminPanelOnly || hasAdminPanel) && (!m.financeOnly || hasFinanceAccess))
          .map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.id}
                onClick={() => onNavigate(mod.id)}
                className="text-left group rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] hover:border-[#1473e6] hover:bg-[#F5F5F5] dark:hover:bg-[#3B3B3B] p-5 shadow-sm transition flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="h-14 w-14 rounded-xl bg-[#DFDFDF] dark:bg-[#24282E] border border-[#C0C0C0] dark:border-[#454C56] text-[#1473e6] dark:text-[#60A5FA] flex items-center justify-center mb-4 group-hover:bg-[#1473e6] group-hover:text-white group-hover:border-[#1473e6] transition shadow-sm">
                    <Icon className="h-7 w-7" />
                  </div>
                  <h3 className="font-bold text-base text-[#1E1E1E] dark:text-[#F4F4F4]">
                    {mod.title}
                  </h3>
                  <p className="text-[13px] text-[#525252] dark:text-[#B8BFC8] mt-1.5 leading-relaxed">
                    {mod.desc}
                  </p>
                </div>
              </button>
            );
          })}
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  accent = 'text-[#1473e6]',
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub: string;
  accent?: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-left rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] hover:border-[#1473e6] p-4 shadow-sm transition"
    >
      <div className="flex items-center justify-between text-[#525252] dark:text-[#B2B8C2] text-xs font-semibold mb-1.5">
        <span className="truncate">{label}</span>
        <Icon className={`h-5 w-5 shrink-0 ${accent}`} />
      </div>
      <div className="text-xl sm:text-2xl font-extrabold text-[#1E1E1E] dark:text-[#F5F5F5] leading-tight">
        {value}
      </div>
      <div className="text-xs text-[#606060] dark:text-[#A0A8B2] mt-1 truncate">{sub}</div>
    </button>
  );
}
