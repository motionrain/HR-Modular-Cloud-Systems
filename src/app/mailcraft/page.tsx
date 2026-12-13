'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { HRBrandLogo } from '@/components/icons/HRIcons';
import { MailCraftFrame } from '@/components/mail/MailCraftFrame';

export default function MailCraftStandalonePage() {
  return (
    <div className="h-screen flex flex-col bg-[#242424] text-[#F0F0F0]">
      <header className="h-11 bg-[#1E1E1E] border-b border-[#3D3D3D] px-3 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold rounded-lg border border-[#4A4A4A] bg-[#323232] hover:bg-[#3E3E3E] px-2.5 py-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Zur Cloud
          </Link>
          <HRBrandLogo className="h-6 w-6" />
          <span className="font-bold text-xs sm:text-sm">MailCraft (Rust WebAssembly)</span>
        </div>
      </header>
      <MailCraftFrame standalone />
    </div>
  );
}
