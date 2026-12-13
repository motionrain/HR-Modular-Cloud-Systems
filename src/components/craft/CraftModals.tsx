'use client';

import React, { useRef, useState } from 'react';
import { X, Save, Upload, Trash2, Type, CheckCircle2, AlertCircle } from 'lucide-react';
import { CloudFontInfo } from '@/lib/craft-fonts-sync';
import { formatBytesClient } from '@/lib/format';

export function CraftSaveAsModal({
  initialName,
  defaultExt,
  onConfirm,
  onClose,
}: {
  initialName: string;
  defaultExt: string;
  onConfirm: (finalName: string) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const finalName = trimmed.includes('.') ? trimmed : `${trimmed}${defaultExt}`;
    setSaving(true);
    try {
      await onConfirm(finalName);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#A8A8A8] dark:border-[#4A4A4A] shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 bg-[#DFDFDF] dark:bg-[#262626] border-b border-[#BDBDBD] dark:border-[#444444]">
          <div className="flex items-center gap-2 font-bold text-xs text-[#1E1E1E] dark:text-[#F0F0F0]">
            <Save className="h-4 w-4 text-[#1473e6]" />
            <span>Speichern unter (in HR Modular Cloud)</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-[#CCCCCC] dark:hover:bg-[#3F3F3F]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#333333] dark:text-[#D5D5D5] mb-1">
              Neuer Dateiname (wird im selben Cloud-Ordner angelegt)
            </label>
            <input
              type="text"
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] px-3 py-2 text-sm text-[#1E1E1E] dark:text-[#F0F0F0] outline-none focus:border-[#1473e6]"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#CCCCCC] dark:border-[#444444]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#B0B0B0] bg-[#E2E2E2] dark:bg-[#3B3B3B] px-3.5 py-1.5 text-xs font-medium"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white font-semibold px-4 py-1.5 text-xs"
            >
              {saving ? 'Speichert...' : 'Kopie speichern'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export function CloudFontsModal({
  fonts,
  onUploaded,
  onDeleted,
  onClose,
}: {
  fonts: CloudFontInfo[];
  onUploaded: () => Promise<void>;
  onDeleted: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleUpload = async (fileList: FileList) => {
    const arr = Array.from(fileList);
    if (arr.length === 0) return;
    setUploading(true);
    setMsg(null);
    try {
      const fd = new FormData();
      for (const f of arr) fd.append('fonts', f);
      const res = await fetch('/api/fonts', { method: 'POST', body: fd });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: 'err', text: json.error || 'Upload fehlgeschlagen' });
        return;
      }
      setMsg({
        type: 'ok',
        text: `${arr.length} Schriftart(en) fuer alle Teammitglieder eingespielt! Editor wird aktualisiert...`,
      });
      await onUploaded();
    } catch {
      setMsg({ type: 'err', text: 'Netzwerkfehler beim Hochladen.' });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-xl bg-[#EDEDED] dark:bg-[#323232] border border-[#A8A8A8] dark:border-[#4A4A4A] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-[#DFDFDF] dark:bg-[#262626] border-b border-[#BDBDBD] dark:border-[#444444]">
          <div className="flex items-center gap-2 font-bold text-xs text-[#1E1E1E] dark:text-[#F0F0F0]">
            <Type className="h-4 w-4 text-[#1473e6]" />
            <span>Cloud-Schriftarten fuer WordCraft</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-[#CCCCCC] dark:hover:bg-[#3F3F3F]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5 text-xs">
          <p className="text-[#4A4A4A] dark:text-[#CCCCCC] leading-relaxed">
            Lade hier <code>.ttf</code>, <code>.otf</code> oder <code>.ttc</code> Schriftarten hoch (z. B. Aptos, Arial, Calibri/Carlito oder deine Firmenschrift). Sie werden zentral in deiner Cloud gespeichert und automatisch beim Oeffnen von WordCraft geladen.
          </p>

          {msg && (
            <div
              className={`flex items-center gap-2 rounded-lg p-2.5 border ${
                msg.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              {msg.type === 'ok' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
              <span>{msg.text}</span>
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".ttf,.otf,.ttc"
              className="hidden"
              onChange={(e) => e.target.files && void handleUpload(e.target.files)}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white font-semibold px-3.5 py-2"
            >
              <Upload className="h-3.5 w-3.5" />
              {uploading ? 'Laedt hoch...' : 'Schriftarten (.ttf / .otf) hochladen'}
            </button>
            <span className="text-[11px] text-[#666666] dark:text-[#AAAAAA]">
              oder manuell in <code>public/fonts/</code> ablegen
            </span>
          </div>

          <div className="rounded-lg border border-[#C0C0C0] dark:border-[#464646] bg-[#F5F5F5] dark:bg-[#282828] max-h-56 overflow-y-auto divide-y divide-[#DCDCDC] dark:divide-[#3E3E3E]">
            {fonts.length === 0 ? (
              <div className="p-4 text-center text-[#666666] dark:text-[#999999]">
                Noch keine zusaetzlichen Cloud-Schriftarten hinterlegt. (Standard-Schriften Inter, Source Sans 3, Source Serif 4 &amp; JetBrains Mono sind immer eingebaut.)
              </div>
            ) : (
              fonts.map((f) => (
                <div key={f.name} className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{f.name}</div>
                    <div className="text-[10px] text-[#666666] dark:text-[#999999]">
                      {formatBytesClient(f.size)} • {f.source === 'cloud' ? 'Hochgeladen' : 'public/fonts'}
                    </div>
                  </div>
                  {f.source === 'cloud' && (
                    <button
                      type="button"
                      onClick={() => void onDeleted(f.name)}
                      className="p-1 rounded text-rose-600 hover:bg-rose-100"
                      title="Schriftart entfernen"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#B0B0B0] bg-[#E2E2E2] dark:bg-[#3B3B3B] px-4 py-1.5 font-medium"
            >
              Schliessen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
