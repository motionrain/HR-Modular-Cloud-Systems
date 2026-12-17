'use client';

import React, { useMemo, useState } from 'react';
import {
  Download,
  PenTool,
  Search,
  Mail,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  HelpCircle,
  X,
} from 'lucide-react';
import { ModuleId, PublicUser } from '@/types';
import { canAccessAdminPanel } from '@/lib/roles';
import { ManualVisualCard, ManualVisualId } from '@/components/manual/ManualVisuals';

interface ManualStep {
  emoji: string;
  title: string;
  text: string;
  tip?: string;
}

interface ManualFaq {
  q: string;
  a: string;
}

interface ManualTabDef {
  id: ManualVisualId;
  emoji: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  accentBg: string;
  targetModule?: ModuleId;
  targetLabel?: string;
  adminOnly?: boolean;
  steps: ManualStep[];
  faqs: ManualFaq[];
}

const MANUAL_TABS: ManualTabDef[] = [
  {
    id: 'start',
    emoji: '🌟',
    shortLabel: 'Start & Handy',
    title: 'Willkommen! So findest du dich sofort zurecht',
    subtitle: 'Alles ganz einfach erklärt – fürs Handy, Tablet und den Computer.',
    accentBg: 'from-[#1473e6] to-[#0284c7]',
    targetModule: 'dashboard',
    targetLabel: 'Zur Startseite',
    steps: [
      {
        emoji: '🔑',
        title: 'Anmelden & eigenes Passwort',
        text: 'Dein Konto bekommst du vom Admin. Tippe oben rechts auf deinen Namen und dann auf „Profil & Passwort“, wenn du ein eigenes Passwort oder ein Profilbild einstellen möchtest.',
        tip: 'Merke dir dein Passwort gut oder speichere es zusammen mit deinen Eltern.',
      },
      {
        emoji: '📱',
        title: 'Als App auf dein Handy legen',
        text: 'Tippe oben rechts auf deinen Namen und auf „Als App installieren“. Auf dem iPhone tippst du in Safari unten auf das Teilen-Symbol und dann auf „Zum Home-Bildschirm“.',
        tip: 'Danach hast du ein eigenes PonyCloud-Symbol auf deinem Handy – genau wie bei WhatsApp!',
      },
      {
        emoji: '🔔',
        title: 'Die Glocke oben rechts',
        text: 'Wenn an der Glocke eine rote Zahl steht, gibt es Neuigkeiten für dich: neue Chat-Nachrichten oder eine neue Einteilung bei einem Event. Tippe drauf und erlaube dort auch die Handy-Mitteilungen!',
      },
      {
        emoji: '👁️',
        title: 'Große Schrift & Hell / Dunkel',
        text: 'Ist dir die Schrift zu klein? Tippe oben rechts auf deinen Namen und schalte „Große Schrift (Sehhilfe)“ an. Mit dem ☀️ / 🌙 Symbol wechselst du zwischen hellem und dunklem Design.',
      },
    ],
    faqs: [
      {
        q: 'Wie wechsle ich am Handy schnell zwischen den Seiten?',
        a: 'Tippe einfach unten auf die großen Symbole (Pony-Plan, Events, Chat, Kalender) oder wische mit dem Finger nach links und rechts.',
      },
      {
        q: 'Wo sehe ich das Wetter am Ponyhof?',
        a: 'Auf dem Dashboard (Startseite) findest du die Wetterstation mit Regenradar, Temperatur und 7-Tage-Vorhersage. Du kannst dort auch eigene Orte speichern.',
      },
    ],
  },
  {
    id: 'pony',
    emoji: '🐴',
    shortLabel: 'Pony-Plan',
    title: 'Pony- & Pferde-Plan: Schauen, Pflegen, Abhaken',
    subtitle: 'So siehst du, wann du bei welchem Pony bist – und hakst deinen Stalldienst ab.',
    accentBg: 'from-emerald-600 to-teal-600',
    targetModule: 'pony',
    targetLabel: 'Pony-Plan öffnen',
    steps: [
      {
        emoji: '📅',
        title: 'Dein Pony und deinen Tag finden',
        text: 'Direkt nach dem Einloggen öffnet sich der Pony-Plan. Am Handy siehst du jeden Tag als übersichtliche Karte – tippe einfach oben auf einen Tag oder wische durch die Woche.',
        tip: 'Woche A sind gerade Kalenderwochen (z. B. KW 2, 4, 6), Woche B sind ungerade Kalenderwochen (z. B. KW 1, 3, 5).',
      },
      {
        emoji: '✅',
        title: 'Fertig im Stall? Kurz abhaken!',
        text: 'Wenn du dein Pony versorgt hast, tippe bei deinem Eintrag auf „Erledigt / Doku“. Wähle mit einem Tipp aus, was du gemacht hast (z. B. Reiten, Bodenarbeit, Putzen, Heu/Wasser) und wie es dem Pony ging (😊 bis 😟).',
        tip: 'Wenn etwas nicht stimmt (z. B. Hufeisen locker oder Pony hustet), markiere das Häkchen und schreibe eine kurze Notiz – dann weiß das Team sofort Bescheid.',
      },
      {
        emoji: '🤒',
        title: 'Du bist krank oder im Urlaub?',
        text: 'Tippe oben rechts auf deinen Namen → „Abwesend melden (Krank / Urlaub)“ und wähle von wann bis wann du nicht kannst. Deine Pony-Termine werden automatisch rot markiert, damit andere Mitglieder als Vertretung einspringen können!',
      },
      {
        emoji: '🤝',
        title: 'Für jemand anderen einspringen',
        text: 'Siehst du im Pony-Plan ein rotes „Ersatz gesucht“? Wenn du Zeit hast, tippe einfach auf „Vertretung übernehmen“ – schon bist du eingetragen und hilfst dem ganzen Stall!',
      },
    ],
    faqs: [
      {
        q: 'Kann ich mir auch einen festen wöchentlichen Tag eintragen?',
        a: 'Ja! Beim Eintragen kannst du wählen: Einmalig, jede Woche, nur in Woche A oder nur in Woche B.',
      },
      {
        q: 'Was ist die Fütterungs-Zeile ganz unten?',
        a: 'Dort wird eingetragen, wer die allgemeine Stall-Fütterung (Heu, Kraftfutter, Wasser) übernimmt.',
      },
    ],
  },
  {
    id: 'events',
    emoji: '🎪',
    shortLabel: 'Eventplaner',
    title: 'Eventplaner: Feste, Bereiche & Schichten',
    subtitle: 'Bei Festen wie dem Ponyfest siehst du sofort, wo du eingeteilt bist oder noch mitmachen kannst.',
    accentBg: 'from-amber-600 to-orange-600',
    targetModule: 'shifts',
    targetLabel: 'Eventplaner öffnen',
    steps: [
      {
        emoji: '🟢',
        title: 'Sofort sehen: „Deine nächsten Einsätze“',
        text: 'Ganz oben im Eventplaner zeigt dir eine grüne Box alle Schichten, bei denen du bereits eingeteilt bist – mit Event, Bereich, Posten (z. B. dein Pony) und Uhrzeit.',
      },
      {
        emoji: '🔓',
        title: 'Bereiche mit „Frei eintragen“ (z. B. Kasse, Springer, Grill)',
        text: 'Öffne ein Event und suche dir eine freie Zeit aus. Tippe einfach auf „Schicht übernehmen“ oder bei Posten (z. B. Pommes, Ausgabe) auf „Wählen“. Du kannst auch zusätzlich als Springer mithelfen – doppelte Zeiten werden nicht blockiert!',
      },
      {
        emoji: '🔒',
        title: 'Bereiche mit „Feste Zuteilung“ (z. B. Pony führen)',
        text: 'Manche Bereiche sind gesperrt: Hier teilen Admin, Manager oder Verwaltung fest ein, wer welches Pony führt. Wenn du dort eingeteilt wirst, bekommst du automatisch eine Benachrichtigung an der 🔔 Glocke.',
      },
      {
        emoji: '🤒',
        title: 'Doch krank geworden bei fester Zuteilung?',
        text: 'Bei einer festen Zuteilung kannst du dich nicht einfach löschen. Tippe stattdessen auf „Krank / Urlaub melden“: Dein Name wird als abwesend markiert, die Leitung wird informiert und genau dein Platz wird für eine Vertretung frei!',
      },
    ],
    faqs: [
      {
        q: 'Kann ich mir meine Schichten im Handy-Kalender speichern?',
        a: 'Ja! Tippe oben im Eventplaner auf „Meine“ und dann auf „Meine Schichten als .ics speichern“. Die Datei kannst du direkt auf deinem Handy öffnen.',
      },
      {
        q: 'Wie bekomme ich eine Liste zum Ausdrucken fürs Fest?',
        a: 'Tippe bei einem Event auf „Einsatzliste drucken“. Dort kannst du wählen, ob alle Bereiche, Schreiblinien für freie Plätze und die Mitglieder-Übersicht A–Z mitgedruckt werden sollen.',
      },
    ],
  },
  {
    id: 'kids',
    emoji: '👻',
    shortLabel: 'Kinder & Eltern',
    title: 'Für Kinder & Eltern: So klappt alles sicher zusammen',
    subtitle: 'Kinder können selbst Termine aussuchen – und Mama oder Papa geben einfach ihr OK.',
    accentBg: 'from-amber-500 to-rose-500',
    targetModule: 'pony',
    targetLabel: 'Zum Pony-Plan',
    steps: [
      {
        emoji: '🧒',
        title: '1. Das Kind sucht sich selbst etwas aus',
        text: 'Ob im Pony-Plan oder bei einem freien Bereich im Eventplaner: Kinder tippen einfach auf ihren Wunsch-Termin oder ihr Wunsch-Pony. Der Eintrag wird sofort vorgemerkt und bekommt einen kleinen Geist 👻.',
      },
      {
        emoji: '💬',
        title: '2. Mama & Papa bekommen automatisch Bescheid',
        text: 'Sobald ein Kind einen Termin auswählt, sendet die Cloud automatisch eine direkte Chat-Nachricht an die verknüpften Eltern. Außerdem erscheint ganz oben in der Cloud ein gelbes Freigabe-Banner.',
      },
      {
        emoji: '✅',
        title: '3. Eltern bestätigen, ändern oder übernehmen mit 1 Klick',
        text: 'Im Banner oben haben Eltern vier einfache Buttons: „Bestätigen“ (Termin wird fest, Geist verschwindet), „Ändern“ (anderer Tag/Pony/Schicht), „Übernehmen“ (Elternteil macht es selbst) oder „Löschen“.',
        tip: 'So können Kinder stolz selbst planen, und Eltern behalten immer den vollen Überblick!',
      },
    ],
    faqs: [
      {
        q: 'Wie wird ein Kinderkonto mit den Eltern verknüpft?',
        a: 'Der Admin öffnet im Admin-Center das Konto des Kindes, schaltet den Kinder-Modus ein und wählt dort Mama und/oder Papa als Eltern-Konten aus.',
      },
      {
        q: 'Kann ein Kind sich selbst wieder austragen?',
        a: 'Bei freien Schichten ja. Bei festen Zuteilungen (z. B. Pony führen) meldet man einfach „Krank / Urlaub“, damit die Leitung Bescheid weiß.',
      },
    ],
  },
  {
    id: 'chat',
    emoji: '💬',
    shortLabel: 'Chat & Glocke',
    title: 'Team-Chat & Benachrichtigungs-Glocke',
    subtitle: 'Schreiben mit allen oder zu zweit, Fotos & GIFs schicken und keine Nachricht mehr verpassen.',
    accentBg: 'from-blue-600 to-indigo-600',
    targetModule: 'chat',
    targetLabel: 'Team-Chat öffnen',
    steps: [
      {
        emoji: '📢',
        title: 'Kanäle & Direktnachrichten',
        text: 'Im Kanal „#Allgemein“ lesen alle Mitglieder mit. Möchtest du nur einer einzelnen Person schreiben? Tippe links (am Handy über das Menü-Symbol) einfach auf den Namen des Mitglieds.',
      },
      {
        emoji: '😄',
        title: 'Emojis, GIFs, Fotos & Antworten',
        text: 'Tippe auf das Smiley-Symbol für Emojis, auf GIF für lustige Bilder oder auf die Büroklammer / das Kamera-Symbol, um Fotos direkt vom Handy zu schicken. Wenn du auf eine Nachricht tippst, kannst du mit 👍 ❤️ 🐴 reagieren oder direkt antworten.',
      },
      {
        emoji: '🔔',
        title: 'Ungelesene Nachrichten & Handy-Alarm',
        text: 'Jeder Kanal mit neuen Nachrichten zeigt eine rote Zahl. Oben neben deinem Profilbild fasst die 🔔 Glocke alle ungelesenen Chat-Nachrichten und Event-Einteilungen zusammen.',
        tip: 'Tippe einmal in der Glocke auf „Erlauben“ – dann meldet sich dein Handy auch automatisch bei neuen Nachrichten!',
      },
    ],
    faqs: [
      {
        q: 'Wie markiere ich alle Benachrichtigungen als gelesen?',
        a: 'Öffne oben die 🔔 Glocke und tippe auf „Alle gelesen“. Sobald du einen Chat-Kanal öffnest, verschwindet dessen rote Zahl von ganz allein.',
      },
      {
        q: 'Was bedeuten die bunten Schilder neben manchen Namen im Chat?',
        a: 'Das sind Vereins-Rollen (z. B. Admin, Event-Team, Reitlehrer oder KIND), damit jeder sofort weiß, wer wofür zuständig ist.',
      },
    ],
  },
  {
    id: 'calendar',
    emoji: '📅',
    shortLabel: 'Kalender & Aufgaben',
    title: 'Team-Kalender & Aufgaben-Board',
    subtitle: 'Alle wichtigen Vereins-Termine im Blick und gemeinsam Aufgaben abhaken.',
    accentBg: 'from-violet-600 to-purple-600',
    targetModule: 'calendar',
    targetLabel: 'Kalender öffnen',
    steps: [
      {
        emoji: '🗓️',
        title: 'Alle Termine & Feste automatisch im Kalender',
        text: 'Jedes veröffentlichte Event aus dem Eventplaner landet automatisch im Team-Kalender. Tippe im Kalender auf ein Event und dann auf „Schichten & Bereiche öffnen“, um direkt dorthin zu springen.',
      },
      {
        emoji: '📥',
        title: 'Termine aufs eigene Handy laden (.ics)',
        text: 'Neben jedem Termin und oben im Kalender findest du den Button „.ics“. Damit überträgst du Termine mit einem Klick in deinen Apple-, Google- oder Outlook-Kalender.',
      },
      {
        emoji: '✅',
        title: 'Aufgaben-Board (wie Klebezettel an einer Tafel)',
        text: 'Im Modul „Aufgaben“ siehst du Spalten wie „Offen“, „In Arbeit“ und „Erledigt“. Ziehe eine Karte einfach in die nächste Spalte oder hake Checklisten-Punkte ab, wenn etwas fertig ist!',
      },
    ],
    faqs: [
      {
        q: 'Darf ich selbst einen Termin im Team-Kalender eintragen?',
        a: 'Ja! Tippe einfach auf ein Datum im Kalender oder oben auf „Neuer Termin“, gib Titel, Uhrzeit und Ort ein und speichere.',
      },
    ],
  },
  {
    id: 'files',
    emoji: '📁',
    shortLabel: 'Dateien & Mail',
    title: 'Dateien, Globaler Ordner, Office & Mail',
    subtitle: 'Bilder und Dokumente sicher speichern, teilen und direkt im Browser bearbeiten.',
    accentBg: 'from-cyan-600 to-blue-600',
    targetModule: 'files',
    targetLabel: 'Dateien öffnen',
    steps: [
      {
        emoji: '☁️',
        title: 'Eigene Dateien & Globaler Ordner',
        text: 'Unter „Dateien“ hast du deinen persönlichen Speicher. Im „Globalen Ordner“ liegen wichtige Vereins-Dokumente, Listen und Formulare, die alle Mitglieder ansehen und herunterladen können.',
      },
      {
        emoji: '📝',
        title: 'Dokumente direkt im Browser schreiben (ohne Word/Excel)',
        text: 'Tippe auf „Neues Office-Dokument“ für Texte (WordCraft .docx), Tabellen (GridCraft .xlsx) oder Präsentationen (DeckCraft .pptx). Alles wird alle 3 Sekunden automatisch gespeichert!',
      },
      {
        emoji: '🔗',
        title: 'Dateien sicher teilen',
        text: 'Klicke bei einer Datei auf „Teilen“, um sie einem anderen Mitglied freizugeben – oder erstelle einen öffentlichen Link (auf Wunsch mit Passwort und Ablaufdatum).',
      },
      {
        emoji: '✉️',
        title: 'Cloud-Mail nutzen',
        text: 'Jedes Mitglied hat ein eigenes internes Postfach (<name>@hr-cloud.local). Wer möchte, kann unter „Externe Konten“ auch sein normales E-Mail-Postfach verbinden.',
      },
    ],
    faqs: [
      {
        q: 'Was passiert, wenn ich eine Datei mit demselben Namen neu hochlade?',
        a: 'Die Cloud überschreibt nichts blind, sondern zählt automatisch Version v2, v3 usw. hoch.',
      },
    ],
  },
  {
    id: 'admin',
    emoji: '🛡️',
    shortLabel: 'Leitung & Admin',
    title: 'Leitfaden für Admin, Manager & Verwaltung',
    subtitle: 'Events vorplanen, Bereiche sperren, externe Personen eintragen, Finanzen & Backups.',
    accentBg: 'from-indigo-600 to-slate-700',
    targetModule: 'admin',
    targetLabel: 'Admin-Center öffnen',
    adminOnly: true,
    steps: [
      {
        emoji: '🙈',
        title: 'Events vorplanen & gezielt veröffentlichen',
        text: 'Neue Events starten als Entwurf (nur für Admin, Verwaltung & Manager sichtbar und noch nicht im Kalender). Erst nach dem Klick auf „Jetzt veröffentlichen“ sehen alle Mitglieder das Event und bereits Eingeteilte erhalten eine 🔔 Benachrichtigung.',
      },
      {
        emoji: '🔒',
        title: 'Frei eintragen vs. Gesperrt (Feste Zuteilung) & Posten',
        text: 'Direkt im Kopf jeder Bereichs-Karte (z. B. Pony führen, Kasse, Springer) schaltest du mit 1 Klick zwischen 🔓 Frei eintragen und 🔒 Gesperrt um. In den Schichten lassen sich optional Posten (z. B. 1-Klick „+ Alle Pferde aus Pony-Plan“ oder Pommes/Grill) aktivieren.',
      },
      {
        emoji: '👤',
        title: 'Externe Personen ohne Konto (nur Admin)',
        text: 'Im Schicht-Editor kann ausschließlich der Admin externe Personen (z. B. Eltern ohne Cloud-Konto) hinzufügen – auch gezielt auf einen Posten. Sie erscheinen mit „(Extern)“ in der Ansicht, Druckliste und Excel-CSV.',
      },
      {
        emoji: '💶',
        title: 'Finanzen, Pflege-Historie, Backups & Updates',
        text: 'Unter „Finanzen“ verwaltet die Leitung Einnahmen/Ausgaben nach SKR 42 inkl. Belegscanner & Admin-Tresor. Im Pony-Plan zeigt „Historie & Log“ alle Pflege-Nachweise (CSV/PDF). Im Admin-Center liegen Benutzer, Rollenmanager, Vollbackups und der GitHub-Updater.',
      },
    ],
    faqs: [
      {
        q: 'Wer darf welche Funktionen im Admin-Bereich nutzen?',
        a: 'Admin: Vollzugriff (Benutzer anlegen/löschen, Quotas, externe Personen in Schichten, Backups, Updates, Admin-Tresor). Manager & Verwaltung: Events/Pony-Plan verwalten, Finanzen, Benutzer sperren/entsperren & Logs einsehen.',
      },
      {
        q: 'Wie sichere ich alle Daten vor größeren Änderungen?',
        a: 'Im Admin-Center unter „Backups“ mit 1 Klick ein Vollbackup erstellen. Es sichert alle 27 Datenbank-Collections inkl. Eventplaner, Benachrichtigungen und Dateien.',
      },
    ],
  },
];

