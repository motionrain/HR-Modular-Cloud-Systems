'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Award,
  BarChart3,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  HorseSkillBoardResponse,
  HorseSkillCategoryId,
  HorseSkillProfile,
  HorseSkillTierCode,
  HorseSkillTimeRange,
  HorseSkillXpConfig,
  PonyCareMood,
  PublicUser,
  WorkspaceCustomizationConfig,
} from '@/types';
import {
  DEFAULT_HORSE_SKILL_CONFIG,
  DIFFICULTY_META,
  HORSE_SKILL_CATEGORIES,
  HORSE_SKILL_PACING_PRESETS,
  HORSE_SKILL_TIERS,
  xpPerLevelInTier,
  xpThresholdForTierLevel,
} from '@/lib/horse-skills';
import { formatYmdShortDe, PONY_CARE_MOOD_MAP, PONY_CARE_MOODS } from '@/lib/pony';
import { subscribeRealtimeTopics } from '@/lib/realtime-client';
import {
  HorseCategoryDonut,
  HorseRadarChart,
  HorseTrendChart,
} from '@/components/pony/HorseSkillCharts';
import { IconHorseSkills } from '@/components/icons/HRIcons';
import { BoardViewTab, HorseSkillMobileView } from '@/components/pony/HorseSkillMobileView';
import { PonyHorsesModal } from '@/components/pony/PonyHorsesModal';
import { DEFAULT_WORKSPACE_TEXTS } from '@/lib/workspace-config';

const RANGE_OPTIONS: Array<{ id: HorseSkillTimeRange; label: string }> = [
  { id: '30d', label: '30 Tage' },
  { id: '90d', label: '90 Tage' },
  { id: '365d', label: '12 Monate' },
  { id: 'all', label: 'Gesamt' },
];

function formatNumberDe(n: number): string {
  return n.toLocaleString('de-DE');
}

