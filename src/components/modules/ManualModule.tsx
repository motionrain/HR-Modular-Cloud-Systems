'use client';

import React, { useMemo, useState } from 'react';
import {
  BookOpen, Download, PenTool, Search, Mail, ShieldCheck, CheckCircle2, AlertCircle,
} from 'lucide-react';
import { PublicUser } from '@/types';

interface ManualSection {
  id: string;
  num: string;
  title: string;
  summary: string;
  bullets: Array<{ lead: string; text: string }>;
}

const MANUAL_SECTIONS: ManualSection[] = [
  {
    id: 'start',
    num: '1',
    title: 'Anmeldung, Oberflaeche & Startseite',
    summary: 'Erster Login, Navigation, Hell-/Dunkel-Design, 6 Live-Kennzahlen und die interaktive Wetterstation.',
    bullets: [
      { lead: 'Pony-Einteilungsplan, Pflege-Doku & Historie:', text: 'Direkt nach dem Login siehst du auf der Startseite den Pony-Einteilungsplan (Woche A = gerade KW, Woche B = ungerade KW). Mit „Erledigt / Doku“ dokumentieren Benutzer & Kinder kinderleicht ihre erledigten Aufgaben (Gemistet, Gefuettert, Wasser, Geputzt, Hufe, Bewegt, Alles OK). Admin und Manager koennen ueber „Historie & Log“ alle Pflege-Nachweise filtern und als CSV oder PDF exportieren.' },
      { lead: 'Anmelden & Passwort:', text: 'Neue Konten legt der Admin an. Aendere nach dem ersten Login unter „Mein Profil -> Passwort aendern“ dein eigenes Passwort.' },
      { lead: 'Navigation & Design:', text: 'Ueber die linke Seitenleiste und die obere Leiste erreichst du alle Module. Der Schalter oben rechts wechselt dauerhaft zwischen Dark Mode (Standard) und Light Mode.' },
      { lead: 'Wetterstation Pro:', text: 'Zeigt aktuelles Wetter, Luftqualitaet (AQI/PM2.5/UV), Mondphase, 7-Tage-Kurve (jeder Tag fuer 24h-Details anklickbar), Windrose sowie zwei animierte Live-Wetterkarten (Wolkenzug, Wind & Regenradar).' },
    ],
  },
  {
    id: 'files',
    num: '2',
    title: 'Dateien, Globaler Ordner & Teilen',
    summary: 'Deine zentrale Datenablage inkl. Drag & Drop Upload, Versionierung, Bild-Vorschau, ZIP-Download und Freigaben.',
    bullets: [
      { lead: 'Hochladen & Versionen:', text: 'Ziehe Dateien per Drag & Drop ins Fenster oder klicke auf „Hochladen“. Gleiche Dateinamen erzeugen automatisch Version v2, v3 usw.' },
      { lead: 'Globaler Ordner:', text: 'Gemeinsamer Team-Ordner fuer alle Benutzer. Alle koennen einsehen & laden; Admin, Manager, Verwaltung (und einzeln freigeschaltete Benutzer) duerfen hochladen und Dokumente anlegen.' },
      { lead: 'Teilen:', text: 'Intern an Teammitglieder (Ansehen / Download / Bearbeiten) oder als oeffentlicher Link mit optionalem Passwort und Ablaufdatum.' },
    ],
  },
  {
    id: 'office',
    num: '3',
    title: 'Craft Office Suite (WordCraft, GridCraft, DeckCraft)',
    summary: 'Texte (.docx), Tabellen (.xlsx) und Praesentationen (.pptx) direkt im Browser bearbeiten – ohne zusaetzliche Software.',
    bullets: [
      { lead: 'AutoSave & Strg+S:', text: 'Alle drei Editoren speichern automatisch 3 Sekunden nach deiner letzten Eingabe sowie beim Klick auf „<- Cloud“. Manuelles Speichern (Strg+S) erzeugt eine neue Version.' },
      { lead: 'Schriftarten & Export:', text: 'In WordCraft waehlst du oben ueber das Such-Dropdown aus allen eingebauten und Cloud-Schriften. Ueber „Export“ speicherst du PDFs, CSVs oder PNGs direkt in Cloud & PC.' },
      { lead: 'GPU / WebGL2:', text: 'Falls ein Editor auf aelterer Hardware leer bleibt, oben rechts auf „GPU“ klicken, um auf WebGL2 umzuschalten.' },
    ],
  },
  {
    id: 'tasks',
    num: '4',
    title: 'Aufgaben-Board (Kanban)',
    summary: 'Trello-aehnliche Boards mit Spalten, Drag & Drop, Prioritaeten, Labels, Zuweisungen und Checklisten.',
    bullets: [
      { lead: 'Drag & Drop:', text: 'Ziehe Karten einfach zwischen den Spalten (Offen, In Arbeit, Pruefung, Erledigt) oder lege rechts weitere Spalten und oben neue Boards an.' },
      { lead: 'Startseiten-Zaehler:', text: 'Alle Karten ausserhalb von „Erledigt“ zaehlen live als „Offene Aufgaben“ auf deiner Startseite.' },
    ],
  },
  {
    id: 'calendar',
    num: '5',
    title: 'Team-Kalender & .ics-Export',
    summary: 'Gemeinsamer Vollbild-Monatskalender fuer alle Mitglieder inkl. Export fuer Outlook, Apple Kalender & Smartphone.',
    bullets: [
      { lead: 'Termine pflegen:', text: 'Klicke direkt auf einen Tag oder oben auf „Neuer Termin“, um Titel, Zeitraum, Ort, Kategorie und Farbe einzutragen.' },
      { lead: '.ics-Export:', text: 'Einzelne Termine oder der gesamte Team-Kalender lassen sich mit einem Klick als .ics-Datei herunterladen.' },
    ],
  },
  {
    id: 'shifts',
    num: '6',
    title: 'Schichtplaner (1/2/4/6 Wochen), Farben & Statistik',
    summary: 'Zeitskala 07:00–22:00 Uhr mit 2 parallelen Spalten pro Tag, 30-Min-Einrasten, Wiederholungen und Detail-Analyse.',
    bullets: [
      { lead: 'Ansichten 1, 2, 4 & 6 Wochen:', text: 'Alle Ansichten nutzen dasselbe scrollbare Zeitraster (07:00–22:00) mit klaren Tages-Trennlinien, 2 Spalten fuer ueberschneidende Schichten und 30-Min-Snap.' },
      { lead: 'Ziehen & Groesse aendern:', text: 'Admin, Manager & Verwaltung verschieben Kacheln per Drag & Drop (auch zwischen Wochen & Spalten) und ziehen die obere/untere Kante fuer Start-/Endzeit im 30-Min-Raster.' },
      { lead: 'Farben & Taetigkeiten:', text: 'Ueber „Farben & Taetigkeiten“ ordnest du jeder Farbe einen Namen (z. B. Stall, Ponyfuehren, Werkstatt), Standardzeiten und einen Ort zu.' },
      { lead: 'Detail-Statistik:', text: 'Zeigt pro Farbe wer die meisten Stunden geleistet hat, die haeufigsten Wochentage/Termine sowie mit welchem Mitarbeiter die meisten gemeinsamen Schichten stattfanden (inkl. CSV-Export).' },
    ],
  },
  {
    id: 'chat',
    num: '7',
    title: 'Interner Team-Chat (Discord-Stil)',
    summary: 'Themen-Kanaele, 1:1-Chats, Emojis, Reaktionen, Antworten, angepinnte Nachrichten, Datei-Vorschau & YouTube-Player.',
    bullets: [
      { lead: 'Interaktionen:', text: 'Beim Ueberfahren einer Nachricht erscheinen 5 Schnell-Reaktionen, Emoji-Picker, Antworten-Button (mit Sprung-Zitat) und Pin-Symbol.' },
      { lead: 'Medien & Dateien:', text: 'Ueber die Bueroklammer teilst du Cloud-Dateien oder laedst direkt vom PC hoch (mit Bild- & Dokument-Vorschau). YouTube-Links lassen sich direkt im Chat abspielen.' },
    ],
  },
  {
    id: 'mail',
    num: '8',
    title: 'Mail & MailCraft (Lokal, IMAP/SMTP & JMAP-Bridge)',
    summary: 'Lokale Cloud-Postfaecher, externe IMAP/SMTP-Konten (mail.de, GMX, WEB.DE, Gmail...) und volles MailCraft Web.',
    bullets: [
      { lead: 'Cloud-Mail:', text: 'Jeder Benutzer besitzt sofort <name>@hr-cloud.local (inkl. @alle-Rundmail und Cloud-Anhaengen). Unter „Externe Konten“ verbindest du externe Postfaecher per IMAP/SMTP (AES-256-GCM verschluesselt).' },
      { lead: 'MailCraft Web (JMAP-Bridge Pro):', text: 'Alle externen Konten werden ueber unsere JMAP-Bruecke automatisch inklusive HTML-Signaturen, eingebetteten Signatur-Bildern, Dateianhaengen und Gelesen/Loeschen-Sync an MailCraft Web durchgereicht.' },
    ],
  },
  {
    id: 'finance',
    num: '9',
    title: 'Vereins-Finanzplaner & Buchhaltung (nur Verwaltung)',
    summary: 'Einnahmen, Ausgaben, SKR-42-Sphaeren, Bankkonten, Barkasse, Veranstaltungen & Erinnerungen (nur Admin, Manager & Verwaltung).',
    bullets: [
      { lead: 'Geschuetzter Zugriff:', text: 'Nur Admin, Manager und Verwaltung sehen das Modul „Finanzen“. Normale Benutzer haben keinen Zugriff auf Kontostaende oder Belege.' },
      { lead: 'SKR 42 & Ponyverein:', text: 'Buchungen werden den 4 steuerlichen Sphaeren (Ideeller Bereich, Vermoegensverwaltung, Zweckbetrieb, Wirtschaftlicher Geschaeftsbetrieb), Veranstaltungen/Kostenstellen sowie optional einzelnen Ponys zugeordnet.' },
      { lead: 'Planung & Erinnerungen:', text: 'Offene Rechnungen oder wiederkehrende Beitraege als „Geplant“ mit Faelligkeit & Erinnerung (optional auch im Team-Kalender) anlegen und per 1 Klick als bezahlt verbuchen.' },
    ],
  },
  {
    id: 'roles',
    num: '10',
    title: 'Benutzer, Online-Status, Rollen & Rechte',
    summary: 'Echter Online-Status („Zuletzt vor X Stunden/Tagen“) und klare 4-stufige Rollenverteilung.',
    bullets: [
      { lead: 'Admin:', text: 'Vollzugriff: Benutzer anlegen, Name/Passwort/Quota/Rollen aendern, Globalen Ordner schalten, Schichten planen, Logs einsehen.' },
      { lead: 'Manager & Verwaltung:', text: 'Zugriff aufs Admin-Panel zum Sperren/Entsperren und fuer das Online-/Aktivitaets-Log; duerfen im Globalen Ordner hochladen und Schichten planen.' },
      { lead: 'Benutzer:', text: 'Nutzt alle Arbeitsmodule, sieht Globalen Ordner & Schichtplan ein (Schreibrecht im Globalen Ordner bei Bedarf einzeln durch Admin freischaltbar).' },
    ],
  },
];

