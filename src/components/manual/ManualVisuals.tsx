'use client';

import React from 'react';

export type ManualVisualId =
  | 'start'
  | 'pony'
  | 'skillboard'
  | 'events'
  | 'kids'
  | 'chat'
  | 'calendar'
  | 'files'
  | 'finance'
  | 'admin';

export function ManualVisualCard({ id }: { id: ManualVisualId }) {
  if (id === 'start') {
    return (
      <div className="rounded-2xl bg-gradient-to-br from-sky-500/15 via-indigo-500/10 to-emerald-500/15 border border-sky-500/35 p-4 sm:p-5 space-y-3">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-sky-800 dark:text-sky-300">
          🖼️ So sieht deine obere Steuerleiste aus
        </div>

        {/* Mini-Kopfzeile der App */}
        <div className="rounded-xl bg-[#1E222A] text-white border border-[#3E4450] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-md">
          <div className="flex items-center gap-2">
            <span className="h-7 w-7 rounded-lg bg-[#1473e6] flex items-center justify-center text-sm shadow">
              ☁️
            </span>
            <span className="text-xs font-extrabold tracking-tight">HR Modular Cloud</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center rounded-lg bg-white/10 border border-white/15 px-2 py-1 text-[11px] font-extrabold">
              A+
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-200 px-2 py-1 text-[11px] font-bold">
              🤒 Abwesend
            </span>
            <span className="inline-flex items-center rounded-lg bg-white/10 px-2 py-1 text-[11px] font-bold">
              ☀️ / 🌙
            </span>
            <span className="relative inline-flex items-center justify-center rounded-lg bg-[#1473e6]/30 border border-[#60A5FA]/50 px-2 py-1 text-sm">
              🔔
              <span className="absolute -top-1.5 -right-1.5 h-4 min-w-[16px] px-1 rounded-full bg-rose-600 text-[9px] font-extrabold flex items-center justify-center">
                3
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold">
              <span className="h-5 w-5 rounded-full bg-emerald-600 text-[10px] font-extrabold flex items-center justify-center ring-2 ring-amber-400">
                DU
              </span>
              <span>Dein Name ▾</span>
            </span>
          </div>
        </div>

        {/* 4 Bild-Hinweise */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
          <div className="rounded-xl bg-white/85 dark:bg-[#1F2329] border border-[#D4D4DC] dark:border-[#3D424C] p-2.5 flex items-center gap-2.5">
            <span className="text-2xl shrink-0">🔔</span>
            <div>
              <div className="font-extrabold">Glocke &amp; Push</div>
              <div className="text-[11px] opacity-80">Chat, Events, Töne &amp; Handy-Alarm</div>
            </div>
          </div>
          <div className="rounded-xl bg-white/85 dark:bg-[#1F2329] border border-[#D4D4DC] dark:border-[#3D424C] p-2.5 flex items-center gap-2.5">
            <span className="text-2xl shrink-0">👁️</span>
            <div>
              <div className="font-extrabold">A+ Sehhilfe</div>
              <div className="text-[11px] opacity-80">1 Klick für große, kontrastreiche Schrift</div>
            </div>
          </div>
          <div className="rounded-xl bg-white/85 dark:bg-[#1F2329] border border-[#D4D4DC] dark:border-[#3D424C] p-2.5 flex items-center gap-2.5">
            <span className="text-2xl shrink-0">🔄</span>
            <div>
              <div className="font-extrabold">Bleibt auf deiner Seite</div>
              <div className="text-[11px] opacity-80">Merkt Modul, Tab &amp; Kanal bei F5</div>
            </div>
          </div>
          <div className="rounded-xl bg-white/85 dark:bg-[#1F2329] border border-[#D4D4DC] dark:border-[#3D424C] p-2.5 flex items-center gap-2.5">
            <span className="text-2xl shrink-0">📱</span>
            <div>
              <div className="font-extrabold">App &amp; Wischen</div>
              <div className="text-[11px] opacity-80">Auf Startbildschirm legen &amp; wischen</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (id === 'pony') {
    return (
      <div className="rounded-2xl bg-gradient-to-br from-emerald-500/15 via-teal-500/10 to-amber-500/15 border border-emerald-500/35 p-4 sm:p-5 space-y-3">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
          🖼️ Ablauf im Pony- &amp; Pferde-Plan (mit Live-XP fürs Skill Board)
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border-2 border-purple-400/50 p-3 space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-purple-600 text-white">
                1. Plan &amp; Woche A/B
              </span>
              <span className="text-xl">🐴</span>
            </div>
            <div className="rounded-lg bg-purple-500/10 border border-purple-500/30 px-2.5 py-2 text-xs">
              <div className="font-extrabold text-purple-800 dark:text-purple-200">Hummel • Woche A (gerade KW)</div>
              <div className="text-[11px] mt-0.5 font-semibold">👤 Dein Name • Jede Woche</div>
            </div>
            <p className="text-[11px] opacity-80">Termine einmalig, wöchentlich oder im A/B-Rhythmus planen.</p>
          </div>

          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border-2 border-emerald-400/50 p-3 space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                2. Pflege-Doku → XP
              </span>
              <span className="text-xl">✅</span>
            </div>
            <div className="flex flex-wrap gap-1 text-[10px] font-bold">
              <span className="rounded-full bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 px-2 py-0.5">
                🐎 Reiten (+XP)
              </span>
              <span className="rounded-full bg-sky-500/15 text-sky-800 dark:text-sky-200 px-2 py-0.5">
                🧹 Putzen &amp; Heu
              </span>
              <span className="rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-200 px-2 py-0.5">
                😊 Sehr gut
              </span>
            </div>
            <p className="text-[11px] opacity-80">Jede Doku zählt live im Horse Skill Board &amp; in der Historie.</p>
          </div>

          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border-2 border-amber-400/50 p-3 space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-600 text-white">
                3. Krank / Urlaub
              </span>
              <span className="text-xl">🤒</span>
            </div>
            <div className="rounded-lg bg-rose-500/10 border border-rose-500/35 px-2.5 py-2 text-[11px] space-y-1">
              <div className="line-through text-rose-700 dark:text-rose-300 font-bold">👤 Du (Ersatz gesucht)</div>
              <div className="inline-block rounded bg-amber-600 text-white px-2 py-0.5 text-[10px] font-extrabold">
                🤝 Vertretung übernehmen
              </div>
            </div>
            <p className="text-[11px] opacity-80">Urlaubsanträge werden von der Leitung genehmigt, Ersatz per 1 Klick.</p>
          </div>
        </div>
      </div>
    );
  }

  if (id === 'skillboard') {
    return (
      <div className="rounded-2xl bg-gradient-to-br from-violet-500/15 via-indigo-500/10 to-pink-500/15 border border-violet-500/35 p-4 sm:p-5 space-y-3">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-violet-800 dark:text-violet-300">
          🖼️ Horse Skill Board: Analyse, Direkt-Duell &amp; Trainingsbalance
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
          <div className="rounded-xl bg-white/90 dark:bg-[#1B202A] border border-sky-500/45 p-3 space-y-2 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="h-8 w-8 rounded-lg bg-[#1473e6] text-white font-black flex items-center justify-center text-xs">
                  HU
                </span>
                <div>
                  <div className="font-extrabold">Hummel</div>
                  <div className="text-[10px] opacity-70">Rang #1 • Balance 75%</div>
                </div>
              </div>
              <span className="rounded-md bg-amber-600 text-white px-2 py-0.5 text-[10px] font-black">
                G-5 • 63 XP
              </span>
            </div>
            <div className="flex flex-wrap gap-1 text-[10px] font-bold">
              <span className="rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5">
                😊 Wohlfühl 100%
              </span>
              <span className="rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 px-1.5 py-0.5">
                Üben: Freie Bew.
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-white/90 dark:bg-[#1B202A] border border-pink-500/45 p-3 space-y-2 shadow-sm">
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-pink-600 dark:text-pink-400">
              ⚔️ Direkt-Vergleich (VS)
            </div>
            <div className="flex items-center justify-between gap-1.5 text-[11px] font-extrabold">
              <span className="rounded-lg bg-[#1473e6]/15 border border-[#1473e6]/50 px-2 py-1 text-[#1473e6] dark:text-[#93C5FD]">
                🐴 Pferd A
              </span>
              <span className="rounded-full bg-[#2E3238] text-white px-2 py-0.5 text-[10px]">VS</span>
              <span className="rounded-lg bg-pink-500/15 border border-pink-500/50 px-2 py-1 text-pink-600 dark:text-pink-300">
                🐴 Pferd B
              </span>
            </div>
            <p className="text-[11px] opacity-80">5-Achsen-Radar, Zeitverlauf &amp; alle Pferde in einer Tabelle.</p>
          </div>

          <div className="rounded-xl bg-white/90 dark:bg-[#1B202A] border border-amber-500/45 p-3 space-y-2 shadow-sm">
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
              ⚙️ 5 Bereiche &amp; XP-Regeln
            </div>
            <div className="flex flex-wrap gap-1 text-[10px] font-bold">
              <span className="rounded bg-black/8 dark:bg-white/10 px-1.5 py-0.5">Reiten</span>
              <span className="rounded bg-black/8 dark:bg-white/10 px-1.5 py-0.5">Longieren</span>
              <span className="rounded bg-black/8 dark:bg-white/10 px-1.5 py-0.5">Bodenarbeit</span>
              <span className="rounded bg-black/8 dark:bg-white/10 px-1.5 py-0.5">Freie Bew.</span>
              <span className="rounded bg-black/8 dark:bg-white/10 px-1.5 py-0.5">Regeneration</span>
            </div>
            <p className="text-[11px] opacity-80">Filterbar nach 30 Tagen, 90 Tagen, 12 Monaten oder Gesamt.</p>
          </div>
        </div>
      </div>
    );
  }

  if (id === 'events') {
    return (
      <div className="rounded-2xl bg-gradient-to-br from-amber-500/15 via-rose-500/10 to-violet-500/15 border border-amber-500/35 p-4 sm:p-5 space-y-3">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
          🖼️ Beispiel: Ein Fest mit zwei Arten von Bereichen &amp; Posten
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border-2 border-emerald-500/50 p-3.5 space-y-2.5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold text-sm">🍟 Grill / Kasse / Springer</span>
              <span className="rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-800 dark:text-emerald-200 px-2 py-0.5 text-[10px] font-extrabold">
                🔓 Frei eintragen
              </span>
            </div>
            <div className="rounded-lg bg-[#F4F4F6] dark:bg-[#282C34] p-2.5 flex items-center justify-between gap-2">
              <div className="text-xs">
                <div className="font-bold">⏰ 10:00 – 12:00 Uhr</div>
                <div className="text-[11px] opacity-75">Posten: Pommes (1 Platz frei)</div>
              </div>
              <span className="rounded-lg bg-[#1473e6] text-white px-2.5 py-1.5 text-[11px] font-extrabold shrink-0">
                + Wählen
              </span>
            </div>
            <p className="text-[11px] opacity-80">
              Mit 1 Klick selbst eintragen – auch zusätzlich als Springer ohne Zeitkonflikt-Sperre!
            </p>
          </div>

          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border-2 border-amber-500/55 p-3.5 space-y-2.5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold text-sm">🐴 Pony führen</span>
              <span className="rounded-full bg-amber-500/20 border border-amber-500/50 text-amber-900 dark:text-amber-200 px-2 py-0.5 text-[10px] font-extrabold">
                🔒 Feste Zuteilung
              </span>
            </div>
            <div className="rounded-lg bg-[#F4F4F6] dark:bg-[#282C34] p-2.5 flex items-center justify-between gap-2">
              <div className="text-xs">
                <div className="font-bold">🐴 Hummel • 13:30 – 18:00</div>
                <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-bold">
                  Du bist eingeteilt ✓
                </div>
              </div>
              <span className="rounded-lg bg-amber-600 text-white px-2.5 py-1.5 text-[10px] font-extrabold shrink-0">
                🤒 Krank / Urlaub
              </span>
            </div>
            <p className="text-[11px] opacity-80">
              Die Leitung teilt fest zu. Meldest du dich krank/im Urlaub, wird genau dein Platz für Ersatz frei.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (id === 'kids') {
    return (
      <div className="rounded-2xl bg-gradient-to-br from-amber-500/15 via-yellow-500/10 to-sky-500/15 border border-amber-500/40 p-4 sm:p-5 space-y-3">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
          🖼️ So funktioniert der kleine Geist 👻 (Kinder &amp; Eltern)
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-stretch">
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-amber-400/50 p-3 text-center space-y-1.5">
            <div className="text-3xl">🧒</div>
            <div className="text-xs font-extrabold">1. Kind wählt einen Termin</div>
            <div className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-950/60 border border-dashed border-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 dark:text-amber-200">
              👻 Vorgemerkt
            </div>
            <p className="text-[11px] opacity-80">
              Der Eintrag erscheint sofort als kleiner Geist (gestrichelt).
            </p>
          </div>

          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-sky-400/50 p-3 text-center space-y-1.5">
            <div className="text-3xl">💬</div>
            <div className="text-xs font-extrabold">2. Eltern bekommen Bescheid</div>
            <div className="rounded-lg bg-sky-500/10 border border-sky-500/30 px-2 py-1 text-[10px] font-semibold">
              „👻 Bitte Termin bestätigen!“
            </div>
            <p className="text-[11px] opacity-80">
              Automatische Chat-Nachricht + gelbes Freigabe-Banner ganz oben.
            </p>
          </div>

          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-emerald-400/50 p-3 text-center space-y-1.5">
            <div className="text-3xl">👨‍👩‍👧</div>
            <div className="text-xs font-extrabold">3. Eltern entscheiden mit 1 Klick</div>
            <div className="flex flex-wrap justify-center gap-1 text-[10px] font-extrabold">
              <span className="rounded bg-emerald-600 text-white px-2 py-0.5">✅ OK</span>
              <span className="rounded bg-[#1473e6] text-white px-2 py-0.5">✏️ Ändern</span>
              <span className="rounded bg-amber-600 text-white px-2 py-0.5">🤝 Übernehmen</span>
            </div>
            <p className="text-[11px] opacity-80">
              Nach dem OK verschwindet der Geist und der Termin ist fest!
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (id === 'chat') {
    return (
      <div className="rounded-2xl bg-gradient-to-br from-blue-500/15 via-indigo-500/10 to-pink-500/15 border border-blue-500/35 p-4 sm:p-5 space-y-3">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-800 dark:text-blue-300">
          🖼️ Discord-Style Team-Chat: Kanäle, Twemojis, Mobil-Drawer &amp; Glocke
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-[#D0D0DC] dark:border-[#3D424C] p-3 space-y-1.5 shadow-sm text-xs">
            <div className="text-[10px] font-extrabold uppercase opacity-65">📂 Kategorien &amp; Gruppen</div>
            <div className="space-y-1 text-[11px] font-bold">
              <div className="rounded-lg bg-[#1473e6]/15 text-[#1473e6] dark:text-[#93C5FD] px-2 py-1">
                # allgemein
              </div>
              <div className="rounded-lg bg-black/5 dark:bg-white/5 px-2 py-1">
                🔒 Deine Privaten Gruppen (+ Gruppe)
              </div>
              <div className="rounded-lg bg-black/5 dark:bg-white/5 px-2 py-1">
                💬 1:1 Direktnachrichten
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-[#D0D0DC] dark:border-[#3D424C] p-3 space-y-2 shadow-sm">
            <div className="flex items-center gap-2">
              <span className="h-7 w-7 rounded-full bg-indigo-600 text-white text-xs font-extrabold flex items-center justify-center ring-2 ring-amber-400">
                H
              </span>
              <div>
                <div className="text-xs font-extrabold flex items-center gap-1.5">
                  <span>Hans</span>
                  <span className="rounded bg-indigo-600 text-white px-1.5 py-0.2 text-[9px]">Dev.</span>
                </div>
                <div className="text-[10px] opacity-65">Heute 14:20 • (bearbeitet)</div>
              </div>
            </div>
            <div className="text-xs rounded-lg bg-[#F2F3F7] dark:bg-[#2A2F38] px-2.5 py-1.5">
              Wer bringt am Samstag Kuchen mit? 🍰🐴
            </div>
            <div className="flex items-center gap-1.5 text-[10.5px] font-bold">
              <span className="rounded-full bg-blue-500/15 border border-blue-500/35 px-2 py-0.5">👍 4</span>
              <span className="rounded-full bg-rose-500/15 border border-rose-500/35 px-2 py-0.5">❤️ 2</span>
              <span className="rounded-full bg-emerald-500/15 border border-emerald-500/35 px-2 py-0.5">↑ Edit</span>
            </div>
          </div>

          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-[#D0D0DC] dark:border-[#3D424C] p-3 space-y-2 shadow-sm">
            <div className="text-[10px] font-extrabold uppercase opacity-65">📱 Handy-Eingabe wie Discord</div>
            <div className="rounded-full bg-[#F2F3F7] dark:bg-[#2A2F38] border border-[#BDBDBD] dark:border-[#464D5B] px-2.5 py-1.5 flex items-center justify-between text-[11px]">
              <span className="opacity-75 truncate">+ Nachricht...</span>
              <span className="font-bold">GIF • ⌨️ • ➤</span>
            </div>
            <div className="rounded-lg bg-sky-500/10 border border-sky-500/30 px-2.5 py-1.5 text-[10.5px] font-semibold">
              Emoji- &amp; GIF-Panel klappt <strong>unter</strong> dem Textfeld auf — nichts wird verdeckt!
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (id === 'calendar') {
    return (
      <div className="rounded-2xl bg-gradient-to-br from-violet-500/15 via-blue-500/10 to-emerald-500/15 border border-violet-500/35 p-4 sm:p-5 space-y-3">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-violet-800 dark:text-violet-300">
          🖼️ Team-Kalender (1 Woche / 2 Wochen / Monat) ↔ Live-Sync mit Kanban
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-[#D0D0DC] dark:border-[#3D424C] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="inline-flex rounded-lg bg-black/8 dark:bg-white/10 p-0.5 text-[10px] font-extrabold">
                <span className="rounded bg-[#1473e6] text-white px-2 py-0.5">1 Woche</span>
                <span className="px-2 py-0.5 opacity-75">2 Wochen</span>
                <span className="px-2 py-0.5 opacity-75">Monat</span>
              </div>
              <span className="rounded bg-[#2E3238] text-white px-2 py-0.5 text-[10px] font-bold">
                📥 .ics
              </span>
            </div>
            <div className="space-y-1 text-[11px]">
              <div className="rounded-lg bg-blue-500/15 border-l-4 border-[#1473e6] px-2 py-1 font-bold">
                09:00 Stallbesprechung • Team
              </div>
              <div className="rounded-lg bg-rose-500/15 border-l-4 border-rose-500 px-2 py-1 font-bold">
                ☑️ Dringende Aufgabe • Kanban (Fällig)
              </div>
              <div className="rounded-lg bg-emerald-500/15 border-l-4 border-emerald-500 px-2 py-1 font-bold">
                👥 Ponyfest • Eventplaner
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-[#D0D0DC] dark:border-[#3D424C] p-3 space-y-2">
            <div className="text-xs font-extrabold flex items-center justify-between">
              <span>✅ Aufgaben-Board (Kanban)</span>
              <span className="text-[10px] font-bold text-[#1473e6] dark:text-[#60A5FA]">
                Live → Kalender
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[10px]">
              <div className="rounded-lg bg-[#F0F0F4] dark:bg-[#2A2E36] p-1.5 space-y-1">
                <div className="font-extrabold text-zinc-600 dark:text-zinc-300">📋 Offen</div>
                <div className="rounded bg-white dark:bg-[#1B1E24] p-1 font-semibold shadow-sm">
                  Heu bestellen 📅 23.12.
                </div>
              </div>
              <div className="rounded-lg bg-[#F0F0F4] dark:bg-[#2A2E36] p-1.5 space-y-1">
                <div className="font-extrabold text-blue-600 dark:text-blue-400">🔧 In Arbeit</div>
                <div className="rounded bg-white dark:bg-[#1B1E24] p-1 font-semibold shadow-sm">
                  Plakat drucken ✓ 1/3
                </div>
              </div>
              <div className="rounded-lg bg-[#F0F0F4] dark:bg-[#2A2E36] p-1.5 space-y-1">
                <div className="font-extrabold text-emerald-600 dark:text-emerald-400">🎉 Erledigt</div>
                <div className="rounded bg-white dark:bg-[#1B1E24] p-1 font-semibold shadow-sm line-through opacity-75">
                  Kasse zählen
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (id === 'files') {
    return (
      <div className="rounded-2xl bg-gradient-to-br from-cyan-500/15 via-blue-500/10 to-indigo-500/15 border border-cyan-500/35 p-4 sm:p-5 space-y-3">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-cyan-800 dark:text-cyan-300">
          🖼️ Dateien, Craft Office Suite &amp; Cloud-Mail Pro
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-[#D0D0DC] dark:border-[#3D424C] p-3 space-y-1">
            <div className="text-2xl">🌍</div>
            <div className="font-extrabold">Globaler Ordner</div>
            <div className="text-[10px] opacity-75">Vereins-Dateien &amp; Versionen</div>
          </div>
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-[#D0D0DC] dark:border-[#3D424C] p-3 space-y-1">
            <div className="text-2xl">📝</div>
            <div className="font-extrabold">WordCraft</div>
            <div className="text-[10px] opacity-75">Briefe &amp; Berichte (.docx)</div>
          </div>
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-[#D0D0DC] dark:border-[#3D424C] p-3 space-y-1">
            <div className="text-2xl">📊</div>
            <div className="font-extrabold">Grid &amp; DeckCraft</div>
            <div className="text-[10px] opacity-75">Tabellen (.xlsx) &amp; Folien (.pptx)</div>
          </div>
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-[#D0D0DC] dark:border-[#3D424C] p-3 space-y-1">
            <div className="text-2xl">✉️</div>
            <div className="font-extrabold">Cloud-Mail Pro</div>
            <div className="text-[10px] opacity-75">Lokal, IMAP/SMTP &amp; Signaturen</div>
          </div>
        </div>
      </div>
    );
  }

  if (id === 'finance') {
    return (
      <div className="rounded-2xl bg-gradient-to-br from-emerald-500/15 via-teal-500/10 to-sky-500/15 border border-emerald-500/35 p-4 sm:p-5 space-y-3">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
          🖼️ Finanzen (SKR 42), Hybrid-Beleg-OCR &amp; Admin-Tresor
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-emerald-500/45 p-3 space-y-1">
            <div className="text-xl">📸</div>
            <div className="font-extrabold">1. Beleg scannen / PDF</div>
            <p className="text-[11px] opacity-80">
              Foto, PDF oder ZUGFeRD-E-Rechnung → Betrag, Datum, MwSt. &amp; Lieferant mit Mathe-Check.
            </p>
          </div>
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-sky-500/45 p-3 space-y-1">
            <div className="text-xl">📒</div>
            <div className="font-extrabold">2. SKR 42 &amp; Kostenstellen</div>
            <p className="text-[11px] opacity-80">
              Verbuchen nach Sphären, Girokonto/Barkasse sowie Zuordnung je Pferd oder Event.
            </p>
          </div>
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-amber-500/45 p-3 space-y-1">
            <div className="text-xl">🔐</div>
            <div className="font-extrabold">3. Tresor &amp; Berichte</div>
            <p className="text-[11px] opacity-80">
              Originalbelege sicher im Admin-Tresor ablegen, Monatsberichte prüfen &amp; exportieren.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // admin
  return (
    <div className="rounded-2xl bg-gradient-to-br from-indigo-500/15 via-violet-500/10 to-amber-500/15 border border-indigo-500/35 p-4 sm:p-5 space-y-3">
      <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-800 dark:text-indigo-300">
        🖼️ Cockpit für Entwickler-Admin, Vorstand, Manager &amp; Verwaltung
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
        <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-indigo-500/45 p-3 space-y-1">
          <div className="text-xl">🛡️</div>
          <div className="font-extrabold">6 Rollen &amp; Matrix</div>
          <p className="text-[11px] opacity-80">
            Entwickler, 1./2. Vorstand, Manager, Verwaltung, Benutzer + 23-Rechte-Zusatzrollen &amp; Theme-Schutz.
          </p>
        </div>
        <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-amber-500/45 p-3 space-y-1">
          <div className="text-xl">✨</div>
          <div className="font-extrabold">Admin-Style Studio</div>
          <p className="text-[11px] opacity-80">
            16 animierte Avatar-Effekte (Runen-Rad, Feuer, Blitze, Binär), 9 Profil-Banner &amp; Status-LEDs.
          </p>
        </div>
        <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-emerald-500/45 p-3 space-y-1">
          <div className="text-xl">🎨</div>
          <div className="font-extrabold">Menü &amp; White-Label</div>
          <p className="text-[11px] opacity-80">
            Alle Texte, Modulnamen, Startseite, GIF- &amp; OCR-APIs frei an deinen Verein/Betrieb anpassen.
          </p>
        </div>
        <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-sky-500/45 p-3 space-y-1">
          <div className="text-xl">🚀</div>
          <div className="font-extrabold">Backups &amp; Auto-Deploy</div>
          <p className="text-[11px] opacity-80">
            1-Klick-Vollbackups, GitHub-Updater &amp; NUC Live-Deploy-Monitor mit Push-/Chat-Alarmen.
          </p>
        </div>
      </div>
    </div>
  );
}
