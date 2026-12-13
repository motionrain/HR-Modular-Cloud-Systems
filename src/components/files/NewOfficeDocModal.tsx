'use client';

import React, { useState } from 'react';
import { X, FileText, Presentation, FileCode2, ExternalLink, AlertCircle, PenTool, Table2 } from 'lucide-react';
import { CloudNode } from '@/types';

type DocFormat = 'docx' | 'xlsx' | 'pptx' | 'odt' | 'ods' | 'txt' | 'md';
type OpenTarget = 'wordcraft' | 'gridcraft' | 'deckcraft' | 'inline' | 'none';

interface NewOfficeDocModalProps {
  parentId: string | null;
  canUseOffice: boolean;
  onCreated: (node: CloudNode, openTarget: OpenTarget, targetUrl: string | null, openedInTab: boolean) => Promise<void>;
  onClose: () => void;
}

const FORMAT_CARDS: Array<{
  id: DocFormat;
  title: string;
  ext: string;
  desc: string;
  defaultName: string;
  isOffice: boolean;
  supportsWordCraft: boolean;
  supportsGridCraft: boolean;
  supportsDeckCraft: boolean;
  defaultTarget: OpenTarget;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}> = [
  { id: 'docx', title: 'WordCraft Dokument', ext: '.docx', desc: 'Textverarbeitung fuer Briefe, Berichte & Protokolle (inkl. PDF-Export)', defaultName: 'Neues Dokument', isOffice: true, supportsWordCraft: true, supportsGridCraft: false, supportsDeckCraft: false, defaultTarget: 'wordcraft', icon: PenTool, accent: 'text-[#1473e6] bg-[#d8e8fd] dark:bg-[#1e3a5f]' },
  { id: 'xlsx', title: 'GridCraft Tabelle', ext: '.xlsx', desc: 'Tabellenkalkulation mit 500+ Formeln, Pivot & Diagrammen', defaultName: 'Neue Tabelle', isOffice: true, supportsWordCraft: false, supportsGridCraft: true, supportsDeckCraft: false, defaultTarget: 'gridcraft', icon: Table2, accent: 'text-emerald-700 bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300' },
  { id: 'pptx', title: 'DeckCraft Praesentation', ext: '.pptx', desc: '16:9 Folien-Praesentation mit Layouts, Uebergaengen & PDF-Export', defaultName: 'Neue Praesentation', isOffice: true, supportsWordCraft: false, supportsGridCraft: false, supportsDeckCraft: true, defaultTarget: 'deckcraft', icon: Presentation, accent: 'text-amber-700 bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300' },
  { id: 'txt', title: 'Textdatei', ext: '.txt', desc: 'Normale Klartext-Datei (Browser-Editor oder WordCraft)', defaultName: 'Neue Notiz', isOffice: false, supportsWordCraft: true, supportsGridCraft: false, supportsDeckCraft: false, defaultTarget: 'inline', icon: FileText, accent: 'text-[#333333] bg-[#D6D6D6] dark:bg-[#4A4A4A] dark:text-[#E5E5E5]' },
  { id: 'md', title: 'Markdown-Text', ext: '.md', desc: 'Formatierte Notizen & technische Doku (.md)', defaultName: 'Neue Doku', isOffice: false, supportsWordCraft: true, supportsGridCraft: false, supportsDeckCraft: false, defaultTarget: 'inline', icon: FileCode2, accent: 'text-indigo-700 bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300' },
];

