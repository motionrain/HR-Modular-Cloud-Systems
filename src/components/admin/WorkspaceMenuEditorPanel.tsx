'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  GripVertical,
  Home,
  LayoutGrid,
  Loader2,
  Lock,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Type,
} from 'lucide-react';
import {
  ModuleId,
  WorkspaceCustomizationConfig,
  WorkspaceMenuItemConfig,
  WorkspaceTextOverrides,
} from '@/types';
import {
  DEFAULT_WORKSPACE_CONFIG,
  PROTECTED_MENU_MODULES,
  WORKSPACE_CONFIG_CHANGED_EVENT,
  WORKSPACE_PRESETS,
} from '@/lib/workspace-config';
import {
  HRBrandLogo,
  IconAdmin,
  IconCalendar,
  IconChat,
  IconDashboard,
  IconFiles,
  IconFinance,
  IconHorseSkills,
  IconKanban,
  IconMail,
  IconManual,
  IconPony,
  IconProfile,
  IconShifts,
  IconTeam,
} from '@/components/icons/HRIcons';

interface Props {
  onToast: (type: 'ok' | 'err', text: string) => void;
}

const MODULE_ICON_MAP: Record<ModuleId, React.ComponentType<{ className?: string }>> = {
  pony: IconPony,
  shifts: IconShifts,
  dashboard: IconDashboard,
  calendar: IconCalendar,
  chat: IconChat,
  files: IconFiles,
  tasks: IconKanban,
  mail: IconMail,
  finance: IconFinance,
  team: IconTeam,
  manual: IconManual,
  admin: IconAdmin,
  profile: IconProfile,
  'horse-skills': IconHorseSkills,
  plugins: LayoutGrid,
};

const MODULE_DESC_MAP: Record<ModuleId, string> = {
  pony: 'Wochen- & Einsatzplan (Standard: Pony-Plan)',
  shifts: 'Event- & Schichtplaner mit Zeitskala',
  dashboard: 'Start-Übersicht, Kacheln & Wetter',
  calendar: 'Gemeinsamer Team-Kalender (.ics)',
  chat: 'Kanäle, Direktnachrichten, Emojis & GIFs',
  files: 'Cloud-Ablage, Galerie & Craft Office',
  tasks: 'Kanban-Aufgabenboard',
  mail: 'Cloud-Mail Pro (Lokal & IMAP/SMTP)',
  finance: 'Buchhaltung, Konten & Belege',
  team: 'Mitglieder- & Team-Verzeichnis',
  manual: 'Eingebaute Einsteiger-Anleitung',
  admin: 'Admin-Center (immer geschützt aktiv)',
  profile: 'Benutzerprofil & Design (immer aktiv)',
  'horse-skills': 'Skill Board (XP, Radar, Verlauf & Vergleich)',
  plugins: 'Plugin-Verwaltung',
};

type EditorSubTab = 'menu' | 'texts';

interface TextFieldSpec {
  key: keyof WorkspaceTextOverrides;
  label: string;
  placeholder: string;
  wide?: boolean;
}

