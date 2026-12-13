'use client';

import React from 'react';
import { PackagePlus, CheckCircle2 } from 'lucide-react';

interface ModuleSlotNoticeProps {
  title: string;
  updatePackName: string;
  description: string;
  features: string[];
}

export function ModuleSlotNotice({
  title,
  updatePackName,
  description,
  features,
}: ModuleSlotNoticeProps) {
  return (
    <div className="max-w-3xl mx-auto mt-6 rounded-3xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-8 shadow-sm">
      <div className="flex items-center gap-3 mb-4">
        <div className="h-12 w-12 rounded-2xl bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400 flex items-center justify-center">
          <PackagePlus className="h-6 w-6" />
        </div>
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">
            Modul-Slot bereit • {updatePackName}
          </span>
          <h2 className="text-2xl font-bold text-[#1E1E1E] dark:text-[#F2F2F2]">{title}</h2>
        </div>
      </div>

      <p className="text-sm text-[#4A4A4A] dark:text-[#CCCCCC] leading-relaxed mb-6">
        {description}
      </p>

      <div className="rounded-2xl bg-[#E4E4E4] dark:bg-[#2A2A2A] border border-[#C4C4C4] dark:border-[#484848] p-5">
        <div className="text-xs font-semibold uppercase tracking-wider text-[#5A5A5A] dark:text-[#A3A3A3] mb-3">
          Geplante Funktionen in diesem Update-Paket
        </div>
        <ul className="space-y-2.5">
          {features.map((feat) => (
            <li key={feat} className="flex items-start gap-2.5 text-sm text-[#2E2E2E] dark:text-[#E0E0E0]">
              <CheckCircle2 className="h-4 w-4 text-brand-600 shrink-0 mt-0.5" />
              <span>{feat}</span>
            </li>
          ))}
        </ul>
      </div>

      <p className="text-xs text-[#5A5A5A] dark:text-[#A3A3A3] mt-5">
        Installation: Einfach das entsprechende ZIP-Archiv (<strong>{updatePackName}</strong>) in denselben Projektordner entpacken – dieser Platzhalter wird automatisch durch das vollstaendige Modul ersetzt.
      </p>
    </div>
  );
}