export function HorseSkillBoardModule({
  user,
  workspaceConfig,
}: {
  user: PublicUser;
  workspaceConfig?: WorkspaceCustomizationConfig;
}) {
  const wsTexts = workspaceConfig?.texts || DEFAULT_WORKSPACE_TEXTS;
  const isRoleAdmin = user.role === 'admin';

  const [range, setRange] = useState<HorseSkillTimeRange>('all');
  const [boardTab, setBoardTab] = useState<BoardViewTab>('analyze');
  const [data, setData] = useState<HorseSkillBoardResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedHorseId, setSelectedHorseId] = useState<string>('');
  const [compareHorseId, setCompareHorseId] = useState<string>('');

  // Protokoll-Filter ("Was das Pferd alles gemacht hat")
  const [sessionCatFilter, setSessionCatFilter] = useState<'all' | HorseSkillCategoryId>('all');
  const [sessionSearch, setSessionSearch] = useState<string>('');

  // Admin Bild-Upload, Pferdeverwaltung & XP-Konfiguration
  const [uploadingHorseId, setUploadingHorseId] = useState<string | null>(null);
  const [horsesModalOpen, setHorsesModalOpen] = useState<boolean>(false);
  const [draftConfig, setDraftConfig] = useState<HorseSkillXpConfig | null>(null);
  const [configDirty, setConfigDirty] = useState<boolean>(false);
  const [savingConfig, setSavingConfig] = useState<boolean>(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetHorseIdRef = useRef<string | null>(null);

  const showToast = useCallback((ok: boolean, text: string) => {
    setToast({ ok, text });
    window.setTimeout(() => {
      setToast((cur) => (cur?.text === text ? null : cur));
    }, 5000);
  }, []);

  const loadBoard = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/pony/skillboard?range=${encodeURIComponent(range)}&_t=${Date.now()}`,
          { cache: 'no-store' }
        );
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || 'Horse Skill Board konnte nicht geladen werden.');
          return;
        }
        setData(json);
        if (json.config) {
          setDraftConfig((prev) => (prev && configDirty ? prev : json.config));
        }
        const list: HorseSkillProfile[] = json.horses || [];
        setSelectedHorseId((prev) => {
          if (prev && list.some((h) => h.horse._id === prev)) return prev;
          return list[0]?.horse._id || '';
        });
      } catch {
        setError('Verbindungsfehler beim Laden des Horse Skill Boards.');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [range, configDirty]
  );

  useEffect(() => {
    void loadBoard();
    const onRealtime = () => void loadBoard(true);
    const unsub = subscribeRealtimeTopics(['pony'], onRealtime, 300);
    return () => unsub();
  }, [loadBoard]);

  const isAdmin = isRoleAdmin && (data ? Boolean(data.canEditConfig) : true);
  const horses = useMemo(() => data?.horses || [], [data?.horses]);

  const selectedProfile = useMemo(() => {
    if (horses.length === 0) return null;
    return horses.find((h) => h.horse._id === selectedHorseId) || horses[0];
  }, [horses, selectedHorseId]);

  const compareProfile = useMemo(() => {
    if (!compareHorseId || !selectedProfile) return null;
    if (compareHorseId === selectedProfile.horse._id) return null;
    return horses.find((h) => h.horse._id === compareHorseId) || null;
  }, [horses, compareHorseId, selectedProfile]);

  const leaderboard = useMemo(
    () =>
      [...horses].sort(
        (a, b) => b.allTimeXp - a.allTimeXp || b.allTimeSessionsCount - a.allTimeSessionsCount
      ),
    [horses]
  );

  const filteredSessions = useMemo(() => {
    if (!selectedProfile) return [];
    const q = sessionSearch.trim().toLowerCase();
    return selectedProfile.recentSessions.filter((s) => {
      if (
        sessionCatFilter !== 'all' &&
        !s.activities.some((a) => a.category === sessionCatFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.carerName.toLowerCase().includes(q) ||
        (s.note || '').toLowerCase().includes(q) ||
        s.activities.some((a) => a.label.toLowerCase().includes(q)) ||
        formatYmdShortDe(s.date).includes(q)
      );
    });
  }, [selectedProfile, sessionCatFilter, sessionSearch]);

  const updateDraftActivityXp = (key: string, val: number) => {
    const clean = Math.max(0, Math.min(250, Math.round(Number.isFinite(val) ? val : 0)));
    setDraftConfig((prev) => {
      const base = prev || data?.config || DEFAULT_HORSE_SKILL_CONFIG;
      return {
        ...base,
        activityXp: { ...base.activityXp, [key]: clean },
      };
    });
    setConfigDirty(true);
  };

  const updateDraftMoodXp = (mood: PonyCareMood, val: number) => {
    const clean = Math.max(0, Math.min(50, Math.round(Number.isFinite(val) ? val : 0)));
    setDraftConfig((prev) => {
      const base = prev || data?.config || DEFAULT_HORSE_SKILL_CONFIG;
      return {
        ...base,
        moodBonusXp: { ...base.moodBonusXp, [mood]: clean },
      };
    });
    setConfigDirty(true);
  };

  const updateDraftCurveField = (
    field: 'levelBaseXp' | 'levelStepXp' | 'maxXpPerSession',
    val: number
  ) => {
    const limits =
      field === 'levelBaseXp'
        ? [5, 500]
        : field === 'levelStepXp'
        ? [0, 500]
        : [0, 250];
    const clean = Math.max(
      limits[0],
      Math.min(limits[1], Math.round(Number.isFinite(val) ? val : limits[0]))
    );
    setDraftConfig((prev) => {
      const base = prev || data?.config || DEFAULT_HORSE_SKILL_CONFIG;
      return { ...base, [field]: clean };
    });
    setConfigDirty(true);
  };

  const applyPacingPreset = (preset: (typeof HORSE_SKILL_PACING_PRESETS)[number]) => {
    setDraftConfig((prev) => {
      const base = prev || data?.config || DEFAULT_HORSE_SKILL_CONFIG;
      return {
        ...base,
        levelBaseXp: preset.levelBaseXp,
        levelStepXp: preset.levelStepXp,
        maxXpPerSession: preset.maxXpPerSession,
      };
    });
    setConfigDirty(true);
  };

  const handleSaveXpConfig = async () => {
    if (!isAdmin || !draftConfig) return;
    setSavingConfig(true);
    try {
      const res = await fetch('/api/pony/skillboard/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          activityXp: draftConfig.activityXp,
          moodBonusXp: draftConfig.moodBonusXp,
          levelBaseXp: draftConfig.levelBaseXp,
          levelStepXp: draftConfig.levelStepXp,
          maxXpPerSession: draftConfig.maxXpPerSession,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(false, json.error || 'XP-Einstellungen konnten nicht gespeichert werden.');
        return;
      }
      setDraftConfig(json.config);
      setConfigDirty(false);
      showToast(true, 'XP-Punkte & Level-Kurve gespeichert — alle Pferde-Level wurden neu berechnet!');
      await loadBoard(true);
    } catch {
      showToast(false, 'Netzwerkfehler beim Speichern der XP-Regeln.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleResetXpConfig = async () => {
    if (!isAdmin) return;
    if (!window.confirm('Alle XP-Punkte und die Level-Kurve auf die ausgewogenen Standardwerte zurücksetzen?')) {
      return;
    }
    setSavingConfig(true);
    try {
      const res = await fetch('/api/pony/skillboard/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reset: true }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(false, json.error || 'Zurücksetzen fehlgeschlagen.');
        return;
      }
      setDraftConfig(json.config);
      setConfigDirty(false);
      showToast(true, 'XP-Regeln auf Standardwerte zurückgesetzt.');
      await loadBoard(true);
    } catch {
      showToast(false, 'Netzwerkfehler beim Zurücksetzen.');
    } finally {
      setSavingConfig(false);
    }
  };

  const triggerAdminImageUpload = (horseId: string) => {
    if (!isAdmin) return;
    uploadTargetHorseIdRef.current = horseId;
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleImageFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const horseId = uploadTargetHorseIdRef.current;
    if (!file || !horseId || !isAdmin) return;

    setUploadingHorseId(horseId);
    try {
      const fd = new FormData();
      fd.append('horseId', horseId);
      fd.append('image', file);
      const res = await fetch('/api/pony/horses/image', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(false, json.error || 'Bild konnte nicht hochgeladen werden.');
        return;
      }
      showToast(true, 'Pferdebild erfolgreich aktualisiert!');
      await loadBoard(true);
    } catch {
      showToast(false, 'Netzwerkfehler beim Hochladen des Pferdebildes.');
    } finally {
      setUploadingHorseId(null);
      uploadTargetHorseIdRef.current = null;
    }
  };

  const handleDeleteHorseImage = async (horseId: string, horseName: string) => {
    if (!isAdmin) return;
    if (!window.confirm(`Hochgeladenes Bild von „${horseName}“ entfernen?`)) return;
    setUploadingHorseId(horseId);
    try {
      const res = await fetch(`/api/pony/horses/image?horseId=${encodeURIComponent(horseId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        showToast(false, json.error || 'Bild konnte nicht entfernt werden.');
        return;
      }
      showToast(true, `Bild von ${horseName} entfernt.`);
      await loadBoard(true);
    } finally {
      setUploadingHorseId(null);
    }
  };

  const handleDeleteHorse = async (horseId: string, horseName: string) => {
    if (!isAdmin) return;
    if (
      !window.confirm(
        `„${horseName}“ wirklich aus dem Skill Board und dem Einsatzplan entfernen? Alle Einträge dieses Profils werden dabei ebenfalls gelöscht.`
      )
    ) {
      return;
    }
    try {
      const res = await fetch(`/api/pony/horses?id=${encodeURIComponent(horseId)}`, {
        method: 'DELETE',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(false, json.error || 'Entfernen fehlgeschlagen.');
        return;
      }
      if (compareHorseId === horseId) setCompareHorseId('');
      showToast(true, `„${horseName}“ wurde entfernt.`);
      await loadBoard(true);
    } catch {
      showToast(false, 'Netzwerkfehler beim Entfernen.');
    }
  };

  const toggleCompareWith = (horseId: string) => {
    if (!selectedProfile) return;
    if (horseId === selectedProfile.horse._id) {
      setCompareHorseId('');
      return;
    }
    setCompareHorseId((prev) => (prev === horseId ? '' : horseId));
  };

  const handleSwapCompare = () => {
    if (!selectedProfile) return;
    const other =
      compareProfile || horses.find((h) => h.horse._id !== selectedProfile.horse._id) || null;
    if (!other) return;
    const prevA = selectedProfile.horse._id;
    setSelectedHorseId(other.horse._id);
    setCompareHorseId(prevA);
  };

  const activeCfg: HorseSkillXpConfig =
    isAdmin && draftConfig
      ? draftConfig
      : data?.config || DEFAULT_HORSE_SKILL_CONFIG;

  return (
    <div className="w-full space-y-3.5 pb-4">
      {/* Verstecktes Upload-Feld (nur Admin) */}
      {isAdmin && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => void handleImageFileSelected(e)}
        />
      )}

      {/* ====================================================================
          DESKTOP KOPFLEISTE (nur >= md — Smartphone hat eigene native Ansicht)
         ==================================================================== */}
      <div className="hidden md:flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#E6E6E6] dark:bg-[#1E232D] border border-[#B8B8B8] dark:border-[#343C4C] px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#6366F1] to-[#862FE4] text-white flex items-center justify-center shadow shrink-0">
            <IconHorseSkills className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold text-[#1E1E1E] dark:text-white leading-tight">
                {wsTexts.skillboardTitle}
              </h1>
              <span className="inline-flex items-center gap-1 text-[10.5px] font-extrabold px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/35">
                <Zap className="h-3 w-3" /> {wsTexts.skillboardLiveBadge}
              </span>
              {!isAdmin && (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-black/8 dark:bg-white/10 text-[#555] dark:text-[#B5BDCB]">
                  Analyse &amp; Vergleich
                </span>
              )}
            </div>
            <p className="text-[11.5px] text-[#555555] dark:text-[#9AA4B5] truncate">
              {wsTexts.skillboardSubtitle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Modus-Tabs */}
          <div className="inline-flex rounded-xl bg-[#D4D4D4] dark:bg-[#141820] p-0.5 border border-[#B4B4B4] dark:border-[#323A4A]">
            {(
              [
                ['analyze', wsTexts.skillboardAnalyzeTab, Activity],
                ['compare', wsTexts.skillboardCompareTab, BarChart3],
                ['xp-table', wsTexts.skillboardRulesTab, Award],
              ] as Array<[BoardViewTab, string, React.ComponentType<{ className?: string }>]>
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setBoardTab(id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  boardTab === id
                    ? 'bg-[#2E3238] text-white dark:bg-[#1473e6] shadow-sm'
                    : 'text-[#3A3A3A] dark:text-[#B8C0CE] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Zeitraum-Umschalter (bei Analyse & Vergleich) */}
          {boardTab !== 'xp-table' && (
            <div className="inline-flex rounded-xl bg-[#D4D4D4] dark:bg-[#141820] p-0.5 border border-[#B4B4B4] dark:border-[#323A4A]">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRange(opt.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition ${
                    range === opt.id
                      ? 'bg-[#1473e6] text-white shadow-sm'
                      : 'text-[#3A3A3A] dark:text-[#B8C0CE] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => setHorsesModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white px-3 py-1.5 text-xs font-extrabold shadow-sm transition"
              title="Pferde / Einträge hinzufügen, umbenennen, sortieren oder entfernen"
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span>{wsTexts.skillboardManageBtn}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void loadBoard()}
            className="p-2 rounded-xl border border-[#B0B0B0] dark:border-[#3B4354] bg-[#F2F2F2] dark:bg-[#252B37] hover:border-[#1473e6] transition"
            title="Skill Board aktualisieren"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Toast & Fehler */}
      {toast && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-bold border flex items-center gap-2 ${
            toast.ok
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200'
          }`}
        >
          {toast.ok ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-400 px-4 py-3 text-xs font-semibold text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* ====================================================================
          ALLE PFERDE AUF EINEN BLICK (Hummel, Gusti, Murmel, Bella, Lotti)
         ==================================================================== */}
      {loading && !data ? (
        <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1E232D] border border-[#BDBDBD] dark:border-[#343C4C] p-12 text-center text-xs text-[#666] dark:text-[#9CA3AF] flex items-center justify-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-[#1473e6]" />
          <span>Berechne Pferde-XP &amp; Trainingsanalyse aus der Pony-Plan Doku...</span>
        </div>
      ) : data ? (
        <>
          {/* DEDIZIERTE SMARTPHONE-ANSICHT (< md) */}
          <HorseSkillMobileView
            isAdmin={isAdmin}
            data={data}
            loading={loading}
            range={range}
            onRangeChange={setRange}
            boardTab={boardTab}
            onBoardTabChange={setBoardTab}
            onRefresh={() => void loadBoard()}
            horses={horses}
            leaderboard={leaderboard}
            selectedProfile={selectedProfile}
            compareProfile={compareProfile}
            onSelectHorse={setSelectedHorseId}
            onCompareHorseChange={setCompareHorseId}
            onSwapCompare={handleSwapCompare}
            uploadingHorseId={uploadingHorseId}
            onTriggerImageUpload={triggerAdminImageUpload}
            onDeleteHorseImage={(id, name) => void handleDeleteHorseImage(id, name)}
            onOpenManageHorses={() => setHorsesModalOpen(true)}
            onDeleteHorse={(id, name) => void handleDeleteHorse(id, name)}
            tabLabels={{
              analyze: wsTexts.skillboardAnalyzeTab,
              compare: wsTexts.skillboardCompareTab,
              rules: wsTexts.skillboardRulesTab,
            }}
            manageBtnLabel={wsTexts.skillboardManageBtn}
            activeCfg={activeCfg}
            configDirty={configDirty}
            savingConfig={savingConfig}
            onUpdateActivityXp={updateDraftActivityXp}
            onUpdateMoodXp={updateDraftMoodXp}
            onUpdateCurveField={updateDraftCurveField}
            onApplyPreset={applyPacingPreset}
            onSaveConfig={() => void handleSaveXpConfig()}
            onResetConfig={() => void handleResetXpConfig()}
          />

          {/* DESKTOP STUDIO-ANSICHT (>= md) */}
          <div className="hidden md:block space-y-3.5">
          {boardTab === 'analyze' && horses.length === 0 && (
            <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-dashed border-[#B4B4B4] dark:border-[#343C4C] p-10 text-center space-y-3">
              <p className="text-sm font-bold opacity-85">
                Noch keine Einträge im {wsTexts.skillboardTitle} vorhanden.
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setHorsesModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white px-4 py-2 text-xs font-extrabold shadow-sm"
                >
                  <Plus className="h-4 w-4" />
                  <span>{wsTexts.skillboardManageBtn}</span>
                </button>
              )}
            </div>
          )}

          {(boardTab === 'analyze' || boardTab === 'compare') && horses.length > 0 && (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            {horses.map((profile) => {
              const { horse } = profile;
              const isSelected = selectedProfile?.horse._id === horse._id;
              const effectiveCompareId =
                compareProfile?.horse._id ||
                (boardTab === 'compare'
                  ? horses.find((h) => h.horse._id !== selectedProfile?.horse._id)?.horse._id || ''
                  : '');
              const isCompared = Boolean(effectiveCompareId && effectiveCompareId === horse._id);
              const isUploading = uploadingHorseId === horse._id;
              const topNeed = profile.recommendations.find((r) => r.priority === 'hoch');

              return (
                <div
                  key={horse._id}
                  onClick={() => setSelectedHorseId(horse._id)}
                  style={{
                    borderColor: isSelected
                      ? horse.colorHex
                      : isCompared
                      ? '#F472B6'
                      : undefined,
                    boxShadow: isSelected
                      ? `0 0 0 1px ${horse.colorHex}, 0 8px 24px -8px ${horse.colorHex}55`
                      : undefined,
                  }}
                  className={`relative rounded-2xl border-2 p-3 transition cursor-pointer flex flex-col justify-between gap-2.5 overflow-hidden ${
                    isSelected
                      ? 'bg-white dark:bg-[#1C2330]'
                      : 'bg-[#EFEFEF] dark:bg-[#1B202A] border-[#C2C2C2] dark:border-[#303746] hover:border-[#1473e6]/70'
                  }`}
                >
                  {/* Dezenter Farbakzent oben */}
                  <div
                    className="absolute inset-x-0 top-0 h-1"
                    style={{ backgroundColor: horse.colorHex }}
                  />

                  {/* Kopf: Pferde-Bild + Name + Level + Rang */}
                  <div className="flex items-start gap-2.5 pt-0.5">
                    <div className="relative h-14 w-14 rounded-xl overflow-hidden border-2 shrink-0 bg-[#E0E0E0] dark:bg-[#272E3C] flex items-center justify-center shadow-sm"
                      style={{ borderColor: horse.colorHex }}
                    >
                      {horse.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={horse.imageUrl}
                          alt={horse.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span
                          className="text-xl font-black text-white w-full h-full flex items-center justify-center"
                          style={{
                            background: `linear-gradient(135deg, ${horse.colorHex}, #1e293b)`,
                          }}
                        >
                          {horse.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}

                      {/* Admin-Only Foto-Upload Button */}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            triggerAdminImageUpload(horse._id);
                          }}
                          disabled={isUploading}
                          title={`Bild für ${horse.name} hochladen (nur Admin)`}
                          className="absolute inset-0 bg-black/55 opacity-0 hover:opacity-100 focus:opacity-100 transition flex items-center justify-center text-white"
                        >
                          {isUploading ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Camera className="h-4 w-4" />
                          )}
                        </button>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <h2 className="text-sm font-black text-[#141414] dark:text-white truncate">
                          {horse.name}
                        </h2>
                        <span
                          className="text-[10px] font-black px-1.5 py-0.5 rounded-md text-white shrink-0"
                          style={{ backgroundColor: horse.colorHex }}
                        >
                          #{profile.rankPosition}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                        <span
                          style={{ backgroundColor: profile.tierColorHex }}
                          className="inline-flex items-center px-1.5 py-0.5 rounded text-[10.5px] font-black text-white leading-none shadow-sm shrink-0"
                          title={`Stufe ${profile.tier} – Level ${profile.tierLevel} von 100`}
                        >
                          {profile.tierBadgeLabel}
                        </span>
                        <span className="text-[11px] font-bold text-[#1473e6] dark:text-[#7DD3FC] truncate">
                          {profile.tierTitle}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 mt-1 text-[10.5px] text-[#555555] dark:text-[#9CA3AF]">
                        <span>{profile.sessionsCount} Einh.</span>
                        <span>•</span>
                        <span>
                          {profile.moodScorePct !== null
                            ? `Wohlfühl ${profile.moodScorePct}%`
                            : 'Noch keine Doku'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Mini-Kennzahlen */}
                  <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
                    <div className="rounded-lg bg-black/5 dark:bg-black/25 px-2 py-1">
                      <div className="text-[9.5px] uppercase tracking-wider opacity-65">Zuletzt</div>
                      <div className="font-bold truncate">
                        {profile.lastTrainedDate
                          ? profile.daysSinceLastTrained === 0
                            ? 'Heute'
                            : profile.daysSinceLastTrained === 1
                            ? 'Gestern'
                            : `vor ${profile.daysSinceLastTrained} T.`
                          : '—'}
                      </div>
                    </div>
                    <div className="rounded-lg bg-black/5 dark:bg-black/25 px-2 py-1">
                      <div className="text-[9.5px] uppercase tracking-wider opacity-65">Balance</div>
                      <div className="font-bold text-emerald-700 dark:text-emerald-300">
                        {profile.balanceScorePct}%
                      </div>
                    </div>
                  </div>

                  {/* XP-Balken zum naechsten Level */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-black text-[#1E1E1E] dark:text-amber-300">
                        {formatNumberDe(profile.allTimeXp)} XP
                      </span>
                      <span className="text-[10px] font-semibold text-[#666666] dark:text-[#9CA3AF]">
                        {profile.overallLevel >= profile.maxOverallLevel
                          ? 'MAX (A - 100)'
                          : `Ziel: ${formatNumberDe(profile.nextLevelXp)}`}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#D0D0D0] dark:bg-[#2B3242] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(4, profile.levelProgressPct)}%`,
                          background: `linear-gradient(90deg, ${horse.colorHex}, #38BDF8)`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Übungsbedarf-Teaser & Vergleichs-Toggle */}
                  <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-black/10 dark:border-white/10">
                    <span
                      className={`text-[10px] font-bold truncate ${
                        topNeed
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-emerald-700 dark:text-emerald-300'
                      }`}
                      title={topNeed ? topNeed.headline : 'Gut ausgeglichen'}
                    >
                      {topNeed ? `Üben: ${topNeed.categoryTitle}` : 'Ausgeglichen'}
                    </span>

                    <div className="flex items-center gap-1 shrink-0">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            triggerAdminImageUpload(horse._id);
                          }}
                          className="p-1 rounded-md bg-black/8 dark:bg-white/10 hover:bg-[#1473e6] hover:text-white transition"
                          title={`Bild für ${horse.name} hochladen`}
                        >
                          <Camera className="h-3 w-3" />
                        </button>
                      )}
                      {isAdmin && horse.imageUrl && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteHorseImage(horse._id, horse.name);
                          }}
                          className="p-1 rounded-md bg-black/8 dark:bg-white/10 hover:bg-amber-600 hover:text-white transition"
                          title={`Nur Bild von ${horse.name} entfernen`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteHorse(horse._id, horse.name);
                          }}
                          className="p-1 rounded-md bg-black/8 dark:bg-white/10 hover:bg-rose-600 hover:text-white transition"
                          title={`${horse.name} entfernen`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                      {!isSelected && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleCompareWith(horse._id);
                          }}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold transition ${
                            isCompared
                              ? 'bg-pink-600 text-white shadow-sm'
                              : 'bg-black/8 dark:bg-white/10 hover:bg-pink-600 hover:text-white'
                          }`}
                        >
                          {isCompared ? 'Vergleich ✓' : 'Vergl.'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          )}

          {/* ================================================================
              TAB 1: EINZEL-ANALYSE (mit optionalem 2. Pferd Vergleichs-Overlay)
             ================================================================ */}
          {boardTab === 'analyze' && selectedProfile && (
            <div className="space-y-3.5">
              {/* Haupt-Raster: Links Profil + Radar + Mood&Flow | Rechts Übungsbedarf + XP-Verteilung + Zeitverlauf + Rangliste */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
                {/* LINKE SPALTE (5/12) */}
                <div className="xl:col-span-5 space-y-3.5">
                  {/* Hero-Profilkarte (wie Screenshot 1) */}
                  <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-4 space-y-3.5 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="relative h-16 w-16 rounded-2xl overflow-hidden border-2 shrink-0 shadow"
                          style={{ borderColor: selectedProfile.horse.colorHex }}
                        >
                          {selectedProfile.horse.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={selectedProfile.horse.imageUrl}
                              alt={selectedProfile.horse.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div
                              className="h-full w-full flex items-center justify-center text-2xl font-black text-white"
                              style={{
                                background: `linear-gradient(135deg, ${selectedProfile.horse.colorHex}, #1e293b)`,
                              }}
                            >
                              {selectedProfile.horse.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => triggerAdminImageUpload(selectedProfile.horse._id)}
                              className="absolute inset-0 bg-black/55 opacity-0 hover:opacity-100 transition flex items-center justify-center text-white"
                              title="Pferdebild ändern (nur Admin)"
                            >
                              <Camera className="h-5 w-5" />
                            </button>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              style={{ backgroundColor: selectedProfile.tierColorHex }}
                              className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-black text-white leading-none shadow-sm"
                            >
                              {selectedProfile.tierBadgeLabel}
                            </span>
                            <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-300">
                              Stufe {selectedProfile.tier} • Lv.{selectedProfile.tierLevel}/100 • Rang #{selectedProfile.rankPosition}
                            </span>
                          </div>
                          <h2 className="text-xl font-black text-[#141414] dark:text-white leading-tight truncate mt-0.5">
                            {selectedProfile.horse.name}
                          </h2>
                          <div className="text-xs font-bold text-[#1473e6] dark:text-[#7DD3FC]">
                            „{selectedProfile.rankTitle}“
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-2xl font-black text-amber-600 dark:text-amber-300 leading-none">
                          {formatNumberDe(selectedProfile.allTimeXp)}
                        </div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#666] dark:text-[#9CA3AF] mt-0.5">
                          Gesamt-XP
                        </div>
                        {range !== 'all' && (
                          <div className="text-[10.5px] font-bold text-sky-600 dark:text-sky-400 mt-0.5">
                            +{formatNumberDe(selectedProfile.rangeXp)} im Zeitraum
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 7-Stufen-Fortschritt (G -> F -> E -> D -> C -> B -> A, je Level 1..100) */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[10.5px]">
                        <span className="font-extrabold uppercase tracking-wider text-[#555] dark:text-[#9CA3AF]">
                          Stufen-Aufstieg (G → A)
                        </span>
                        <span className="font-bold text-[#444] dark:text-[#CBD5E1]">
                          Gesamt-Lv. {selectedProfile.overallLevel} / {selectedProfile.maxOverallLevel}
                        </span>
                      </div>
                      <div className="grid grid-cols-7 gap-1">
                        {HORSE_SKILL_TIERS.map((t) => {
                          const completed = t.index < selectedProfile.tierIndex;
                          const active = t.index === selectedProfile.tierIndex;
                          return (
                            <div
                              key={t.code}
                              title={`Stufe ${t.code} (${t.title}) — Level 1–100`}
                              style={
                                active
                                  ? {
                                      backgroundColor: t.colorHex,
                                      borderColor: t.colorHex,
                                    }
                                  : completed
                                  ? {
                                      backgroundColor: `${t.colorHex}33`,
                                      borderColor: t.colorHex,
                                    }
                                  : undefined
                              }
                              className={`rounded-lg border px-1 py-1 text-center transition ${
                                active
                                  ? 'text-white shadow-sm'
                                  : completed
                                  ? 'text-[#141414] dark:text-white'
                                  : 'bg-black/5 dark:bg-white/5 border-[#C8C8C8] dark:border-[#343C4C] text-[#777] dark:text-[#6B7280]'
                              }`}
                            >
                              <div className="text-xs font-black leading-none">{t.code}</div>
                              <div className="text-[9px] font-bold leading-none mt-0.5 opacity-90">
                                {active
                                  ? `Lv.${selectedProfile.tierLevel}`
                                  : completed
                                  ? '100 ✓'
                                  : '0'}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* 3 KPI-Boxen */}
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl bg-white dark:bg-[#232936] border border-[#CCCCCC] dark:border-[#374052] p-2.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#666] dark:text-[#9CA3AF]">
                          Einheiten
                        </div>
                        <div className="text-base font-black text-[#141414] dark:text-white mt-0.5">
                          {selectedProfile.sessionsCount}
                        </div>
                        <div className="text-[10px] opacity-65">
                          {selectedProfile.allTimeSessionsCount} gesamt
                        </div>
                      </div>

                      <div className="rounded-xl bg-white dark:bg-[#232936] border border-[#CCCCCC] dark:border-[#374052] p-2.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#666] dark:text-[#9CA3AF]">
                          Wohlfühl
                        </div>
                        <div className="text-base font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                          {selectedProfile.moodScorePct !== null
                            ? `${selectedProfile.moodScorePct}%`
                            : '—'}
                        </div>
                        <div className="text-[10px] opacity-65">Ø Stimmung</div>
                      </div>

                      <div className="rounded-xl bg-white dark:bg-[#232936] border border-[#CCCCCC] dark:border-[#374052] p-2.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#666] dark:text-[#9CA3AF]">
                          Balance
                        </div>
                        <div className="text-base font-black text-sky-600 dark:text-sky-400 mt-0.5">
                          {selectedProfile.balanceScorePct}%
                        </div>
                        <div className="text-[10px] opacity-65">Vielseitigkeit</div>
                      </div>
                    </div>

                    {/* Skill-Radar + Vergleichs-Auswahl */}
                    <div className="pt-2 border-t border-[#CFCFCF] dark:border-[#303746] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 text-[#333] dark:text-[#D5DCE6]">
                          <Sparkles className="h-3.5 w-3.5 text-sky-500" />
                          Skill-Profil (5 Bereiche)
                        </span>
                        <select
                          value={compareHorseId}
                          onChange={(e) => setCompareHorseId(e.target.value)}
                          className="rounded-lg border border-[#B4B4B4] dark:border-[#3D4658] bg-white dark:bg-[#141820] px-2.5 py-1 text-[11px] font-bold"
                          aria-label="Mit anderem Pferd vergleichen"
                        >
                          <option value="">Vergleich: Aus</option>
                          {horses
                            .filter((h) => h.horse._id !== selectedProfile.horse._id)
                            .map((h) => (
                              <option key={h.horse._id} value={h.horse._id}>
                                vs. {h.horse.name} ({formatNumberDe(h.allTimeXp)} XP)
                              </option>
                            ))}
                        </select>
                      </div>

                      <HorseRadarChart
                        primaryName={selectedProfile.horse.name}
                        primaryColor={selectedProfile.horse.colorHex}
                        primaryImageUrl={selectedProfile.horse.imageUrl || null}
                        primaryCategories={selectedProfile.categories}
                        compareName={compareProfile?.horse.name || null}
                        compareColor={compareProfile ? '#F472B6' : null}
                        compareImageUrl={compareProfile?.horse.imageUrl || null}
                        compareCategories={compareProfile?.categories || null}
                      />

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 px-3 py-2">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                            Stärkster Bereich
                          </div>
                          <div className="font-extrabold text-sm mt-0.5 truncate">
                            {selectedProfile.strongestCategory
                              ? `${selectedProfile.strongestCategory.title} (${selectedProfile.strongestCategory.score}%)`
                              : 'Noch offen'}
                          </div>
                        </div>
                        <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 px-3 py-2">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                            Fokus / Übungsbedarf
                          </div>
                          <div className="font-extrabold text-sm mt-0.5 truncate">
                            {selectedProfile.weakestCategory
                              ? `${selectedProfile.weakestCategory.title} (${selectedProfile.weakestCategory.score}%)`
                              : 'Noch offen'}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Stimmung & Wohlfühl-Flow (wie Screenshot 2) */}
                  <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-4 space-y-3 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 text-[#333] dark:text-[#D5DCE6]">
                        <Activity className="h-4 w-4 text-emerald-500" />
                        Stimmung &amp; Trainings-Flow
                      </h3>
                      {selectedProfile.issueCount > 0 ? (
                        <span className="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40">
                          {selectedProfile.issueCount} Besonderheit(en)
                        </span>
                      ) : (
                        <span className="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35">
                          Stabil
                        </span>
                      )}
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <div>
                        <div className="flex justify-between font-bold mb-1">
                          <span>Wohlfühl-Score (Mood)</span>
                          <span className="text-emerald-600 dark:text-emerald-400">
                            {selectedProfile.moodScorePct !== null
                              ? `${selectedProfile.moodScorePct}%`
                              : 'Noch keine Bewertung'}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#D0D0D0] dark:bg-[#2B3242] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400"
                            style={{ width: `${selectedProfile.moodScorePct ?? 0}%` }}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between font-bold mb-1">
                          <span>Trainings-Balance</span>
                          <span className="text-indigo-600 dark:text-indigo-400">
                            {selectedProfile.balanceScorePct}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#D0D0D0] dark:bg-[#2B3242] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-400"
                            style={{ width: `${selectedProfile.balanceScorePct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Stimmungs-Verteilung */}
                    <div className="grid grid-cols-5 gap-1.5 pt-1">
                      {PONY_CARE_MOODS.map((m) => (
                        <div
                          key={m.key}
                          className="rounded-xl bg-white dark:bg-[#232936] border border-[#CCCCCC] dark:border-[#374052] py-1.5 px-1 text-center"
                          title={m.label}
                        >
                          <div className="text-base leading-none">{m.emoji}</div>
                          <div className="text-xs font-black mt-1">
                            {selectedProfile.moodCounts[m.key] || 0}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Top-Reiter / Betreuer fuer dieses Pferd */}
                    {selectedProfile.topCarers.length > 0 && (
                      <div className="pt-2 border-t border-[#CFCFCF] dark:border-[#303746] space-y-1.5">
                        <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#666] dark:text-[#9CA3AF] flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" /> Aktivste Betreuer für{' '}
                          {selectedProfile.horse.name}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {selectedProfile.topCarers.map((c) => (
                            <span
                              key={c.name}
                              className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-[#232936] border border-[#C6C6C6] dark:border-[#384154] px-2.5 py-1 text-[11px] font-bold"
                            >
                              <span>{c.name}</span>
                              <span className="text-[#1473e6] dark:text-[#7DD3FC]">
                                {c.sessions}x
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* RECHTE SPALTE (7/12) */}
                <div className="xl:col-span-7 space-y-3.5">
                  {/* 1. WO WIRD MEHR ÜBUNG BENÖTIGT? (Trainings-Empfehlungen) */}
                  <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-4 space-y-3 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 text-[#333] dark:text-[#D5DCE6]">
                        <AlertTriangle className="h-4 w-4 text-amber-500" />
                        Wo benötigt {selectedProfile.horse.name} mehr Übung?
                      </h3>
                      <span className="text-[11px] text-[#666] dark:text-[#9CA3AF]">
                        Automatisch aus Häufigkeit &amp; Zeitabstand berechnet
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {selectedProfile.recommendations.slice(0, 4).map((rec) => {
                        const badgeCls =
                          rec.priority === 'hoch'
                            ? 'bg-rose-500/15 border-rose-500/50 text-rose-800 dark:text-rose-200'
                            : rec.priority === 'mittel'
                            ? 'bg-amber-500/15 border-amber-500/50 text-amber-900 dark:text-amber-200'
                            : 'bg-emerald-500/12 border-emerald-500/40 text-emerald-800 dark:text-emerald-200';
                        const pillLabel =
                          rec.priority === 'hoch'
                            ? 'Mehr üben'
                            : rec.priority === 'mittel'
                            ? 'Bald einplanen'
                            : 'Gut im Plan';

                        return (
                          <div
                            key={rec.categoryId}
                            className={`rounded-xl border p-3 space-y-1.5 ${badgeCls}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold">{rec.headline}</span>
                              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-black/10 dark:bg-black/25 shrink-0">
                                {pillLabel}
                              </span>
                            </div>
                            <p className="text-[11px] opacity-90">{rec.detail}</p>
                            {rec.suggestedActivities.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {rec.suggestedActivities.map((sa) => (
                                  <span
                                    key={sa.key}
                                    className="inline-flex items-center gap-1 rounded-md bg-white/80 dark:bg-[#161B24]/80 border border-black/10 dark:border-white/10 px-2 py-0.5 text-[10.5px] font-bold text-[#1E1E1E] dark:text-[#E5E7EB]"
                                  >
                                    <span>{sa.label}</span>
                                    <span className="text-amber-600 dark:text-amber-300">
                                      +{sa.xp} XP
                                    </span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. XP-VERTEILUNG PRO AUFGABE (wie Screenshot 1) */}
                  <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-4 space-y-3 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 text-[#333] dark:text-[#D5DCE6]">
                        <BarChart3 className="h-4 w-4 text-[#1473e6]" />
                        XP-Verteilung nach Aufgaben ({selectedProfile.horse.name})
                      </h3>
                      <span className="text-xs font-black text-sky-600 dark:text-sky-400">
                        {formatNumberDe(selectedProfile.rangeXp)} XP
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {(() => {
                        const maxActXp = Math.max(
                          1,
                          ...selectedProfile.activities.map((a) => a.totalXp)
                        );
                        return selectedProfile.activities.map((act) => {
                          const pct =
                            act.totalXp > 0
                              ? Math.max(4, Math.round((act.totalXp / maxActXp) * 100))
                              : 0;
                          const diffMeta = DIFFICULTY_META[act.difficulty];
                          return (
                            <div key={act.key} className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className="h-2.5 w-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: act.colorHex }}
                                  />
                                  <span className="font-bold truncate text-[#1E1E1E] dark:text-[#F0F2F7]">
                                    {act.label}
                                  </span>
                                  <span className="text-[10px] font-bold text-[#666] dark:text-[#9CA3AF] shrink-0">
                                    (+{act.xpPerSession} XP)
                                  </span>
                                  <span
                                    className={`hidden sm:inline-flex text-[9.5px] font-extrabold px-1.5 py-0.5 rounded border leading-none ${diffMeta.badgeCls}`}
                                  >
                                    {diffMeta.label}
                                  </span>
                                </div>
                                <div className="text-[11px] font-extrabold whitespace-nowrap shrink-0">
                                  <span style={{ color: act.count > 0 ? act.colorHex : undefined }} className={act.count === 0 ? 'opacity-45' : ''}>
                                    {act.count}x • +{formatNumberDe(act.totalXp)} XP
                                  </span>
                                </div>
                              </div>
                              <div className="h-2 w-full rounded-full bg-[#D2D2D2] dark:bg-[#282F3E] overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-300"
                                  style={{
                                    width: `${pct}%`,
                                    backgroundColor: act.colorHex,
                                  }}
                                />
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </div>

                  {/* 3. ZEITVERLAUF + KATEGORIE-DONUT (wie Screenshots 3–5) */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                    <div className="lg:col-span-7 rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-4 space-y-2.5 shadow-sm">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 text-[#333] dark:text-[#D5DCE6]">
                          <Calendar className="h-4 w-4 text-sky-500" />
                          XP-Verlauf über die Zeit
                        </h3>
                        <span className="text-[10.5px] font-semibold text-[#666] dark:text-[#9CA3AF]">
                          {range === '30d' || range === '90d' ? 'Wochenverlauf' : 'Monatsverlauf'}
                        </span>
                      </div>
                      <HorseTrendChart
                        trend={selectedProfile.trend}
                        accentColor={selectedProfile.horse.colorHex}
                        compareTrend={compareProfile?.trend || null}
                        compareColor={compareProfile ? '#F472B6' : null}
                        primaryName={selectedProfile.horse.name}
                        compareName={compareProfile?.horse.name || null}
                      />
                    </div>

                    <div className="lg:col-span-5 rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-4 space-y-3 shadow-sm flex flex-col justify-between">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 text-[#333] dark:text-[#D5DCE6]">
                        <Sparkles className="h-4 w-4 text-violet-500" />
                        Trainings-Anteile
                      </h3>
                      <HorseCategoryDonut
                        categories={selectedProfile.categories}
                        centerLabel={`${formatNumberDe(selectedProfile.rangeXp)}`}
                        centerSublabel="XP gesamt"
                      />
                    </div>
                  </div>

                  {/* 4. STALL-RANGLISTE (wie Familien-Gilden-Rangliste in Screenshot 1) */}
                  <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-4 space-y-2.5 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                        <Award className="h-4 w-4 text-amber-500" />
                        Pferde-Skill-Rangliste (Stall-Übersicht)
                      </h3>
                      <span className="text-[11px] font-semibold text-[#666] dark:text-[#9CA3AF]">
                        Gesamt: {formatNumberDe(data?.stallSummary.totalAllTimeXp || 0)} XP
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {leaderboard.map((entry, idx) => {
                        const isCur = entry.horse._id === selectedProfile.horse._id;
                        return (
                          <button
                            key={entry.horse._id}
                            type="button"
                            onClick={() => setSelectedHorseId(entry.horse._id)}
                            className={`w-full rounded-xl px-3 py-2 border flex items-center justify-between gap-3 text-left transition ${
                              isCur
                                ? 'bg-white dark:bg-[#232B3A] border-[#1473e6]'
                                : 'bg-white/60 dark:bg-[#161B24] border-[#CCCCCC] dark:border-[#2C3444] hover:border-[#1473e6]/60'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`text-xs font-black w-6 text-center shrink-0 ${
                                  idx === 0
                                    ? 'text-amber-500'
                                    : idx === 1
                                    ? 'text-slate-400'
                                    : idx === 2
                                    ? 'text-orange-500'
                                    : 'text-[#666] dark:text-[#8E97A8]'
                                }`}
                              >
                                #{idx + 1}
                              </span>
                              <div
                                className="h-8 w-8 rounded-lg overflow-hidden border shrink-0 flex items-center justify-center text-xs font-black text-white"
                                style={{
                                  borderColor: entry.horse.colorHex,
                                  backgroundColor: entry.horse.colorHex,
                                }}
                              >
                                {entry.horse.imageUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={entry.horse.imageUrl}
                                    alt={entry.horse.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  entry.horse.name.slice(0, 2).toUpperCase()
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-extrabold truncate text-[#141414] dark:text-white">
                                  {entry.horse.name}
                                </div>
                                <div className="text-[10.5px] text-[#666] dark:text-[#9CA3AF] truncate flex items-center gap-1.5">
                                  <span
                                    style={{ backgroundColor: entry.tierColorHex }}
                                    className="inline-flex items-center px-1.5 py-0.5 rounded text-[9.5px] font-black text-white leading-none shrink-0"
                                  >
                                    {entry.tierBadgeLabel}
                                  </span>
                                  <span className="truncate">
                                    {entry.tierTitle} • {entry.allTimeSessionsCount} Einheiten • Balance{' '}
                                    {entry.balanceScorePct}%
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="text-xs font-black text-amber-600 dark:text-amber-300">
                                {formatNumberDe(entry.allTimeXp)} XP
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* ============================================================
                  WAS DAS PFERD ALLES GEMACHT HAT (Doku-Aktivitätsprotokoll)
                 ============================================================ */}
              <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-4 space-y-3 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 text-[#333] dark:text-[#D5DCE6]">
                      <Clock className="h-4 w-4 text-[#1473e6]" />
                      Was {selectedProfile.horse.name} alles gemacht hat ({filteredSessions.length})
                    </h3>
                    <p className="text-[11px] text-[#666] dark:text-[#9CA3AF]">
                      Alle dokumentierten Einheiten direkt aus der Pony-Plan Pflege-Doku
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 text-[#777] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={sessionSearch}
                        onChange={(e) => setSessionSearch(e.target.value)}
                        placeholder="Nach Reiter, Übung, Notiz suchen..."
                        className="rounded-lg border border-[#B8B8B8] dark:border-[#3A4356] bg-white dark:bg-[#141820] pl-8 pr-7 py-1.5 text-xs outline-none focus:border-[#1473e6] w-56"
                      />
                      {sessionSearch && (
                        <button
                          type="button"
                          onClick={() => setSessionSearch('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 opacity-65 hover:opacity-100"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setSessionCatFilter('all')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                          sessionCatFilter === 'all'
                            ? 'bg-[#1473e6] text-white'
                            : 'bg-black/8 dark:bg-white/10 text-[#444] dark:text-[#C5CCD6]'
                        }`}
                      >
                        Alle
                      </button>
                      {HORSE_SKILL_CATEGORIES.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setSessionCatFilter(cat.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                            sessionCatFilter === cat.id
                              ? 'text-white shadow-sm'
                              : 'bg-black/8 dark:bg-white/10 text-[#444] dark:text-[#C5CCD6]'
                          }`}
                          style={
                            sessionCatFilter === cat.id
                              ? { backgroundColor: cat.colorHex }
                              : undefined
                          }
                        >
                          {cat.shortTitle}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {filteredSessions.length === 0 ? (
                  <div className="rounded-xl bg-white/70 dark:bg-[#151A22] border border-dashed border-[#BCBCBC] dark:border-[#363F52] p-8 text-center text-xs text-[#666] dark:text-[#9CA3AF]">
                    Für {selectedProfile.horse.name} wurden im gewählten Zeitraum/Filter noch keine
                    Doku-Einträge gefunden. Sobald im Pony-Plan über „Doku“ eine Einheit eingetragen
                    wird, erscheinen hier automatisch die XP &amp; Auswertungen.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {filteredSessions.map((sess) => {
                      const moodMeta = sess.mood ? PONY_CARE_MOOD_MAP[sess.mood] : null;
                      return (
                        <div
                          key={sess._id}
                          className={`rounded-xl border p-3 space-y-1.5 text-xs ${
                            sess.hasIssue
                              ? 'bg-amber-500/10 border-amber-500/50'
                              : 'bg-white dark:bg-[#161B24] border-[#CCCCCC] dark:border-[#2E3647]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-extrabold text-[#141414] dark:text-white">
                                {formatYmdShortDe(sess.date)}
                              </span>
                              <span className="text-[11px] text-[#666] dark:text-[#9CA3AF] truncate">
                                • {sess.carerName}
                              </span>
                              {moodMeta && (
                                <span
                                  title={`Stimmung: ${moodMeta.label}`}
                                  className="text-sm leading-none"
                                >
                                  {moodMeta.emoji}
                                </span>
                              )}
                            </div>
                            <span
                              title={
                                sess.capped && sess.rawXp
                                  ? `Auf Einheiten-Limit gedeckelt (Rohwert ${sess.rawXp} XP → ${sess.totalXp} XP)`
                                  : undefined
                              }
                              className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35 text-[11px] font-black shrink-0"
                            >
                              +{sess.totalXp} XP{sess.capped ? ' (Max)' : ''}
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-1">
                            {sess.activities.map((a) => (
                              <span
                                key={`${sess._id}-${a.key}`}
                                style={{
                                  borderColor: `${a.colorHex}66`,
                                  backgroundColor: `${a.colorHex}20`,
                                }}
                                className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-bold text-[#1E1E1E] dark:text-[#F0F2F7]"
                              >
                                <span>{a.label}</span>
                                <span className="opacity-75">+{a.xp}</span>
                              </span>
                            ))}
                            {sess.moodBonusXp > 0 && (
                              <span className="inline-flex items-center rounded-md bg-emerald-500/15 border border-emerald-500/35 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                Wohlfühl-Bonus +{sess.moodBonusXp}
                              </span>
                            )}
                          </div>

                          {sess.note && (
                            <div className="text-[11px] text-[#555] dark:text-[#B4BCC9] italic">
                              {sess.hasIssue ? '⚠️ ' : '📝 '}„{sess.note}“
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================
              TAB 2: PFERDE VERGLEICHEN (Direkt-Duell & Alle-Pferde-Matrix)
             ================================================================ */}
          {boardTab === 'compare' && selectedProfile && (() => {
            const horseB =
              compareProfile ||
              horses.find((h) => h.horse._id !== selectedProfile.horse._id) ||
              null;

            return (
            <div className="space-y-3.5">
              {/* Direkt-Duell mit Pferdefotos & VS-Karten */}
              <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-4 space-y-4 shadow-sm">
                <div className="flex flex-col gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#141414] dark:text-white">
                      Direkt-Vergleich (2 Pferde im Radar &amp; Zeitverlauf)
                    </h3>
                    <p className="text-[11px] text-[#666] dark:text-[#9CA3AF]">
                      Wähle zwei Pferde oben in der Übersicht oder über die Duell-Karten aus, um Stärken, XP-Verlauf und Trainingsbalance gegenüberzustellen
                    </p>
                  </div>

                  {/* Desktop VS-Foto-Karten (wie auf dem Smartphone, erweitert fuer PC/Laptop) */}
                  <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] gap-3 items-center">
                    {/* Pferd A */}
                    <div
                      className="rounded-2xl bg-white dark:bg-[#141820] border-2 p-3 flex items-center gap-3 shadow-sm"
                      style={{ borderColor: selectedProfile.horse.colorHex }}
                    >
                      <div
                        className="relative h-14 w-14 rounded-xl overflow-hidden border-2 shrink-0 flex items-center justify-center bg-[#232A38] shadow"
                        style={{ borderColor: selectedProfile.horse.colorHex }}
                      >
                        {selectedProfile.horse.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={selectedProfile.horse.imageUrl}
                            alt={selectedProfile.horse.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span
                            className="text-lg font-black text-white w-full h-full flex items-center justify-center"
                            style={{
                              background: `linear-gradient(135deg, ${selectedProfile.horse.colorHex}, #1e293b)`,
                            }}
                          >
                            {selectedProfile.horse.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => triggerAdminImageUpload(selectedProfile.horse._id)}
                            disabled={uploadingHorseId === selectedProfile.horse._id}
                            title={`Bild für ${selectedProfile.horse.name} ändern (nur Admin)`}
                            className="absolute inset-0 bg-black/55 opacity-0 hover:opacity-100 transition flex items-center justify-center text-white"
                          >
                            <Camera className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="text-[9.5px] font-black uppercase px-1.5 py-0.5 rounded text-white leading-none shrink-0"
                              style={{ backgroundColor: selectedProfile.horse.colorHex }}
                            >
                              Pferd A
                            </span>
                            <span className="text-sm font-black text-[#141414] dark:text-white truncate">
                              {selectedProfile.horse.name}
                            </span>
                            <span
                              style={{ backgroundColor: selectedProfile.tierColorHex }}
                              className="text-[9.5px] font-black px-1.5 py-0.5 rounded text-white leading-none shrink-0"
                            >
                              {selectedProfile.tierBadgeLabel}
                            </span>
                          </div>
                          <span className="text-xs font-black text-amber-600 dark:text-amber-300 shrink-0">
                            {formatNumberDe(selectedProfile.allTimeXp)} XP
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#666] dark:text-[#9CA3AF]">
                          <span>
                            Rang #{selectedProfile.rankPosition} • {selectedProfile.sessionsCount} Einh. • Balance {selectedProfile.balanceScorePct}%
                          </span>
                          <select
                            value={selectedProfile.horse._id}
                            onChange={(e) => setSelectedHorseId(e.target.value)}
                            aria-label="Pferd A auswählen"
                            className="rounded-lg border border-[#B8B8B8] dark:border-[#3A4356] bg-[#F5F5F5] dark:bg-[#1B212D] px-2 py-1 text-[11px] font-bold text-[#141414] dark:text-white"
                          >
                            {horses.map((h) => (
                              <option key={h.horse._id} value={h.horse._id}>
                                {h.horse.name} ({h.tierBadgeLabel} • {formatNumberDe(h.allTimeXp)} XP)
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* VS-Tauschbutton */}
                    <button
                      type="button"
                      onClick={handleSwapCompare}
                      className="justify-self-center inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-full bg-[#2E3238] dark:bg-[#273042] hover:bg-[#1473e6] text-white text-xs font-black shadow transition"
                      title="Pferd A und Pferd B tauschen"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" />
                      <span>VS</span>
                    </button>

                    {/* Pferd B */}
                    {horseB ? (
                      <div className="rounded-2xl bg-white dark:bg-[#141820] border-2 border-pink-500 p-3 flex items-center gap-3 shadow-sm">
                        <div className="relative h-14 w-14 rounded-xl overflow-hidden border-2 border-pink-500 shrink-0 flex items-center justify-center bg-[#232A38] shadow">
                          {horseB.horse.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={horseB.horse.imageUrl}
                              alt={horseB.horse.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span
                              className="text-lg font-black text-white w-full h-full flex items-center justify-center"
                              style={{
                                background: `linear-gradient(135deg, ${horseB.horse.colorHex}, #831843)`,
                              }}
                            >
                              {horseB.horse.name.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => triggerAdminImageUpload(horseB.horse._id)}
                              disabled={uploadingHorseId === horseB.horse._id}
                              title={`Bild für ${horseB.horse.name} ändern (nur Admin)`}
                              className="absolute inset-0 bg-black/55 opacity-0 hover:opacity-100 transition flex items-center justify-center text-white"
                            >
                              <Camera className="h-4 w-4" />
                            </button>
                          )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-[9.5px] font-black uppercase px-1.5 py-0.5 rounded bg-pink-600 text-white leading-none shrink-0">
                                Pferd B
                              </span>
                              <span className="text-sm font-black text-[#141414] dark:text-white truncate">
                                {horseB.horse.name}
                              </span>
                              <span
                                style={{ backgroundColor: horseB.tierColorHex }}
                                className="text-[9.5px] font-black px-1.5 py-0.5 rounded text-white leading-none shrink-0"
                              >
                                {horseB.tierBadgeLabel}
                              </span>
                            </div>
                            <span className="text-xs font-black text-pink-500 shrink-0">
                              {formatNumberDe(horseB.allTimeXp)} XP
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#666] dark:text-[#9CA3AF]">
                            <span>
                              Rang #{horseB.rankPosition} • {horseB.sessionsCount} Einh. • Balance {horseB.balanceScorePct}%
                            </span>
                            <select
                              value={horseB.horse._id}
                              onChange={(e) => setCompareHorseId(e.target.value)}
                              aria-label="Pferd B auswählen"
                              className="rounded-lg border border-pink-500/60 bg-[#F5F5F5] dark:bg-[#1B212D] px-2 py-1 text-[11px] font-bold text-[#141414] dark:text-white"
                            >
                              {horses
                                .filter((h) => h.horse._id !== selectedProfile.horse._id)
                                .map((h) => (
                                  <option key={h.horse._id} value={h.horse._id}>
                                    {h.horse.name} ({h.tierBadgeLabel} • {formatNumberDe(h.allTimeXp)} XP)
                                  </option>
                                ))}
                            </select>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-2xl border-2 border-dashed border-pink-500/40 p-4 text-center text-xs opacity-70">
                        Kein zweites Pferd zum Vergleichen vorhanden.
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center pt-1">
                  <div className="lg:col-span-5 flex items-center justify-center rounded-2xl bg-white/50 dark:bg-[#141820]/60 border border-[#D4D4D4] dark:border-[#2A3140] p-3">
                    <HorseRadarChart
                      primaryName={selectedProfile.horse.name}
                      primaryColor={selectedProfile.horse.colorHex}
                      primaryImageUrl={selectedProfile.horse.imageUrl || null}
                      primaryCategories={selectedProfile.categories}
                      compareName={horseB?.horse.name || null}
                      compareColor="#F472B6"
                      compareImageUrl={horseB?.horse.imageUrl || null}
                      compareCategories={horseB?.categories || null}
                      large
                    />
                  </div>

                  <div className="lg:col-span-7 space-y-3">
                    <HorseTrendChart
                      trend={selectedProfile.trend}
                      accentColor={selectedProfile.horse.colorHex}
                      compareTrend={horseB?.trend || null}
                      compareColor="#F472B6"
                      primaryName={selectedProfile.horse.name}
                      compareName={horseB?.horse.name || null}
                    />

                    {horseB && (
                      <div className="space-y-2 pt-2 border-t border-[#CFCFCF] dark:border-[#303746]">
                        {HORSE_SKILL_CATEGORIES.map((meta, idx) => {
                          const aCat = selectedProfile.categories[idx];
                          const bCat = horseB.categories[idx];
                          const maxBoth = Math.max(1, aCat.totalXp, bCat.totalXp);
                          return (
                            <div key={meta.id} className="space-y-1 text-xs">
                              <div className="flex justify-between items-center font-bold text-[11px] gap-2">
                                <span
                                  className="inline-flex items-center gap-1.5 truncate"
                                  style={{ color: selectedProfile.horse.colorHex }}
                                >
                                  {selectedProfile.horse.imageUrl && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={selectedProfile.horse.imageUrl}
                                      alt=""
                                      className="h-4 w-4 rounded-full object-cover border shrink-0"
                                      style={{ borderColor: selectedProfile.horse.colorHex }}
                                    />
                                  )}
                                  <span className="truncate">
                                    {selectedProfile.horse.name}: {aCat.totalXp} XP ({aCat.activityCount}x)
                                  </span>
                                </span>
                                <span className="text-[#444] dark:text-[#CBD5E1] shrink-0">
                                  {meta.emoji} {meta.title}
                                </span>
                                <span className="inline-flex items-center gap-1.5 text-pink-500 truncate">
                                  <span className="truncate">
                                    {horseB.horse.name}: {bCat.totalXp} XP ({bCat.activityCount}x)
                                  </span>
                                  {horseB.horse.imageUrl && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={horseB.horse.imageUrl}
                                      alt=""
                                      className="h-4 w-4 rounded-full object-cover border border-pink-500 shrink-0"
                                    />
                                  )}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-1.5">
                                <div className="h-2 rounded-full bg-[#D0D0D0] dark:bg-[#282F3E] overflow-hidden flex justify-end">
                                  <div
                                    className="h-full rounded-full"
                                    style={{
                                      width: `${Math.round((aCat.totalXp / maxBoth) * 100)}%`,
                                      backgroundColor: selectedProfile.horse.colorHex,
                                    }}
                                  />
                                </div>
                                <div className="h-2 rounded-full bg-[#D0D0D0] dark:bg-[#282F3E] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-pink-500"
                                    style={{
                                      width: `${Math.round((bCat.totalXp / maxBoth) * 100)}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Alle-Pferde Vergleichs-Tabelle */}
              <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] overflow-hidden shadow-sm">
                <div className="px-4 py-3 border-b border-[#CCCCCC] dark:border-[#303746] flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#333] dark:text-[#D5DCE6]">
                    Alle Pferde im direkten Vergleich
                  </h3>
                  <span className="text-[11px] text-[#666] dark:text-[#9CA3AF]">
                    Klicke auf eine Zeile für die Einzel-Analyse
                  </span>
                </div>
                <div className="overflow-x-auto" data-no-page-swipe="true">
                  <table className="w-full min-w-[780px] text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#E0E0E0] dark:bg-[#141820] border-b border-[#C0C0C0] dark:border-[#2E3647] text-[10.5px] uppercase tracking-wider text-[#555] dark:text-[#9CA3AF]">
                        <th className="py-2.5 px-3">Pferd</th>
                        <th className="py-2.5 px-2.5">Level &amp; XP</th>
                        <th className="py-2.5 px-2.5 text-center">Einh.</th>
                        <th className="py-2.5 px-2.5 text-center">Wohlfühl</th>
                        <th className="py-2.5 px-2.5 text-center">Balance</th>
                        {HORSE_SKILL_CATEGORIES.map((c) => (
                          <th key={c.id} className="py-2.5 px-2 text-center">
                            {c.shortTitle}
                          </th>
                        ))}
                        <th className="py-2.5 px-3">Übungsbedarf</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D4D4D4] dark:divide-[#2A3140]">
                      {horses.map((p) => {
                        const need = p.recommendations[0];
                        return (
                          <tr
                            key={p.horse._id}
                            onClick={() => {
                              setSelectedHorseId(p.horse._id);
                              setBoardTab('analyze');
                            }}
                            className="hover:bg-[#E2E2E2] dark:hover:bg-[#232A38] cursor-pointer transition"
                          >
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-2.5">
                                <div
                                  className="h-9 w-9 rounded-xl overflow-hidden border-2 shrink-0 flex items-center justify-center text-xs font-black text-white shadow-sm"
                                  style={{
                                    borderColor: p.horse.colorHex,
                                    backgroundColor: p.horse.colorHex,
                                  }}
                                >
                                  {p.horse.imageUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={p.horse.imageUrl}
                                      alt={p.horse.name}
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    p.horse.name.slice(0, 2).toUpperCase()
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-extrabold text-[#141414] dark:text-white truncate">
                                    {p.horse.name}
                                  </div>
                                  <div className="text-[10px] font-bold opacity-65">
                                    Rang #{p.rankPosition}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-2.5 whitespace-nowrap">
                              <span className="font-black text-amber-600 dark:text-amber-300">
                                {formatNumberDe(p.allTimeXp)} XP
                              </span>
                              <span
                                style={{ backgroundColor: p.tierColorHex }}
                                className="inline-flex items-center px-1.5 py-0.5 rounded text-[9.5px] font-black text-white leading-none ml-1.5"
                              >
                                {p.tierBadgeLabel}
                              </span>
                            </td>
                            <td className="py-2.5 px-2.5 text-center font-bold">
                              {p.sessionsCount}
                            </td>
                            <td className="py-2.5 px-2.5 text-center font-bold text-emerald-600 dark:text-emerald-400">
                              {p.moodScorePct !== null ? `${p.moodScorePct}%` : '—'}
                            </td>
                            <td className="py-2.5 px-2.5 text-center font-bold text-sky-600 dark:text-sky-400">
                              {p.balanceScorePct}%
                            </td>
                            {p.categories.map((cat) => (
                              <td key={cat.id} className="py-2.5 px-2 text-center">
                                <div className="font-bold">{cat.totalXp}</div>
                                <div className="text-[10px] opacity-65">{cat.sharePct}%</div>
                              </td>
                            ))}
                            <td className="py-2.5 px-3">
                              {need ? (
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                                    need.priority === 'hoch'
                                      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                      : need.priority === 'mittel'
                                      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  }`}
                                >
                                  {need.categoryTitle}
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
            );
          })()}

          {/* ================================================================
              TAB 3: XP-TABELLE & REGELN (Transparente Schwierigkeits-Gewichtung)
             ================================================================ */}
          {boardTab === 'xp-table' && data && (() => {
            // Realistischer Richtwert bei ~4.5 dokumentierten Einheiten/Woche
            const rawSessionAvg =
              (activeCfg.activityXp['reiten_dressur'] ?? 18) * 0.35 +
              (activeCfg.activityXp['reiten_ausritt'] ?? 11) * 0.3 +
              (activeCfg.activityXp['boden_stangenarbeit'] ?? 10) * 0.2 +
              (activeCfg.activityXp['regen_spaziergang'] ?? 5) * 0.15 +
              (activeCfg.moodBonusXp['gut'] ?? 1);
            const effSessionAvg =
              activeCfg.maxXpPerSession > 0
                ? Math.min(activeCfg.maxXpPerSession, rawSessionAvg)
                : rawSessionAvg;
            const avgXpPerWeek = Math.max(10, Math.round(effSessionAvg * 4.5));

            const estimateDuration = (xpNeeded: number): string => {
              if (xpNeeded <= 0) return 'Start';
              const weeks = xpNeeded / avgXpPerWeek;
              if (weeks < 8) return `~${Math.max(1, Math.round(weeks))} Wo.`;
              const months = weeks / 4.35;
              if (months < 18) return `~${months.toFixed(1).replace('.', ',')} Mon.`;
              return `~${(months / 12).toFixed(1).replace('.', ',')} J.`;
            };

            const tierMilestones: Array<{
              tier: HorseSkillTierCode;
              level: number;
              label: string;
              highlight?: boolean;
            }> = [
              { tier: 'G', level: 1, label: 'G - 1' },
              { tier: 'G', level: 50, label: 'G - 50' },
              { tier: 'G', level: 100, label: 'G - 100' },
              { tier: 'F', level: 1, label: 'F - 1', highlight: true },
              { tier: 'E', level: 1, label: 'E - 1', highlight: true },
              { tier: 'D', level: 1, label: 'D - 1', highlight: true },
              { tier: 'C', level: 1, label: 'C - 1', highlight: true },
              { tier: 'B', level: 1, label: 'B - 1', highlight: true },
              { tier: 'A', level: 1, label: 'A - 1', highlight: true },
              { tier: 'A', level: 100, label: 'A - 100', highlight: true },
            ];

            return (
              <div className="space-y-3.5">
                {/* Hinweis fuer normale Benutzer: XP-Werte sind schreibgeschuetzt */}
                {!isAdmin && (
                  <div className="rounded-xl bg-[#E6E6E6] dark:bg-[#1B202A] border border-[#BDBDBD] dark:border-[#323A4A] px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-[#555] dark:text-[#B5BDCB]">
                    <Lock className="h-4 w-4 text-violet-500 shrink-0" />
                    <span>
                      Schreibgeschützte Übersicht der XP-Punkte &amp; Stufen-Kurve (G → A). Nur Administratoren können diese Werte ändern.
                    </span>
                  </div>
                )}

                {/* Admin-Steuerleiste fuer Level-Tempo & Stufen-Kurve */}
                {isAdmin && (
                  <div className="rounded-2xl bg-[#E6ECF5] dark:bg-[#1C2433] border-2 border-[#1473e6]/50 p-4 space-y-3 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-[#141414] dark:text-white flex items-center gap-2">
                          <ShieldCheck className="h-4 w-4 text-[#1473e6]" />
                          Admin: XP-Punkte &amp; Stufen-Tempo (G → A, je Lv. 1–100) anpassen
                        </h3>
                        <p className="text-[11px] text-[#555] dark:text-[#9CA8BC] mt-0.5">
                          Änderungen wirken sich sofort rückwirkend auf alle Pferde aus.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={savingConfig}
                          onClick={() => void handleResetXpConfig()}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#A8A8A8] dark:border-[#434D60] bg-white dark:bg-[#232B3A] hover:border-rose-500 px-3 py-1.5 text-xs font-bold transition"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Standardwerte</span>
                        </button>
                        <button
                          type="button"
                          disabled={savingConfig || !configDirty}
                          onClick={() => void handleSaveXpConfig()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-45 text-white px-4 py-1.5 text-xs font-extrabold shadow-sm transition"
                        >
                          {savingConfig ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Save className="h-3.5 w-3.5" />
                          )}
                          <span>{savingConfig ? 'Speichert...' : 'Änderungen speichern'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Tempo-Presets */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#555] dark:text-[#9AA4B5]">
                        Schnellwahl Stufen-Tempo (G → A)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                        {HORSE_SKILL_PACING_PRESETS.map((preset) => {
                          const active =
                            activeCfg.levelBaseXp === preset.levelBaseXp &&
                            activeCfg.levelStepXp === preset.levelStepXp &&
                            activeCfg.maxXpPerSession === preset.maxXpPerSession;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => applyPacingPreset(preset)}
                              className={`rounded-xl border p-2.5 text-left transition ${
                                active
                                  ? 'bg-[#1473e6] text-white border-[#1473e6] shadow-sm'
                                  : 'bg-white dark:bg-[#141923] border-[#C2C2C2] dark:border-[#343E52] hover:border-[#1473e6]'
                              }`}
                            >
                              <div className="text-xs font-extrabold">{preset.label}</div>
                              <div
                                className={`text-[10.5px] mt-0.5 ${
                                  active ? 'text-white/85' : 'text-[#666] dark:text-[#9CA3AF]'
                                }`}
                              >
                                {preset.desc}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Feineinstellung Stufen-Kurve & Einheiten-Cap */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                      <div className="rounded-xl bg-white dark:bg-[#141923] border border-[#C6C6C6] dark:border-[#343E52] p-2.5">
                        <label className="block text-[10.5px] font-extrabold uppercase tracking-wider text-[#555] dark:text-[#9CA3AF]">
                          XP pro Level (Stufe G)
                        </label>
                        <input
                          type="number"
                          min={5}
                          max={500}
                          step={1}
                          value={activeCfg.levelBaseXp}
                          onChange={(e) =>
                            updateDraftCurveField('levelBaseXp', Number(e.target.value))
                          }
                          className="mt-1 w-full rounded-lg border border-[#B8B8B8] dark:border-[#3D4658] bg-[#F8F8F8] dark:bg-[#1D2330] px-2.5 py-1.5 text-sm font-black outline-none focus:border-[#1473e6]"
                        />
                        <div className="text-[10px] opacity-70 mt-0.5">
                          100 Level = {formatNumberDe(activeCfg.levelBaseXp * 100)} XP bis F - 1
                        </div>
                      </div>

                      <div className="rounded-xl bg-white dark:bg-[#141923] border border-[#C6C6C6] dark:border-[#343E52] p-2.5">
                        <label className="block text-[10.5px] font-extrabold uppercase tracking-wider text-[#555] dark:text-[#9CA3AF]">
                          +XP pro Level je höhere Stufe
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={500}
                          step={1}
                          value={activeCfg.levelStepXp}
                          onChange={(e) =>
                            updateDraftCurveField('levelStepXp', Number(e.target.value))
                          }
                          className="mt-1 w-full rounded-lg border border-[#B8B8B8] dark:border-[#3D4658] bg-[#F8F8F8] dark:bg-[#1D2330] px-2.5 py-1.5 text-sm font-black outline-none focus:border-[#1473e6]"
                        />
                        <div className="text-[10px] opacity-70 mt-0.5">
                          F: {xpPerLevelInTier(1, activeCfg)} XP/Lv → A: {xpPerLevelInTier(6, activeCfg)} XP/Lv
                        </div>
                      </div>

                      <div className="rounded-xl bg-white dark:bg-[#141923] border border-[#C6C6C6] dark:border-[#343E52] p-2.5">
                        <label className="block text-[10.5px] font-extrabold uppercase tracking-wider text-[#555] dark:text-[#9CA3AF]">
                          Max. XP pro Doku-Einheit
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={250}
                          step={1}
                          value={activeCfg.maxXpPerSession}
                          onChange={(e) =>
                            updateDraftCurveField('maxXpPerSession', Number(e.target.value))
                          }
                          className="mt-1 w-full rounded-lg border border-[#B8B8B8] dark:border-[#3D4658] bg-[#F8F8F8] dark:bg-[#1D2330] px-2.5 py-1.5 text-sm font-black outline-none focus:border-[#1473e6]"
                        />
                        <div className="text-[10px] opacity-70 mt-0.5">
                          Verhindert XP-Inflation (0 = kein Limit)
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                  {/* Aufgaben-XP-Liste (für Admin direkt editierbar) */}
                  <div className="lg:col-span-8 rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-4 space-y-3 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-[#141414] dark:text-white flex items-center gap-2">
                          <Award className="h-4 w-4 text-amber-500" />
                          XP-Punkte pro Aufgabe (nach Schwierigkeitsgrad)
                        </h3>
                        <p className="text-xs text-[#666] dark:text-[#9CA3AF] mt-0.5">
                          Je anspruchsvoller die Übung in der Pony-Plan Doku, desto mehr XP sammelt das Pferd.
                          {activeCfg.maxXpPerSession > 0
                            ? ` Pro Doku-Einheit sind maximal ${activeCfg.maxXpPerSession} XP anrechenbar.`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {[...data.xpRules]
                        .map((r) => ({
                          ...r,
                          xp: activeCfg.activityXp[r.key] ?? r.xp,
                        }))
                        .sort((a, b) => b.xp - a.xp)
                        .map((rule) => {
                          const dm = DIFFICULTY_META[rule.difficulty];
                          return (
                            <div
                              key={rule.key}
                              className="rounded-xl bg-white dark:bg-[#161B24] border border-[#CCCCCC] dark:border-[#2E3647] px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-extrabold truncate text-[#141414] dark:text-white">
                                  {rule.label}
                                </div>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: rule.colorHex }}
                                  />
                                  <span className="text-[10.5px] text-[#666] dark:text-[#9CA3AF]">
                                    {rule.categoryLabel}
                                  </span>
                                  <span
                                    className={`text-[9.5px] font-extrabold px-1.5 py-0.5 rounded border leading-none ${dm.badgeCls}`}
                                  >
                                    {dm.label}
                                  </span>
                                </div>
                              </div>

                              {isAdmin ? (
                                <div className="flex items-center gap-1 shrink-0">
                                  <input
                                    type="number"
                                    min={0}
                                    max={250}
                                    value={rule.xp}
                                    onChange={(e) =>
                                      updateDraftActivityXp(rule.key, Number(e.target.value))
                                    }
                                    className="w-16 rounded-lg border border-[#B8B8B8] dark:border-[#3D4658] bg-[#F5F5F5] dark:bg-[#1F2633] px-2 py-1 text-right text-xs font-black text-amber-600 dark:text-amber-300 outline-none focus:border-[#1473e6]"
                                    aria-label={`XP für ${rule.label}`}
                                  />
                                  <span className="text-[11px] font-bold opacity-70">XP</span>
                                </div>
                              ) : (
                                <span className="text-sm font-black text-amber-600 dark:text-amber-300 shrink-0">
                                  +{rule.xp} XP
                                </span>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  </div>

                  {/* Rechte Spalte: Wohlfühl-Bonus + Live Stufen-Meilensteine (G -> A) */}
                  <div className="lg:col-span-4 space-y-3.5">
                    <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-4 space-y-2.5 shadow-sm text-xs">
                      <h4 className="font-extrabold uppercase tracking-wider text-[#333] dark:text-[#D5DCE6] flex items-center gap-1.5">
                        <Info className="h-4 w-4 text-emerald-500" />
                        Wohlfühl-Bonus
                      </h4>
                      <p className="text-[11px] text-[#666] dark:text-[#9CA3AF]">
                        Zusätzliche Bonus-XP je nach dokumentierter Stimmung des Pferdes:
                      </p>
                      <div className="space-y-1.5">
                        {PONY_CARE_MOODS.map((m) => {
                          const moodVal = activeCfg.moodBonusXp[m.key] ?? 0;
                          return (
                            <div
                              key={m.key}
                              className="flex items-center justify-between rounded-lg bg-white dark:bg-[#161B24] border border-[#CCCCCC] dark:border-[#2E3647] px-3 py-1.5"
                            >
                              <span className="font-bold">
                                {m.emoji} {m.label}
                              </span>
                              {isAdmin ? (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="number"
                                    min={0}
                                    max={50}
                                    value={moodVal}
                                    onChange={(e) =>
                                      updateDraftMoodXp(m.key, Number(e.target.value))
                                    }
                                    className="w-14 rounded-md border border-[#B8B8B8] dark:border-[#3D4658] bg-[#F5F5F5] dark:bg-[#1F2633] px-1.5 py-0.5 text-right text-xs font-black text-emerald-600 dark:text-emerald-400 outline-none focus:border-[#1473e6]"
                                    aria-label={`Wohlfühl-Bonus für ${m.label}`}
                                  />
                                  <span className="text-[10.5px] font-bold opacity-70">XP</span>
                                </div>
                              ) : (
                                <span className="font-black text-emerald-600 dark:text-emerald-400">
                                  +{moodVal} XP
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#1B202A] border border-[#BCBCBC] dark:border-[#323A4A] p-4 space-y-2 shadow-sm text-xs">
                      <h4 className="font-extrabold uppercase tracking-wider text-[#333] dark:text-[#D5DCE6] flex items-center gap-1.5">
                        <ShieldCheck className="h-4 w-4 text-violet-500" />
                        Stufen-Meilensteine G → A {configDirty ? '(Vorschau)' : ''}
                      </h4>
                      <div className="space-y-1.5 text-[11px]">
                        {tierMilestones.map((ms) => {
                          const tierObj =
                            HORSE_SKILL_TIERS.find((t) => t.code === ms.tier) ||
                            HORSE_SKILL_TIERS[0];
                          const threshold = xpThresholdForTierLevel(ms.tier, ms.level, activeCfg);
                          return (
                            <div
                              key={ms.label}
                              className="flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-1.5">
                                <span
                                  style={{ backgroundColor: tierObj.colorHex }}
                                  className="inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[9.5px] font-black text-white leading-none min-w-[44px]"
                                >
                                  {ms.label}
                                </span>
                                {ms.level === 1 && ms.tier !== 'G' && (
                                  <span className="text-[10px] opacity-70 truncate max-w-[78px]">
                                    {tierObj.title}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold">
                                  {formatNumberDe(threshold)} XP
                                </span>
                                <span className="text-[10px] text-[#666] dark:text-[#9CA3AF] w-14 text-right">
                                  {estimateDuration(threshold)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <p className="text-[10.5px] text-[#666] dark:text-[#9CA3AF] pt-2 border-t border-[#CCCCCC] dark:border-[#303746]">
                        Jede Stufe (G → F → E → D → C → B → A) umfasst Level 1 bis 100. Zeit-Richtwert
                        bei ~4–5 Einheiten/Woche (~{avgXpPerWeek} XP/Woche).
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
          </div>
        </>
      ) : null}

      {/* Admin-Modal: Pferde / Eintraege direkt im Skill Board hinzufuegen, bearbeiten & entfernen */}
      {horsesModalOpen && isAdmin && (
        <PonyHorsesModal
          horses={data?.allHorses || horses.map((p) => p.horse)}
          titleLabel={wsTexts.skillboardManageBtn}
          entitySingular={wsTexts.planEntitySingular}
          entityPlural={wsTexts.planEntityPlural}
          onChanged={async () => {
            await loadBoard(true);
          }}
          onClose={() => setHorsesModalOpen(false)}
        />
      )}
    </div>
  );
}