const TEXT_GROUPS: Array<{
  title: string;
  desc: string;
  fields: TextFieldSpec[];
}> = [
  {
    title: 'App-Name, Login & Seitenleiste',
    desc: 'Erscheint oben in der Leiste, auf dem Login-Bildschirm und in der Navigation.',
    fields: [
      { key: 'appName', label: 'App-Name (Kopfzeile)', placeholder: 'z. B. Vereins-Cloud / Firmen-Cloud' },
      { key: 'appSubtitle', label: 'Untertitel (Kopfzeile)', placeholder: 'z. B. Studio Edition / Vereinsportal' },
      { key: 'loginTitle', label: 'Login-Überschrift', placeholder: 'z. B. Mein Verein Cloud' },
      { key: 'sidebarHeader', label: 'Seitenleiste Überschrift', placeholder: 'z. B. Arbeitsbereich / Verein' },
      { key: 'loginSubtitle', label: 'Login-Untertitel', placeholder: 'Kurze Beschreibung unter dem Logo', wide: true },
      { key: 'startPageSwitchHint', label: 'Hinweis Startseiten-Umschalter', placeholder: 'Startseite • Schnellwechsel...', wide: true },
      { key: 'dashboardGreetingHint', label: 'Dashboard Begrüßungshinweis', placeholder: 'Willkommen in deinem Arbeitsbereich', wide: true },
    ],
  },
  {
    title: 'Wochen- & Einsatzplan (Überschriften & Buttons)',
    desc: 'Hier machst du aus dem Pony-Plan z. B. einen Trainings-, Schicht-, Fahrzeug- oder Einsatzplan.',
    fields: [
      { key: 'planTitle', label: 'Modul-Überschrift', placeholder: 'z. B. Pony- & Pferde-Einteilungsplan', wide: true },
      { key: 'planSubtitle', label: 'Modul-Untertitel', placeholder: 'z. B. Tägliche Betreuung • Wiederholung • Doku', wide: true },
      { key: 'planResourceColumnLabel', label: 'Linke Spalten-Überschrift', placeholder: 'z. B. Pferd / Pony oder Objekt / Team' },
      { key: 'planEntitySingular', label: 'Begriff Einzahl (Modal)', placeholder: 'z. B. Pferd / Pony oder Fahrzeug' },
      { key: 'planEntityPlural', label: 'Begriff Mehrzahl', placeholder: 'z. B. Pferde / Ponys oder Bereiche' },
      { key: 'planManageBtn', label: 'Button „Verwalten“', placeholder: 'z. B. Ponys verwalten / Bereiche verwalten' },
      { key: 'planAddBtn', label: 'Button „Eintragen“ (Admin)', placeholder: 'z. B. Eintragen / Einplanen' },
      { key: 'planAddSelfBtn', label: 'Button „Mich eintragen“', placeholder: 'z. B. Mich eintragen' },
      { key: 'planAbsentBtn', label: 'Button „Abwesend melden“', placeholder: 'z. B. Abwesend melden / Urlaub' },
      { key: 'planDocBtn', label: 'Button „Doku“ auf Kacheln', placeholder: 'z. B. Doku / Bericht / Check' },
      { key: 'planHistoryTab', label: 'Tab „Historie“', placeholder: 'z. B. Historie / Archiv' },
    ],
  },
  {
    title: 'Skill Board (Überschriften, Tabs & Buttons)',
    desc: 'Passe das Skill Board für Pferde, Sportgruppen, Teams oder Ausbildungsstände an.',
    fields: [
      { key: 'skillboardTitle', label: 'Skill Board Überschrift', placeholder: 'z. B. Horse Skill Board / Leistungs-Board' },
      { key: 'skillboardLiveBadge', label: 'Live-Badge Text', placeholder: 'z. B. Live aus Pony-Plan Doku' },
      { key: 'skillboardSubtitle', label: 'Skill Board Untertitel', placeholder: 'XP nach Schwierigkeit • Trainingsverlauf...', wide: true },
      { key: 'skillboardAnalyzeTab', label: 'Tab „Analyse“', placeholder: 'Analyse' },
      { key: 'skillboardCompareTab', label: 'Tab „Vergleich“', placeholder: 'Vergleich' },
      { key: 'skillboardRulesTab', label: 'Tab „XP-Regeln“', placeholder: 'XP-Regeln' },
      { key: 'skillboardManageBtn', label: 'Button „Hinzufügen / Verwalten“', placeholder: 'z. B. Pferde verwalten / Einheiten verwalten' },
    ],
  },
  {
    title: 'Weitere Module & Haupt-Buttons',
    desc: 'Individuelle Überschriften und zentrale Aktions-Buttons in den übrigen Bereichen.',
    fields: [
      { key: 'eventsTitle', label: 'Eventplaner Überschrift', placeholder: 'Eventplaner' },
      { key: 'filesTitle', label: 'Dateien Überschrift', placeholder: 'Dateien' },
      { key: 'filesUploadBtn', label: 'Dateien Upload-Button', placeholder: 'Hochladen' },
      { key: 'chatTitle', label: 'Team-Chat Überschrift', placeholder: 'Team-Chat' },
      { key: 'calendarTitle', label: 'Kalender Überschrift', placeholder: 'Team-Kalender' },
      { key: 'tasksTitle', label: 'Aufgaben Überschrift', placeholder: 'Aufgaben-Board' },
      { key: 'financeTitle', label: 'Finanzen Überschrift', placeholder: 'Vereins-Finanzen / Buchhaltung' },
      { key: 'teamTitle', label: 'Benutzer-Verzeichnis Überschrift', placeholder: 'Mitglieder / Mitarbeiter' },
    ],
  },
];