export function ManualModule({ user }: { user: PublicUser }) {
  const [search, setSearch] = useState('');
  const [openingWc, setOpeningWc] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const filteredSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return MANUAL_SECTIONS;
    return MANUAL_SECTIONS.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.bullets.some(
          (b) => b.lead.toLowerCase().includes(q) || b.text.toLowerCase().includes(q)
        )
    );
  }, [search]);

  const handleOpenInWordCraft = async () => {
    setOpeningWc(true);
    setNotice(null);
    const preTab = window.open('', '_blank');
    try {
      const docRes = await fetch('/docs/HR-Modular-Cloud_Einsteiger-Handbuch.docx', { cache: 'no-store' });
      if (!docRes.ok) {
        if (preTab && !preTab.closed) preTab.close();
        setNotice({ type: 'err', text: 'Handbuch-DOCX konnte nicht geladen werden.' });
        return;
      }
      const blob = await docRes.blob();
      const saveRes = await fetch(
        `/api/files/save-binary?name=${encodeURIComponent('HR-Modular-Cloud_Einsteiger-Handbuch.docx')}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: blob,
        }
      );
      const json = await saveRes.json();
      if (!saveRes.ok || !json.node?._id) {
        if (preTab && !preTab.closed) preTab.close();
        setNotice({ type: 'err', text: json.error || 'Speichern in Cloud fehlgeschlagen.' });
        return;
      }
      const url = `/wordcraft/${encodeURIComponent(json.node._id)}`;
      if (preTab && !preTab.closed) {
        preTab.location.href = url;
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      setNotice({
        type: 'ok',
        text: 'Handbuch in deinen Dateien gespeichert und in WordCraft geoeffnet.',
      });
    } catch {
      if (preTab && !preTab.closed) preTab.close();
      setNotice({ type: 'err', text: 'Netzwerkfehler beim Oeffnen in WordCraft.' });
    } finally {
      setOpeningWc(false);
    }
  };

  return (
    <div className="w-full space-y-5">
      {/* Kopf-Banner */}
      <div className="rounded-2xl bg-[#2E3238] text-[#F2F2F2] border border-[#454A52] p-5 sm:p-6 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="h-14 w-14 rounded-xl bg-[#1473e6] text-white flex items-center justify-center shrink-0 shadow">
            <BookOpen className="h-7 w-7" />
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#93C5FD]">
              Benutzerdokumentation • HR Modular Cloud Systems
            </div>
            <h1 className="text-2xl font-bold tracking-tight mt-0.5">
              Einsteiger-Handbuch &amp; Anleitung
            </h1>
            <p className="text-sm text-[#C4CBD4] mt-1">
              Alle Funktionen, Klickwege, Rollenrechte und Tipps fuer {user.profile.displayName || user.username} auf einen Blick.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href="/docs/HR-Modular-Cloud_Einsteiger-Handbuch.docx"
            download="HR-Modular-Cloud_Einsteiger-Handbuch.docx"
            className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-4 py-2.5 text-sm font-semibold transition"
          >
            <Download className="h-4 w-4 text-[#93C5FD]" />
            Handbuch (.docx) laden
          </a>
          <button
            type="button"
            disabled={openingWc}
            onClick={() => void handleOpenInWordCraft()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] disabled:opacity-60 text-white px-4 py-2.5 text-sm font-semibold shadow transition"
          >
            <PenTool className="h-4 w-4" />
            {openingWc ? 'Oeffnet WordCraft...' : 'In WordCraft oeffnen'}
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium border ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          {notice.type === 'ok' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Suchleiste + Schnell-Sprungmarken */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#E6E6E6] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] rounded-xl p-3.5">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-[#666666] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Im Handbuch suchen (z. B. Schichtplaner, MailCraft, Globaler Ordner)..."
            className="w-full rounded-lg border border-[#A8A8A8] dark:border-[#525252] bg-white dark:bg-[#262626] pl-9 pr-3 py-2 text-sm outline-none focus:border-[#1473e6]"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {MANUAL_SECTIONS.map((s) => (
            <a
              key={s.id}
              href={`#manual-${s.id}`}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#DFDFDF] dark:bg-[#262626] border border-[#BDBDBD] dark:border-[#464646] hover:border-[#1473e6] transition"
            >
              {s.num}. {s.title.split(',')[0].split('(')[0].trim()}
            </a>
          ))}
        </div>
      </div>

      {/* Kapitel-Karten */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {filteredSections.map((sec) => (
          <article
            id={`manual-${sec.id}`}
            key={sec.id}
            className="rounded-2xl bg-[#EDEDED] dark:bg-[#323232] border border-[#B8B8B8] dark:border-[#4A4A4A] p-5 shadow-sm space-y-3"
          >
            <div className="flex items-center gap-3 border-b border-[#CCCCCC] dark:border-[#444444] pb-3">
              <span className="h-9 w-9 rounded-lg bg-[#1473e6] text-white text-sm font-extrabold flex items-center justify-center shrink-0">
                {sec.num}
              </span>
              <div>
                <h2 className="text-base font-bold text-[#1E1E1E] dark:text-[#F4F4F4]">{sec.title}</h2>
                <p className="text-xs text-[#5A5A5A] dark:text-[#B0B0B0] mt-0.5">{sec.summary}</p>
              </div>
            </div>

            <ul className="space-y-2.5 text-sm leading-relaxed text-[#2A2A2A] dark:text-[#E2E2E2]">
              {sec.bullets.map((b) => (
                <li key={b.lead} className="flex items-start gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#1473e6] mt-2 shrink-0" />
                  <span>
                    <strong className="text-[#141414] dark:text-white">{b.lead}</strong> {b.text}
                  </span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>

      {/* Support, Copyright & Lizenzrechte */}
      <div className="rounded-2xl bg-[#E3EEF9] dark:bg-[#1E2E42] border border-[#96B8E0] dark:border-[#32527A] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <ShieldCheck className="h-7 w-7 text-[#1473e6] dark:text-[#60A5FA] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="text-base font-bold text-[#1E1E1E] dark:text-white">
              Support, Urheberrecht &amp; Lizenzrechte — © 2026 Hans Richter
            </h3>
            <p className="text-sm text-[#3A4A5E] dark:text-[#C8D8EC] leading-relaxed">
              Saemtliche Urheber-, Nutzungs- und Lizenzrechte an <strong>HR Modular Cloud Systems</strong> sowie an dieser Dokumentation liegen beim Entwickler <strong>Hans Richter</strong>. Eingebundene Open-Source-Komponenten (WordCraft, GridCraft, DeckCraft, MailCraft) unterliegen ihren jeweiligen Lizenzen.
            </p>
          </div>
        </div>

        <a
          href="mailto:hgr3dsm@googlemail.com?subject=Support%20HR%20Modular%20Cloud%20Systems"
          className="inline-flex items-center gap-2 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white px-4 py-2.5 text-sm font-semibold shadow shrink-0"
        >
          <Mail className="h-4 w-4" />
          hgr3dsm@googlemail.com
        </a>
      </div>
    </div>
  );
}