export function NewOfficeDocModal({ parentId, canUseOffice, onCreated, onClose }: NewOfficeDocModalProps) {
  const availableCards = canUseOffice ? FORMAT_CARDS : FORMAT_CARDS.filter((c) => !c.isOffice);
  const [format, setFormat] = useState<DocFormat>(availableCards[0]?.id || 'txt');
  const [name, setName] = useState(availableCards[0]?.defaultName || 'Neues Dokument');
  const [openTarget, setOpenTarget] = useState<OpenTarget>(availableCards[0]?.defaultTarget || 'inline');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedCard = availableCards.find((c) => c.id === format) || availableCards[0];

  const selectFormat = (next: DocFormat) => {
    const prevCard = FORMAT_CARDS.find((c) => c.id === format);
    const nextCard = FORMAT_CARDS.find((c) => c.id === next);
    setFormat(next);
    if (nextCard) {
      setOpenTarget(nextCard.defaultTarget);
      if (prevCard && (!name.trim() || name.trim() === prevCard.defaultName)) setName(nextCard.defaultName);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    setSaving(true);
    const opensNewTab = openTarget === 'wordcraft' || openTarget === 'gridcraft' || openTarget === 'deckcraft';
    const preOpenedTab = opensNewTab ? window.open('', '_blank') : null;

    try {
      const res = await fetch('/api/files/office-template', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), format, parentId }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (preOpenedTab && !preOpenedTab.closed) preOpenedTab.close();
        setError(json.error || 'Dokument konnte nicht erstellt werden.');
        return;
      }

      const targetUrl =
        openTarget === 'wordcraft' ? json.wordcraftUrl : openTarget === 'gridcraft' ? json.gridcraftUrl : openTarget === 'deckcraft' ? json.deckcraftUrl : null;

      let openedInTab = false;
      if (opensNewTab && targetUrl) {
        if (preOpenedTab && !preOpenedTab.closed) {
          preOpenedTab.location.href = targetUrl;
          openedInTab = true;
        } else {
          openedInTab = Boolean(window.open(targetUrl, '_blank', 'noopener,noreferrer'));
        }
      } else if (preOpenedTab && !preOpenedTab.closed) {
        preOpenedTab.close();
      }

      await onCreated(json.node, openTarget, targetUrl, openedInTab);
      onClose();
    } catch {
      if (preOpenedTab && !preOpenedTab.closed) preOpenedTab.close();
      setError('Netzwerkfehler beim Erstellen.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-lg max-h-[92vh] rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#A8A8A8] dark:border-[#4A4A4A] shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#DFDFDF] dark:bg-[#2A2A2A] border-b border-[#BDBDBD] dark:border-[#454545]">
          <div>
            <h3 className="font-semibold text-sm text-[#1E1E1E] dark:text-[#F0F0F0]">Neues Dokument anlegen (Craft Office Suite)</h3>
            <p className="text-[11px] text-[#555555] dark:text-[#A3A3A3]">WordCraft (.docx), GridCraft (.xlsx), DeckCraft (.pptx) oder Text (.txt, .md)</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-[#CCCCCC] dark:hover:bg-[#3F3F3F]"><X className="h-4 w-4" /></button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-300 text-rose-800 text-xs p-3">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /><span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-1.5">
            {availableCards.map((card) => {
              const Icon = card.icon;
              const active = format === card.id;
              return (
                <button key={card.id} type="button" onClick={() => selectFormat(card.id)} className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-left transition ${active ? 'border-[#1473e6] bg-[#E3EEF9] dark:bg-[#243B55]' : 'border-[#C2C2C2] dark:border-[#464646] bg-[#F5F5F5] dark:bg-[#3A3A3A] hover:bg-white'}`}>
                  <div className={`h-8 w-8 rounded-md flex items-center justify-center shrink-0 ${card.accent}`}><Icon className="h-4 w-4" /></div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-xs">{card.title}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#DCDCDC] dark:bg-[#2A2A2A]">{card.ext}</span>
                    </div>
                    <div className="text-[11px] text-[#5C5C5C] dark:text-[#AAAAAA] truncate">{card.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Dateiname</label>
            <div className="flex items-center rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] overflow-hidden focus-within:border-[#1473e6]">
              <input type="text" autoFocus required value={name} onChange={(e) => setName(e.target.value)} className="flex-1 bg-transparent px-3 py-2 text-sm outline-none" />
              <span className="px-3 py-2 text-xs font-mono font-semibold bg-[#E0E0E0] dark:bg-[#383838] border-l border-[#C0C0C0]">.{format}</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold flex items-center gap-1.5"><ExternalLink className="h-3.5 w-3.5 text-[#1473e6]" />Nach dem Erstellen oeffnen mit:</label>
            <div className="flex flex-wrap gap-1.5">
              {selectedCard?.supportsWordCraft && <ChoiceChip active={openTarget === 'wordcraft'} onClick={() => setOpenTarget('wordcraft')} label="WordCraft" />}
              {selectedCard?.supportsGridCraft && <ChoiceChip active={openTarget === 'gridcraft'} onClick={() => setOpenTarget('gridcraft')} label="GridCraft" />}
              {selectedCard?.supportsDeckCraft && <ChoiceChip active={openTarget === 'deckcraft'} onClick={() => setOpenTarget('deckcraft')} label="DeckCraft" />}
              {!selectedCard?.isOffice && <ChoiceChip active={openTarget === 'inline'} onClick={() => setOpenTarget('inline')} label="Browser-Texteditor" />}
              <ChoiceChip active={openTarget === 'none'} onClick={() => setOpenTarget('none')} label="Nur anlegen" />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#CCCCCC] dark:border-[#454545]">
            <button type="button" onClick={onClose} className="rounded-lg border border-[#B0B0B0] bg-[#E5E5E5] dark:bg-[#3B3B3B] px-4 py-1.5 text-xs font-medium">Abbrechen</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white font-semibold px-4 py-1.5 text-xs shadow-sm transition">
              {saving ? 'Erstellt...' : openTarget === 'none' ? 'Nur erstellen' : 'Erstellen & oeffnen'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ChoiceChip({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${active ? 'bg-[#2E3238] text-white border-[#2E3238] dark:bg-[#1473e6] dark:border-[#1473e6]' : 'bg-[#F5F5F5] dark:bg-[#2A2A2A] border-[#BDBDBD] dark:border-[#4A4A4A]'}`}>
      {label}
    </button>
  );
}
