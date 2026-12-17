'use client';

import React from 'react';

export type ManualVisualId =
  | 'start'
  | 'pony'
  | 'events'
  | 'kids'
  | 'chat'
  | 'calendar'
  | 'files'
  | 'admin';

export function ManualVisualCard({ id }: { id: ManualVisualId }) {
  if (id === 'start') {
    return (
      <div className="rounded-2xl bg-gradient-to-br from-sky-500/15 via-indigo-500/10 to-emerald-500/15 border border-sky-500/35 p-4 sm:p-5 space-y-3">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-sky-800 dark:text-sky-300">
          🖼️ So sieht deine obere Leiste aus
        </div>

        {/* Mini-Kopfzeile der App */}
        <div className="rounded-xl bg-[#242830] text-white border border-[#3E4450] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-md">
          <div className="flex items-center gap-2">
            <span className="h-7 w-7 rounded-lg bg-[#1473e6] flex items-center justify-center text-sm shadow">
              🐴
            </span>
            <span className="text-xs font-extrabold tracking-tight">PonyCloud</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px] font-bold">
              ☀️ / 🌙
            </span>
            <span className="relative inline-flex items-center justify-center rounded-lg bg-[#1473e6]/30 border border-[#60A5FA]/50 px-2 py-1 text-sm">
              🔔
              <span className="absolute -top-1.5 -right-1.5 h-4 min-w-[16px] px-1 rounded-full bg-rose-600 text-[9px] font-extrabold flex items-center justify-center">
                3
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold">
              <span className="h-5 w-5 rounded-md bg-emerald-600 text-[10px] font-extrabold flex items-center justify-center">
                DU
              </span>
              <span>Dein Name ▾</span>
            </span>
          </div>
        </div>

        {/* 3 Bild-Hinweise */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <div className="rounded-xl bg-white/85 dark:bg-[#1F2329] border border-[#D4D4DC] dark:border-[#3D424C] p-2.5 flex items-center gap-2.5">
            <span className="text-2xl shrink-0">🔔</span>
            <div>
              <div className="font-extrabold">Glocke oben</div>
              <div className="text-[11px] opacity-80">Zeigt neue Nachrichten &amp; Einteilungen</div>
            </div>
          </div>
          <div className="rounded-xl bg-white/85 dark:bg-[#1F2329] border border-[#D4D4DC] dark:border-[#3D424C] p-2.5 flex items-center gap-2.5">
            <span className="text-2xl shrink-0">👁️</span>
            <div>
              <div className="font-extrabold">Große Schrift</div>
              <div className="text-[11px] opacity-80">Im Namens-Menü riesig &amp; leicht lesbar</div>
            </div>
          </div>
          <div className="rounded-xl bg-white/85 dark:bg-[#1F2329] border border-[#D4D4DC] dark:border-[#3D424C] p-2.5 flex items-center gap-2.5">
            <span className="text-2xl shrink-0">📱</span>
            <div>
              <div className="font-extrabold">Wie eine App</div>
              <div className="text-[11px] opacity-80">Auf den Startbildschirm legen &amp; wischen</div>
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
          🖼️ Dein Weg im Pony-Plan in 3 Schritten
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {/* Schritt 1 */}
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border-2 border-purple-400/50 p-3 space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-purple-600 text-white">
                1. Schauen
              </span>
              <span className="text-xl">🐴</span>
            </div>
            <div className="rounded-lg bg-purple-500/10 border border-purple-500/30 px-2.5 py-2 text-xs">
              <div className="font-extrabold text-purple-800 dark:text-purple-200">Hummel • Heute</div>
              <div className="text-[11px] mt-0.5 font-semibold">👤 Dein Name</div>
            </div>
            <p className="text-[11px] opacity-80">Sieh sofort, welches Pony heute dran ist.</p>
          </div>

          {/* Schritt 2 */}
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border-2 border-emerald-400/50 p-3 space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                2. Abhaken
              </span>
              <span className="text-xl">✅</span>
            </div>
            <div className="flex flex-wrap gap-1 text-[10px] font-bold">
              <span className="rounded-full bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 px-2 py-0.5">
                🧹 Gemistet
              </span>
              <span className="rounded-full bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 px-2 py-0.5">
                🥕 Gefüttert
              </span>
              <span className="rounded-full bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 px-2 py-0.5">
                😊 Sehr gut
              </span>
            </div>
            <p className="text-[11px] opacity-80">Nach dem Stall kurz tippen, was du gemacht hast.</p>
          </div>

          {/* Schritt 3 */}
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border-2 border-amber-400/50 p-3 space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-600 text-white">
                3. Krank / Urlaub?
              </span>
              <span className="text-xl">🤒</span>
            </div>
            <div className="rounded-lg bg-rose-500/10 border border-rose-500/35 px-2.5 py-2 text-[11px] space-y-1">
              <div className="line-through text-rose-700 dark:text-rose-300 font-bold">👤 Du (Krank)</div>
              <div className="inline-block rounded bg-amber-600 text-white px-2 py-0.5 text-[10px] font-extrabold">
                🤝 Ersatz übernehmen
              </div>
            </div>
            <p className="text-[11px] opacity-80">Andere Mitglieder sehen es sofort und springen ein.</p>
          </div>
        </div>
      </div>
    );
  }

  if (id === 'events') {
    return (
      <div className="rounded-2xl bg-gradient-to-br from-amber-500/15 via-rose-500/10 to-violet-500/15 border border-amber-500/35 p-4 sm:p-5 space-y-3">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
          🖼️ Beispiel: Ein Fest mit zwei Arten von Bereichen
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Frei eintragen */}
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
                <div className="text-[11px] opacity-75">Posten: Pommes (1 frei)</div>
              </div>
              <span className="rounded-lg bg-[#1473e6] text-white px-2.5 py-1.5 text-[11px] font-extrabold shrink-0">
                + Wählen
              </span>
            </div>
            <p className="text-[11px] opacity-80">
              Hier darf sich jedes Mitglied mit einem Klick selbst eintragen – auch zusätzlich als Springer!
            </p>
          </div>

          {/* Gesperrt / Feste Zuteilung */}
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
              Die Leitung teilt ein. Meldest du dich krank/im Urlaub, wird genau dein Platz zur Vertretung frei.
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
              Der Eintrag erscheint zuerst als kleiner Geist (gestrichelt).
            </p>
          </div>

          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-sky-400/50 p-3 text-center space-y-1.5">
            <div className="text-3xl">💬</div>
            <div className="text-xs font-extrabold">2. Eltern bekommen Nachricht</div>
            <div className="rounded-lg bg-sky-500/10 border border-sky-500/30 px-2 py-1 text-[10px] font-semibold">
              „👻 Bitte Termin bestätigen!“
            </div>
            <p className="text-[11px] opacity-80">
              Mama oder Papa sehen die Anfrage direkt im Chat &amp; oben als Banner.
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
          🖼️ Team-Chat &amp; Benachrichtigungs-Glocke
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Mini-Chat-Nachricht */}
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-[#D0D0DC] dark:border-[#3D424C] p-3 space-y-2 shadow-sm">
            <div className="flex items-center gap-2">
              <span className="h-7 w-7 rounded-full bg-indigo-600 text-white text-xs font-extrabold flex items-center justify-center">
                S
              </span>
              <div>
                <div className="text-xs font-extrabold flex items-center gap-1.5">
                  <span>Sarah</span>
                  <span className="rounded bg-pink-600 text-white px-1.5 py-0.2 text-[9px]">Event-Team</span>
                </div>
                <div className="text-[10px] opacity-65">Heute 14:20</div>
              </div>
            </div>
            <div className="text-xs rounded-lg bg-[#F2F3F7] dark:bg-[#2A2F38] px-2.5 py-2">
              Hallo zusammen! 🐴 Wer bringt am Samstag noch einen Kuchen mit? 🍰
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold">
              <span className="rounded-full bg-blue-500/15 border border-blue-500/35 px-2 py-0.5">👍 4</span>
              <span className="rounded-full bg-rose-500/15 border border-rose-500/35 px-2 py-0.5">❤️ 2</span>
              <span className="rounded-full bg-amber-500/15 border border-amber-500/35 px-2 py-0.5">🍰 3</span>
            </div>
          </div>

          {/* Mini-Glocke */}
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-[#D0D0DC] dark:border-[#3D424C] p-3 space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold">🔔 Benachrichtigungen</span>
              <span className="rounded-full bg-rose-600 text-white text-[10px] font-extrabold px-2 py-0.5">
                2 neu
              </span>
            </div>
            <div className="rounded-lg bg-sky-500/10 border border-sky-500/30 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
              <span className="font-bold">📱 Handy-Mitteilungen</span>
              <span className="rounded-md bg-[#1473e6] text-white px-2 py-0.5 text-[10px] font-extrabold">
                Erlauben
              </span>
            </div>
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1.5 text-[11px]">
              <strong>📅 Neue Einteilung:</strong> Ponyfest • Hummel (10:00–13:00)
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
          🖼️ Team-Kalender &amp; Aufgaben-Board
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Mini-Kalender */}
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-[#D0D0DC] dark:border-[#3D424C] p-3 space-y-2">
            <div className="text-xs font-extrabold flex items-center justify-between">
              <span>📅 Samstag • Ponyfest</span>
              <span className="rounded bg-[#2E3238] text-white px-2 py-0.5 text-[10px]">📥 .ics</span>
            </div>
            <div className="rounded-lg bg-emerald-600 text-white px-2.5 py-1.5 text-xs font-bold">
              🎪 Ponyfest 10:00–18:00 • Ponyhof
            </div>
            <div className="rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-1 text-[11px] font-bold text-emerald-800 dark:text-emerald-200 text-center">
              👥 Schichten &amp; Bereiche öffnen →
            </div>
          </div>

          {/* Mini-Kanban */}
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-[#D0D0DC] dark:border-[#3D424C] p-3 space-y-2">
            <div className="text-xs font-extrabold">✅ Aufgaben-Board (einfach ziehen!)</div>
            <div className="grid grid-cols-3 gap-1.5 text-[10px]">
              <div className="rounded-lg bg-[#F0F0F4] dark:bg-[#2A2E36] p-1.5 space-y-1">
                <div className="font-extrabold text-zinc-600 dark:text-zinc-300">📋 Offen</div>
                <div className="rounded bg-white dark:bg-[#1B1E24] p-1 font-semibold shadow-sm">
                  Bänke holen
                </div>
              </div>
              <div className="rounded-lg bg-[#F0F0F4] dark:bg-[#2A2E36] p-1.5 space-y-1">
                <div className="font-extrabold text-blue-600 dark:text-blue-400">🔧 In Arbeit</div>
                <div className="rounded bg-white dark:bg-[#1B1E24] p-1 font-semibold shadow-sm">
                  Plakat drucken
                </div>
              </div>
              <div className="rounded-lg bg-[#F0F0F4] dark:bg-[#2A2E36] p-1.5 space-y-1">
                <div className="font-extrabold text-emerald-600 dark:text-emerald-400">🎉 Erledigt</div>
                <div className="rounded bg-white dark:bg-[#1B1E24] p-1 font-semibold shadow-sm">
                  Kasse zählen ✓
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
          🖼️ Dateien, Office &amp; Cloud-Mail auf einen Blick
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-[#D0D0DC] dark:border-[#3D424C] p-3 space-y-1">
            <div className="text-2xl">🌍</div>
            <div className="font-extrabold">Globaler Ordner</div>
            <div className="text-[10px] opacity-75">Vereins-Dateien für alle</div>
          </div>
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-[#D0D0DC] dark:border-[#3D424C] p-3 space-y-1">
            <div className="text-2xl">📝</div>
            <div className="font-extrabold">WordCraft</div>
            <div className="text-[10px] opacity-75">Briefe &amp; Texte (.docx)</div>
          </div>
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-[#D0D0DC] dark:border-[#3D424C] p-3 space-y-1">
            <div className="text-2xl">📊</div>
            <div className="font-extrabold">GridCraft</div>
            <div className="text-[10px] opacity-75">Tabellen &amp; Listen (.xlsx)</div>
          </div>
          <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-[#D0D0DC] dark:border-[#3D424C] p-3 space-y-1">
            <div className="text-2xl">✉️</div>
            <div className="font-extrabold">Cloud-Mail</div>
            <div className="text-[10px] opacity-75">Nachrichten &amp; Rundmails</div>
          </div>
        </div>
      </div>
    );
  }

  // admin
  return (
    <div className="rounded-2xl bg-gradient-to-br from-indigo-500/15 via-violet-500/10 to-amber-500/15 border border-indigo-500/35 p-4 sm:p-5 space-y-3">
      <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-800 dark:text-indigo-300">
        🖼️ Ablauf für Admin, Manager &amp; Verwaltung
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-amber-500/45 p-3 space-y-1">
          <div className="text-xl">🙈</div>
          <div className="font-extrabold">1. Als Entwurf planen</div>
          <p className="text-[11px] opacity-80">
            Bereiche, Posten (z. B. Pferde), 🔒 Gesperrt / 🔓 Frei und feste Zuteilungen in Ruhe vorbereiten.
          </p>
        </div>
        <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-emerald-500/45 p-3 space-y-1">
          <div className="text-xl">🌍</div>
          <div className="font-extrabold">2. Veröffentlichen</div>
          <p className="text-[11px] opacity-80">
            1 Klick → alle Mitglieder sehen das Event, es landet im Kalender &amp; Eingeteilte bekommen eine 🔔 Meldung.
          </p>
        </div>
        <div className="rounded-xl bg-white/90 dark:bg-[#1F2329] border border-sky-500/45 p-3 space-y-1">
          <div className="text-xl">🖨️</div>
          <div className="font-extrabold">3. Drucken &amp; Sichern</div>
          <p className="text-[11px] opacity-80">
            Einsatzliste für das Fest ausdrucken (PDF/Excel), Finanzen (SKR 42) &amp; Vollbackups im Admin-Center.
          </p>
        </div>
      </div>
    </div>
  );
}