export function WorkspaceMenuEditorPanel({ onToast }: Props) {
  const [subTab, setSubTab] = useState<EditorSubTab>('menu');
  const [config, setConfig] = useState<WorkspaceCustomizationConfig>(DEFAULT_WORKSPACE_CONFIG);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [dirty, setDirty] = useState<boolean>(false);
  const [dragId, setDragId] = useState<ModuleId | null>(null);
  const [dragOverId, setDragOverId] = useState<ModuleId | null>(null);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/workspace', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (json?.config) {
          setConfig(json.config);
          setDirty(false);
        }
      }
    } catch {
      onToast('err', 'Menü-Konfiguration konnte nicht geladen werden.');
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const applyPreset = (presetId: string) => {
    const found = WORKSPACE_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setConfig((prev) => ({
      ...prev,
      presetId: found.id,
      defaultModule: found.config.defaultModule,
      menuItems: found.config.menuItems.map((m) => ({ ...m })),
      texts: { ...found.config.texts },
    }));
    setDirty(true);
    onToast('ok', `Vorlage „${found.name}“ geladen — prüfe die Vorschau und klicke auf Speichern.`);
  };

  const updateMenuItem = (id: ModuleId, patch: Partial<WorkspaceMenuItemConfig>) => {
    setConfig((prev) => {
      const nextItems = prev.menuItems.map((item) => {
        if (item.id !== id) return item;
        const isProtected = PROTECTED_MENU_MODULES.includes(item.id);
        const nextVisible = isProtected ? true : patch.visible ?? item.visible;
        return {
          ...item,
          ...patch,
          visible: nextVisible,
          pinToMobileBar: nextVisible ? (patch.pinToMobileBar ?? item.pinToMobileBar) : false,
        };
      });

      const curDefaultOk = nextItems.some((m) => m.id === prev.defaultModule && m.visible);
      const fallbackDefault =
        nextItems.find((m) => m.visible && !PROTECTED_MENU_MODULES.includes(m.id))?.id || 'dashboard';

      return {
        ...prev,
        presetId: null,
        defaultModule: curDefaultOk ? prev.defaultModule : fallbackDefault,
        menuItems: nextItems,
      };
    });
    setDirty(true);
  };

  const toggleMobilePin = (id: ModuleId) => {
    const target = config.menuItems.find((m) => m.id === id);
    if (!target || !target.visible) return;
    const pinnedCount = config.menuItems.filter((m) => m.pinToMobileBar && m.visible).length;
    if (!target.pinToMobileBar && pinnedCount >= 4) {
      onToast('err', 'In der unteren Handy-Leiste sind maximal 4 angepinnte Buttons möglich (5. Button ist „Mehr“).');
      return;
    }
    updateMenuItem(id, { pinToMobileBar: !target.pinToMobileBar });
  };

  const moveItemByDelta = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= config.menuItems.length) return;
    setConfig((prev) => {
      const copy = [...prev.menuItems];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIdx, 0, moved);
      return {
        ...prev,
        presetId: null,
        menuItems: copy.map((m, idx) => ({ ...m, order: idx })),
      };
    });
    setDirty(true);
  };

  const reorderByDrag = (sourceId: ModuleId, targetId: ModuleId) => {
    if (sourceId === targetId) return;
    setConfig((prev) => {
      const copy = [...prev.menuItems];
      const fromIdx = copy.findIndex((m) => m.id === sourceId);
      const toIdx = copy.findIndex((m) => m.id === targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return {
        ...prev,
        presetId: null,
        menuItems: copy.map((m, idx) => ({ ...m, order: idx })),
      };
    });
    setDirty(true);
  };

  const updateText = (key: keyof WorkspaceTextOverrides, value: string) => {
    setConfig((prev) => ({
      ...prev,
      presetId: null,
      texts: {
        ...prev.texts,
        [key]: value,
      },
    }));
    setDirty(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/workspace', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          presetId: config.presetId ?? null,
          defaultModule: config.defaultModule,
          menuItems: config.menuItems.map((m, idx) => ({ ...m, order: idx })),
          texts: config.texts,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Menü-Anpassung konnte nicht gespeichert werden.');
        return;
      }
      setConfig(json.config);
      setDirty(false);
      window.dispatchEvent(new CustomEvent(WORKSPACE_CONFIG_CHANGED_EVENT, { detail: json.config }));
      onToast('ok', 'Menü, Überschriften & Buttons gespeichert — sofort für alle Benutzer aktiv!');
    } catch {
      onToast('err', 'Netzwerkfehler beim Speichern.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm('Menü-Reihenfolge, alle Button-Namen und Überschriften auf den Ponyhof-Standard zurücksetzen?')) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/workspace', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reset: true }),
      });
      const json = await res.json();
      if (!res.ok) {
        onToast('err', json.error || 'Zurücksetzen fehlgeschlagen.');
        return;
      }
      setConfig(json.config);
      setDirty(false);
      window.dispatchEvent(new CustomEvent(WORKSPACE_CONFIG_CHANGED_EVENT, { detail: json.config }));
      onToast('ok', 'Auf Standard-Konfiguration zurückgesetzt.');
    } catch {
      onToast('err', 'Netzwerkfehler beim Zurücksetzen.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-[#B8B8B8] dark:border-[#4A4A4A] p-10 text-center text-xs flex items-center justify-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-[#1473e6]" />
        <span>Lade Menü- &amp; Branding-Editor...</span>
      </div>
    );
  }

  const visiblePreviewItems = config.menuItems.filter((m) => m.visible);
  const pinnedMobileItems = visiblePreviewItems.filter((m) => m.pinToMobileBar).slice(0, 4);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#E6ECF5] dark:bg-[#1E2532] border-2 border-[#1473e6]/50 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-[#1473e6] text-white flex items-center justify-center shrink-0 shadow">
            <SlidersHorizontal className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-[#141414] dark:text-white flex flex-wrap items-center gap-2">
              <span>Interaktiver Menü-, Überschriften- &amp; Button-Editor</span>
              {dirty && (
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500 text-white">
                  Ungespeichert
                </span>
              )}
            </h2>
            <p className="text-xs text-[#555555] dark:text-[#A4B0C2]">
              Passe die gesamte Cloud flexibel für Reitvereine, Sportvereine, Ehrenamt oder Unternehmen an.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleReset()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#A8A8A8] dark:border-[#4B5568] bg-white dark:bg-[#252D3D] hover:border-rose-500 px-3 py-2 text-xs font-bold transition"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Standard</span>
          </button>
          <button
            type="button"
            disabled={saving || !dirty}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-45 text-white px-4 py-2 text-xs font-extrabold shadow-sm transition"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>{saving ? 'Speichert...' : 'Änderungen speichern'}</span>
          </button>
        </div>
      </div>

      {/* 1-KLICK VORLAGEN */}
      <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2C3038] border border-[#B8B8B8] dark:border-[#464C58] p-4 space-y-2.5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 text-[#333] dark:text-[#D5DCE6]">
            <Sparkles className="h-4 w-4 text-amber-500" />
            Schnellstart-Vorlagen (für andere Vereine &amp; Unternehmen)
          </h3>
          <span className="text-[11px] opacity-70">Jederzeit danach frei anpassbar</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
          {WORKSPACE_PRESETS.map((preset) => {
            const active = config.presetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`rounded-xl border-2 p-3 text-left transition flex flex-col justify-between gap-1.5 ${
                  active
                    ? 'bg-[#1473e6]/15 border-[#1473e6] shadow-sm'
                    : 'bg-white dark:bg-[#20242C] border-[#C4C4C4] dark:border-[#3D4452] hover:border-[#1473e6]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold flex items-center gap-1.5 text-[#141414] dark:text-white">
                    <span className="text-base">{preset.emoji}</span>
                    <span>{preset.name}</span>
                  </span>
                  {active && (
                    <span className="h-5 w-5 rounded-full bg-[#1473e6] text-white flex items-center justify-center shrink-0">
                      <Check className="h-3 w-3 stroke-[3]" />
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#555] dark:text-[#A3ACB9] leading-snug">
                  {preset.desc}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* UNTER-TABS */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSubTab('menu')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold border transition ${
            subTab === 'menu'
              ? 'bg-[#2E3238] text-white border-[#2E3238] dark:bg-[#1473e6] dark:border-[#1473e6] shadow-sm'
              : 'bg-[#E4E4E4] dark:bg-[#2C3038] border-[#B8B8B8] dark:border-[#464C58]'
          }`}
        >
          <LayoutGrid className="h-4 w-4" />
          <span>Menü, Reihenfolge &amp; Handy-Leiste</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('texts')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold border transition ${
            subTab === 'texts'
              ? 'bg-[#2E3238] text-white border-[#2E3238] dark:bg-[#1473e6] dark:border-[#1473e6] shadow-sm'
              : 'bg-[#E4E4E4] dark:bg-[#2C3038] border-[#B8B8B8] dark:border-[#464C58]'
          }`}
        >
          <Type className="h-4 w-4" />
          <span>Überschriften &amp; Buttons umbenennen</span>
        </button>
      </div>

      {/* TAB 1: MENUE-EDITOR + LIVE-VORSCHAU */}
      {subTab === 'menu' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-8 rounded-2xl bg-[#EDEDED] dark:bg-[#2C3038] border border-[#B8B8B8] dark:border-[#464C58] p-4 space-y-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#CCCCCC] dark:border-[#424854]">
              <div className="flex items-center gap-2 text-xs font-bold">
                <Home className="h-4 w-4 text-[#1473e6]" />
                <span>Standard-Startseite nach Login:</span>
              </div>
              <select
                value={config.defaultModule}
                onChange={(e) => {
                  setConfig((prev) => ({
                    ...prev,
                    presetId: null,
                    defaultModule: e.target.value as ModuleId,
                  }));
                  setDirty(true);
                }}
                className="rounded-lg border border-[#A8A8A8] dark:border-[#525866] bg-white dark:bg-[#1E222A] px-3 py-1.5 text-xs font-bold"
              >
                {visiblePreviewItems.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-[11px] text-[#555] dark:text-[#A3ACB9] flex flex-wrap items-center justify-between gap-2">
              <span>
                Ziehe Einträge am <strong>Griff (⋮⋮)</strong> oder nutze die Pfeile zum Sortieren.
              </span>
              <span className="font-bold">
                Handy-Leiste: {pinnedMobileItems.length} / 4 angepinnt
              </span>
            </div>

            <div className="space-y-2">
              {config.menuItems.map((item, idx) => {
                const Icon = MODULE_ICON_MAP[item.id] || LayoutGrid;
                const isProtected = PROTECTED_MENU_MODULES.includes(item.id);
                const isOver = dragOverId === item.id && dragId !== item.id;

                return (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={() => setDragId(item.id)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverId !== item.id) setDragOverId(item.id);
                    }}
                    onDragLeave={() => {
                      if (dragOverId === item.id) setDragOverId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragId) reorderByDrag(dragId, item.id);
                      setDragId(null);
                      setDragOverId(null);
                    }}
                    onDragEnd={() => {
                      setDragId(null);
                      setDragOverId(null);
                    }}
                    className={`rounded-xl border p-2.5 transition ${
                      isOver
                        ? 'border-[#1473e6] ring-2 ring-[#1473e6] bg-[#1473e6]/10'
                        : item.visible
                        ? 'bg-white dark:bg-[#20242C] border-[#C4C4C4] dark:border-[#3D4452]'
                        : 'bg-[#E2E2E2]/70 dark:bg-[#1B1E24]/70 border-dashed border-[#B0B0B0] dark:border-[#383E4A] opacity-65'
                    }`}
                  >
                    <div className="flex flex-wrap lg:flex-nowrap items-center gap-2">
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className="p-1 text-[#777] cursor-grab active:cursor-grabbing"
                          title="Zum Verschieben ziehen"
                        >
                          <GripVertical className="h-4 w-4" />
                        </span>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveItemByDelta(idx, -1)}
                          className="p-1 rounded border border-[#C0C0C0] dark:border-[#4A505E] disabled:opacity-30 hover:border-[#1473e6]"
                          title="Nach oben"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === config.menuItems.length - 1}
                          onClick={() => moveItemByDelta(idx, 1)}
                          className="p-1 rounded border border-[#C0C0C0] dark:border-[#4A505E] disabled:opacity-30 hover:border-[#1473e6]"
                          title="Nach unten"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2 min-w-[140px]">
                        <div className="h-8 w-8 rounded-lg bg-[#1473e6]/15 text-[#1473e6] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[10.5px] font-mono font-bold opacity-60">{item.id}</div>
                          <div className="text-[10px] opacity-70 truncate max-w-[140px]">
                            {MODULE_DESC_MAP[item.id]}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 flex-1 min-w-[220px]">
                        <input
                          type="text"
                          value={item.label}
                          onChange={(e) => updateMenuItem(item.id, { label: e.target.value })}
                          placeholder="Menü-Name"
                          title="Langer Name (Seitenleiste & Desktop)"
                          className="rounded-lg border border-[#BDBDBD] dark:border-[#4A505E] bg-[#F8F8F8] dark:bg-[#171B22] px-2.5 py-1.5 text-xs font-bold outline-none focus:border-[#1473e6]"
                        />
                        <input
                          type="text"
                          value={item.shortLabel}
                          onChange={(e) => updateMenuItem(item.id, { shortLabel: e.target.value })}
                          placeholder="Kurzname"
                          title="Kurzname (Topbar & Handy-Leiste)"
                          className="rounded-lg border border-[#BDBDBD] dark:border-[#4A505E] bg-[#F8F8F8] dark:bg-[#171B22] px-2.5 py-1.5 text-xs font-semibold outline-none focus:border-[#1473e6]"
                        />
                        <input
                          type="text"
                          value={item.mobileTitle}
                          onChange={(e) => updateMenuItem(item.id, { mobileTitle: e.target.value })}
                          placeholder="Handy-Titel"
                          title="Überschrift oben auf dem Smartphone"
                          className="rounded-lg border border-[#BDBDBD] dark:border-[#4A505E] bg-[#F8F8F8] dark:bg-[#171B22] px-2.5 py-1.5 text-xs outline-none focus:border-[#1473e6]"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={!item.visible}
                          onClick={() => toggleMobilePin(item.id)}
                          title={
                            item.pinToMobileBar
                              ? 'Aus der unteren Smartphone-Leiste entfernen'
                              : 'In der unteren Smartphone-Leiste anpinnen (max. 4)'
                          }
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold border transition disabled:opacity-35 ${
                            item.pinToMobileBar
                              ? 'bg-[#1473e6] text-white border-[#1473e6]'
                              : 'bg-[#EFEFEF] dark:bg-[#292E38] border-[#BDBDBD] dark:border-[#484F5E]'
                          }`}
                        >
                          <Smartphone className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Pin</span>
                        </button>

                        {isProtected ? (
                          <span
                            title="Aus Sicherheitsgründen immer sichtbar"
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold bg-black/8 dark:bg-white/10 opacity-75"
                          >
                            <Lock className="h-3.5 w-3.5" />
                            <span>Fix</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => updateMenuItem(item.id, { visible: !item.visible })}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold border transition ${
                              item.visible
                                ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40 hover:bg-emerald-600/25'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40 hover:bg-rose-500/25'
                            }`}
                          >
                            {item.visible ? (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                <span>Aktiv</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="h-3.5 w-3.5" />
                                <span>Aus</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* LIVE-VORSCHAU */}
          <div className="xl:col-span-4 space-y-4">
            <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2C3038] border border-[#B8B8B8] dark:border-[#464C58] p-4 space-y-3 shadow-sm">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#555] dark:text-[#A3ACB9]">
                Live-Vorschau: Desktop-Menü
              </div>

              <div className="rounded-xl overflow-hidden border border-[#A8A8A8] dark:border-[#424854] bg-[#E2E2E2] dark:bg-[#242830]">
                <div className="px-3 py-2.5 bg-[#D4D4D4] dark:bg-[#1B1E24] border-b border-[#B4B4B4] dark:border-[#3A404C] flex items-center gap-2">
                  <HRBrandLogo className="h-7 w-7 rounded-lg shrink-0" />
                  <div className="min-w-0 leading-tight">
                    <div className="text-xs font-extrabold truncate text-[#141414] dark:text-white">
                      {config.texts.appName}
                    </div>
                    <div className="text-[10px] opacity-70 truncate">
                      {config.texts.appSubtitle}
                    </div>
                  </div>
                </div>

                <div className="p-2 space-y-0.5">
                  <div className="px-2 py-1 text-[9.5px] font-bold uppercase tracking-wider opacity-60">
                    {config.texts.sidebarHeader}
                  </div>
                  {visiblePreviewItems.map((m) => {
                    const Icon = MODULE_ICON_MAP[m.id] || LayoutGrid;
                    const isStart = m.id === config.defaultModule;
                    return (
                      <div
                        key={m.id}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold ${
                          isStart
                            ? 'bg-[#2E3238] text-white dark:bg-[#1473e6]'
                            : 'text-[#333] dark:text-[#D0D5DF]'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{m.label}</span>
                        </span>
                        {isStart && (
                          <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-white/20 shrink-0">
                            Start
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2C3038] border border-[#B8B8B8] dark:border-[#464C58] p-4 space-y-2.5 shadow-sm">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#555] dark:text-[#A3ACB9]">
                Live-Vorschau: Smartphone-Leiste
              </div>
              <div className="rounded-2xl bg-[#C8C8C8] dark:bg-[#161920] border border-[#A8A8A8] dark:border-[#3A404C] p-1.5 grid grid-cols-5 gap-1">
                {pinnedMobileItems.map((m, idx) => {
                  const Icon = MODULE_ICON_MAP[m.id] || LayoutGrid;
                  return (
                    <div
                      key={m.id}
                      className={`rounded-xl py-1.5 px-1 flex flex-col items-center justify-center gap-0.5 text-center ${
                        idx === 0
                          ? 'bg-[#1473e6] text-white'
                          : 'text-[#222] dark:text-[#CBD5E1]'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="text-[9.5px] font-extrabold truncate max-w-full">
                        {m.shortLabel}
                      </span>
                    </div>
                  );
                })}
                <div className="rounded-xl py-1.5 px-1 flex flex-col items-center justify-center gap-0.5 text-[#222] dark:text-[#CBD5E1]">
                  <LayoutGrid className="h-4 w-4 shrink-0" />
                  <span className="text-[9.5px] font-extrabold">Mehr</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: UEBERSCHRIFTEN & BUTTONS */}
      {subTab === 'texts' && (
        <div className="space-y-4">
          {TEXT_GROUPS.map((group) => (
            <div
              key={group.title}
              className="rounded-2xl bg-[#EDEDED] dark:bg-[#2C3038] border border-[#B8B8B8] dark:border-[#464C58] p-4 space-y-3 shadow-sm"
            >
              <div>
                <h3 className="text-sm font-extrabold text-[#141414] dark:text-white">
                  {group.title}
                </h3>
                <p className="text-[11px] text-[#555] dark:text-[#A3ACB9]">{group.desc}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {group.fields.map((field) => (
                  <div key={field.key} className={field.wide ? 'md:col-span-2' : ''}>
                    <label className="block font-bold mb-1 text-[#333] dark:text-[#D5DCE6]">
                      {field.label}
                    </label>
                    <input
                      type="text"
                      value={config.texts[field.key] || ''}
                      onChange={(e) => updateText(field.key, e.target.value)}
                      placeholder={field.placeholder}
                      className="w-full rounded-xl border border-[#B0B0B0] dark:border-[#4A505E] bg-white dark:bg-[#1B1F27] px-3 py-2 text-xs font-semibold outline-none focus:border-[#1473e6]"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {dirty && (
        <div className="sticky bottom-3 z-20 rounded-2xl bg-[#1473e6] text-white px-4 py-3 shadow-2xl flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-extrabold">
            Du hast ungespeicherte Änderungen an Menü, Überschriften oder Buttons.
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white text-[#1473e6] px-4 py-2 text-xs font-black shadow-sm transition"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>{saving ? 'Speichert...' : 'Jetzt speichern'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