export function ManualModule({
  user,
  onNavigate,
}: {
  user: PublicUser;
  onNavigate?: (mod: ModuleId) => void;
}) {
  const isStaff = canAccessAdminPanel(user.role);
  const visibleTabs = useMemo(
    () => MANUAL_TABS.filter((t) => !t.adminOnly || isStaff),
    [isStaff]
  );

  const [activeTabId, setActiveTabId] = useState<ManualVisualId>('start');
  const [search, setSearch] = useState('');
  const [openFaqKey, setOpenFaqKey] = useState<string | null>(null);
  const [openingWc, setOpeningWc] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const activeTab = useMemo(
    () => visibleTabs.find((t) => t.id === activeTabId) || visibleTabs[0],
    [visibleTabs, activeTabId]
  );

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return null;
    const hits: Array<{
      tab: ManualTabDef;
      kind: 'step' | 'faq';
      emoji: string;
      title: string;
      text: string;
    }> = [];
    for (const tab of visibleTabs) {
      for (const st of tab.steps) {
        if (
          st.title.toLowerCase().includes(q) ||
          st.text.toLowerCase().includes(q) ||
          (st.tip || '').toLowerCase().includes(q) ||
          tab.title.toLowerCase().includes(q)
        ) {
          hits.push({
            tab,
            kind: 'step',
            emoji: st.emoji,
            title: st.title,
            text: st.text,
          });
        }
      }
      for (const fq of tab.faqs) {
        if (fq.q.toLowerCase().includes(q) || fq.a.toLowerCase().includes(q)) {
          hits.push({
            tab,
            kind: 'faq',
            emoji: '❓',
            title: fq.q,
            text: fq.a,
          });
        }
      }
    }
    return hits;
  }, [search, visibleTabs]);

  const handleOpenInWordCraft = async () => {
    setOpeningWc(true);
    setNotice(null);
    const preTab = window.open('', '_blank');
    try {
      const docRes = await fetch('/docs/HR-Modular-Cloud_Einsteiger-Handbuch.docx', {
        cache: 'no-store',
      });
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
        text: 'Handbuch in deinen Dateien gespeichert und in WordCraft geöffnet.',
      });
    } catch {
      if (preTab && !preTab.closed) preTab.close();
      setNotice({ type: 'err', text: 'Netzwerkfehler beim Öffnen in WordCraft.' });
    } finally {
      setOpeningWc(false);
    }
  };

  return (
    <div className="w-full space-y-4 sm:space-y-5">
      {/* Freundliches Kopf-Banner */}
      <div className="rounded-2xl bg-[#2E3238] text-[#F2F2F2] border border-[#454A52] p-4 sm:p-5 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-2xl bg-gradient-to-br from-[#1473e6] to-[#0284c7] text-white flex items-center justify-center shrink-0 shadow text-2xl">
            📖
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#93C5FD]">
              Einfach erklärt • Mit Bildern &amp; Beispielen
            </div>
            <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight">
              Hallo {user.profile.displayName || user.username}! Wie können wir helfen?
            </h1>
            <p className="text-xs sm:text-sm text-[#C4CBD4] mt-0.5">
              Wähle einfach unten ein Thema aus – alles Schritt für Schritt erklärt, auch für Kinder super verständlich.
            </p>
          </div>
        </div>

        {/* Suchfeld */}
        <div className="relative w-full lg:w-72 shrink-0">
          <Search className="h-4 w-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Schnell suchen (z. B. Pony, Geist, Krank)..."
            className="w-full rounded-xl border border-[#525866] bg-[#1F2329] text-white placeholder:text-[#9CA3AF] pl-9 pr-8 py-2.5 text-xs sm:text-sm outline-none focus:border-[#60A5FA]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-white/10"
              aria-label="Suche leeren"
            >
              <X className="h-4 w-4 text-[#C4CBD4]" />
            </button>
          )}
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
          {notice.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* ====================================================================
          SUCHERGEBNISSE (wenn Suchbegriff eingegeben wurde)
         ==================================================================== */}
      {searchResults !== null ? (
        <div className="rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-[#B8B8B8] dark:border-[#484C54] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-extrabold">
              🔍 Suchergebnisse für „{search}“ ({searchResults.length})
            </h2>
            <button
              type="button"
              onClick={() => setSearch('')}
              className="text-xs font-bold text-[#1473e6] hover:underline"
            >
              Zurück zu den Tabs
            </button>
          </div>

          {searchResults.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-[#22262C] border border-dashed border-[#B8B8B8] dark:border-[#4A4E57] p-6 text-center text-sm text-[#606060] dark:text-[#A3A3A3]">
              Nichts zu „{search}“ gefunden. Probiere z. B. <strong>Pony</strong>,{' '}
              <strong>Geist</strong>, <strong>Krank</strong>, <strong>Glocke</strong> oder{' '}
              <strong>App</strong>.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {searchResults.map((hit, i) => (
                <button
                  key={`${hit.tab.id}_${i}`}
                  type="button"
                  onClick={() => {
                    setActiveTabId(hit.tab.id);
                    setSearch('');
                  }}
                  className="text-left rounded-xl bg-white dark:bg-[#22262C] border border-[#CCCCCC] dark:border-[#42464E] hover:border-[#1473e6] p-3.5 space-y-1.5 transition shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#1473e6]/12 text-[#1473e6] dark:text-[#93C5FD] px-2.5 py-0.5 text-[11px] font-extrabold">
                      <span>{hit.tab.emoji}</span>
                      <span>{hit.tab.shortLabel}</span>
                    </span>
                    <span className="text-[11px] font-bold text-[#1473e6]">Öffnen →</span>
                  </div>
                  <div className="font-extrabold text-sm flex items-center gap-1.5">
                    <span>{hit.emoji}</span>
                    <span>{hit.title}</span>
                  </div>
                  <p className="text-xs text-[#505050] dark:text-[#BDBDBD] leading-relaxed">
                    {hit.text}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* ================================================================
              GROSSE, BUNT-KLARE THEMEN-TABS (super leicht am Handy & PC)
             ================================================================ */}
          <div
            data-no-page-swipe="true"
            className="flex gap-2 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap"
            role="tablist"
            aria-label="Anleitungs-Themen"
          >
            {visibleTabs.map((tab) => {
              const isActive = tab.id === activeTab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setActiveTabId(tab.id);
                    setOpenFaqKey(null);
                  }}
                  className={`inline-flex items-center gap-2 rounded-2xl px-3.5 sm:px-4 py-2.5 text-xs sm:text-sm font-extrabold border-2 transition shrink-0 min-h-[46px] ${
                    isActive
                      ? 'bg-[#1473e6] text-white border-[#1473e6] shadow-md scale-[1.01]'
                      : 'bg-[#EDEDED] dark:bg-[#2F3238] text-[#222222] dark:text-[#E5E5E5] border-[#C2C2C2] dark:border-[#464A52] hover:border-[#1473e6]'
                  }`}
                >
                  <span className="text-lg leading-none">{tab.emoji}</span>
                  <span>{tab.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* ================================================================
              AKTIVER TAB-INHALT (Banner + Bild-Karte + 1-2-3-Schritte + FAQ)
             ================================================================ */}
          <div
            role="tabpanel"
            className="rounded-2xl bg-[#EDEDED] dark:bg-[#2F3238] border border-[#B8B8B8] dark:border-[#484C54] shadow-sm overflow-hidden"
          >
            {/* Farbige Themen-Kopfzeile */}
            <div
              className={`bg-gradient-to-r ${activeTab.accentBg} text-white px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="h-12 w-12 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center text-2xl sm:text-3xl shrink-0 shadow-inner">
                  {activeTab.emoji}
                </span>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-xl font-extrabold leading-tight">
                    {activeTab.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-white/90 mt-0.5">
                    {activeTab.subtitle}
                  </p>
                </div>
              </div>

              {activeTab.targetModule && onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate(activeTab.targetModule!)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white text-[#1E1E1E] hover:bg-white/90 px-4 py-2 text-xs sm:text-sm font-extrabold shadow transition shrink-0 min-h-[40px]"
                >
                  <span>🚀 {activeTab.targetLabel || 'Direkt ausprobieren'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="p-4 sm:p-6 space-y-5">
              {/* Visuelle Bild-Erklärung */}
              <ManualVisualCard id={activeTab.id} />

              {/* Nummerierte 1-2-3 Schritt-Karten */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {activeTab.steps.map((step, idx) => (
                  <div
                    key={step.title}
                    className="rounded-2xl bg-white dark:bg-[#22262C] border border-[#D2D2D8] dark:border-[#3E434D] p-4 shadow-sm flex flex-col gap-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="h-7 w-7 rounded-full bg-[#1473e6] text-white text-xs font-extrabold flex items-center justify-center shrink-0 shadow-sm">
                        {idx + 1}
                      </span>
                      <span className="text-xl leading-none shrink-0">{step.emoji}</span>
                      <h3 className="font-extrabold text-sm sm:text-base text-[#1A1A1A] dark:text-[#F5F5F5] leading-snug">
                        {step.title}
                      </h3>
                    </div>

                    <p className="text-xs sm:text-sm text-[#333333] dark:text-[#D8D8D8] leading-relaxed pl-0 sm:pl-1">
                      {step.text}
                    </p>

                    {step.tip && (
                      <div className="mt-auto pt-1">
                        <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 px-3 py-2 text-xs font-semibold text-amber-950 dark:text-amber-200 flex items-start gap-2">
                          <span className="shrink-0">💡</span>
                          <span>{step.tip}</span>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Häufige Fragen (aufklappbar, damit nichts überladen wirkt) */}
              {activeTab.faqs.length > 0 && (
                <div className="rounded-2xl bg-[#E3E3E6] dark:bg-[#25282F] border border-[#C8C8D0] dark:border-[#3E434D] p-3.5 sm:p-4 space-y-2">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#555] dark:text-[#A8A8A8] flex items-center gap-1.5">
                    <HelpCircle className="h-4 w-4 text-[#1473e6]" />
                    <span>Häufige Fragen zu „{activeTab.shortLabel}“</span>
                  </div>
                  <div className="space-y-1.5">
                    {activeTab.faqs.map((faq, idx) => {
                      const key = `${activeTab.id}_${idx}`;
                      const isOpen = openFaqKey === key;
                      return (
                        <div
                          key={key}
                          className="rounded-xl bg-white dark:bg-[#1E2127] border border-[#D4D4DC] dark:border-[#3A3F48] overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => setOpenFaqKey(isOpen ? null : key)}
                            className="w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 text-xs sm:text-sm font-bold hover:bg-black/5 dark:hover:bg-white/5"
                          >
                            <span>❓ {faq.q}</span>
                            {isOpen ? (
                              <ChevronDown className="h-4 w-4 shrink-0 text-[#1473e6]" />
                            ) : (
                              <ChevronRight className="h-4 w-4 shrink-0 opacity-60" />
                            )}
                          </button>
                          {isOpen && (
                            <div className="px-3.5 pb-3 pt-0.5 text-xs sm:text-sm text-[#404040] dark:text-[#CCCCCC] leading-relaxed border-t border-[#ECECF0] dark:border-[#32363E]">
                              {faq.a}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Weiter / Zurück Navigation zwischen den Tabs */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#D2D2D8] dark:border-[#3E434D]">
                {(() => {
                  const idx = visibleTabs.findIndex((t) => t.id === activeTab.id);
                  const prevTab = idx > 0 ? visibleTabs[idx - 1] : null;
                  const nextTab = idx < visibleTabs.length - 1 ? visibleTabs[idx + 1] : null;
                  return (
                    <>
                      <div>
                        {prevTab && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTabId(prevTab.id);
                              setOpenFaqKey(null);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#B8B8B8] dark:border-[#505560] bg-white dark:bg-[#23262B] hover:border-[#1473e6] px-3.5 py-2 text-xs font-bold transition"
                          >
                            <span>← {prevTab.emoji} {prevTab.shortLabel}</span>
                          </button>
                        )}
                      </div>
                      <div>
                        {nextTab && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTabId(nextTab.id);
                              setOpenFaqKey(null);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white px-4 py-2 text-xs font-bold shadow-sm transition"
                          >
                            <span>Weiter: {nextTab.emoji} {nextTab.shortLabel} →</span>
                          </button>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Kompakte Fußzeile: Handbuch-Download, Support & Urheberrecht */}
      <div className="rounded-2xl bg-[#E3EEF9] dark:bg-[#1E2E42] border border-[#96B8E0] dark:border-[#32527A] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-6 w-6 text-[#1473e6] dark:text-[#60A5FA] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <h3 className="text-sm font-extrabold text-[#1E1E1E] dark:text-white">
              Fragen, Support &amp; Handbuch zum Herunterladen — © 2026 Hans Richter
            </h3>
            <p className="text-xs text-[#3A4A5E] dark:text-[#C8D8EC] leading-relaxed">
              Sämtliche Urheber- und Nutzungsrechte an <strong>HR Modular Cloud Systems</strong> liegen bei <strong>Hans Richter</strong>. Bei Fragen einfach kurz melden!
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href="/docs/HR-Modular-Cloud_Einsteiger-Handbuch.docx"
            download="HR-Modular-Cloud_Einsteiger-Handbuch.docx"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/80 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 border border-[#96B8E0] dark:border-white/15 px-3 py-2 text-xs font-bold text-[#1E1E1E] dark:text-white transition"
          >
            <Download className="h-3.5 w-3.5 text-[#1473e6] dark:text-[#93C5FD]" />
            <span>Handbuch (.docx)</span>
          </a>
          <button
            type="button"
            disabled={openingWc}
            onClick={() => void handleOpenInWordCraft()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/80 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 border border-[#96B8E0] dark:border-white/15 px-3 py-2 text-xs font-bold text-[#1E1E1E] dark:text-white transition"
          >
            <PenTool className="h-3.5 w-3.5 text-[#1473e6] dark:text-[#93C5FD]" />
            <span>{openingWc ? 'Öffnet...' : 'In WordCraft'}</span>
          </button>
          <a
            href="mailto:hgr3dsm@googlemail.com?subject=Support%20HR%20Modular%20Cloud%20Systems"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1473e6] hover:bg-[#0d66d0] text-white px-3.5 py-2 text-xs font-bold shadow-sm transition"
          >
            <Mail className="h-3.5 w-3.5" />
            <span>Support schreiben</span>
          </a>
        </div>
      </div>
    </div>
  );
}
