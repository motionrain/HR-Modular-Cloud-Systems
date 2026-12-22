'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  HelpCircle,
  Mail,
  PenTool,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { ModuleId, PublicUser, RoleManagerSettings } from '@/types';
import { resolveEffectivePermissions } from '@/lib/roles';
import { ManualVisualCard, ManualVisualId } from '@/components/manual/ManualVisuals';

interface ManualStep {
  emoji: string;
  title: string;
  badge?: string;
  text: string;
  details?: string[];
  tip?: string;
}

interface ManualQuickFact {
  icon: string;
  label: string;
  value: string;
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
  secondaryModule?: ModuleId;
  secondaryLabel?: string;
  adminOnly?: boolean;
  financeOnly?: boolean;
  quickFacts?: ManualQuickFact[];
  steps: ManualStep[];
  faqs: ManualFaq[];
}

const MANUAL_TABS: ManualTabDef[] = [
  /* ========================================================================
     1. START, PROFIL & HANDY
     ======================================================================== */
  {
    id: 'start',
    emoji: '🌟',
    shortLabel: 'Start & Handy',
    title: 'Willkommen! Navigation, Profil, Glocke & Handy-App',
    subtitle: 'Alles Schritt für Schritt erklärt — für Smartphone, Tablet und PC.',
    accentBg: 'from-[#1473e6] to-[#0284c7]',
    targetModule: 'dashboard',
    targetLabel: 'Zum Dashboard',
    secondaryModule: 'profile',
    secondaryLabel: 'Mein Profil',
    quickFacts: [
      { icon: '🔄', label: 'Seite aktualisieren (F5)', value: 'Bleibt auf aktuellem Modul, Tab & Chat-Kanal' },
      { icon: '👁️', label: 'Sehhilfe', value: 'Button „A+“ oben rechts (immer nutzbar)' },
      { icon: '🔔', label: 'Push-Mitteilungen', value: 'In der Glocke aktivieren & testen' },
      { icon: '📱', label: 'Handy-Wechsel', value: 'Unten tippen oder seitwärts wischen' },
    ],
    steps: [
      {
        emoji: '🔑',
        title: 'Anmelden, Profilbild & eigenes Passwort',
        badge: 'Grundlagen',
        text: 'Dein Benutzerkonto bekommst du von der Leitung oder vom Admin. Unter „Mein Profil“ (oben rechts auf deinen Namen tippen) richtest du dein Konto persönlich ein.',
        details: [
          'Profilbild hochladen (JPG, PNG, WebP oder GIF) und Anzeigenamen pflegen.',
          'Online-Status wählen: Online, Abwesend, Nicht stören (schaltet Töne automatisch stumm) oder Unsichtbar.',
          'Eigenen Statusspruch eintragen (z. B. „Bin ab 15 Uhr am Stall“) und jederzeit ein sicheres Passwort setzen.',
        ],
        tip: 'Merke dir dein Passwort gut oder speichere es im Passwortmanager bzw. zusammen mit deinen Eltern.',
      },
      {
        emoji: '📱',
        title: 'Als App auf dein Smartphone & Tablet legen (PWA)',
        badge: 'Handy',
        text: 'Du kannst die Cloud ohne App-Store direkt als vollwertige App mit eigenem Symbol auf deinem Startbildschirm installieren.',
        details: [
          'Android (Chrome / Edge): Oben rechts auf deinen Namen → „Als App installieren“ tippen (oder Browser-Menü ⋮ → „App installieren“).',
          'iPhone / iPad (Safari): Unten auf das Teilen-Symbol tippen → „Zum Home-Bildschirm“ wählen und bestätigen.',
          'Navigation am Handy: Über die 5 großen Buttons ganz unten oder durch seitliches Wischen schnell zwischen den Seiten wechseln.',
        ],
        tip: 'Erst wenn die App auf dem iPhone zum Home-Bildschirm hinzugefügt wurde, erlaubt Apple auch Push-Benachrichtigungen bei geschlossener App.',
      },
      {
        emoji: '🔔',
        title: 'Benachrichtigungs-Glocke, Töne & Handy-Push',
        badge: 'Echtzeit',
        text: 'Die Glocke oben rechts zeigt dir per roter Zahl alle ungelesenen Chat-Nachrichten, neuen Event-Einteilungen, Abwesenheits-Infos und System-Meldungen.',
        details: [
          'Hintergrund-Push: In der Glocke einmal auf „Erlauben“ tippen, danach mit „Test“ eine echte Test-Meldung an dein Gerät schicken.',
          'Ton AN / AUS: Direkt in der Kopfzeile der Glocke stummschalten; unter „Mein Profil“ kannst du zwischen 6 Klingeltönen und der Lautstärke wählen.',
          'Aufräumen: Über „Alle als gelesen markieren“ setzt du alle Hinweise auf einmal zurück; „Gelesene leeren“ entfernt ältere Einträge.',
        ],
      },
      {
        emoji: '👁️',
        title: 'Sehhilfe (A+), Schriftart & Hell / Dunkel',
        badge: 'Lesbarkeit',
        text: 'Die Oberfläche lässt sich an deine Augen anpassen — sowohl mit einem Klick in der Kopfleiste als auch dauerhaft im Profil.',
        details: [
          'Button „A+“ oben in der Leiste schaltet sofort auf extragroße, kontrastreiche Schrift für Cloud & Chat um.',
          'Unter „Mein Profil“ kannst du zusätzlich Schriftgröße (Normal / Groß / Sehr groß), Schriftart sowie Helles/Dunkles Design wählen.',
          'Hinweis zum Theme-Schutz: Wenn die Leitung das einheitliche Design für deine Rolle fixiert hat, bleibt der Hell-/Dunkel-Schalter ausgeblendet — die „A+“-Sehhilfe funktioniert aber immer.',
        ],
      },
      {
        emoji: '🌦️',
        title: 'Dashboard, Wetterstation & Reload-Schutz',
        badge: 'Komfort',
        text: 'Auf dem Dashboard hast du alle Zahlen, Schnellzugriffe und das lokale Stall-Wetter auf einen Blick — und beim Aktualisieren der Seite verlierst du nie deinen Platz.',
        details: [
          'Wetterstation auf dem Dashboard: Aktuelle Temperatur, Regenradar, Wind, Luftqualität (Feinstaub PM2.5 / Ozon) und 7-Tage-Vorhersage inkl. eigener Orte.',
          'Seite merken bei F5 / Strg + F5: Die Cloud merkt sich automatisch dein aktives Modul, deinen offenen Chat-Kanal sowie deinen aktiven Admin- oder Finanz-Tab.',
          'Browser-Zurück & Vorwärts funktionieren ebenfalls direkt zwischen deinen zuletzt besuchten Modulen.',
        ],
      },
      {
        emoji: '👥',
        title: 'Benutzer-Übersicht (Team-Verzeichnis)',
        badge: 'Team',
        text: 'Im Modul „Benutzer“ siehst du alle Mitglieder mit echtem Online-Status, Rollen, Kontaktdaten und aktuellen Abwesenheiten.',
        details: [
          'Oben nach Zusatzrollen filtern (z. B. Reitlehrer, Event-Team) oder nur aktuell abwesende Mitglieder einblenden.',
          'Bei Kinderkonten siehst du sofort die verknüpften Eltern, bei Eltern die zugehörigen Kinder.',
          'Admin-Konten mit gewähltem Profil-Hintergrund zeigen ihren animierten Banner direkt auf der Kachel — mit 1 Klick startest du eine Direktnachricht.',
        ],
      },
    ],
    faqs: [
      {
        q: 'Warum bleibe ich nach F5 / Seite neu laden jetzt auf derselben Seite?',
        a: 'Die Cloud speichert dein aktuelles Modul, deinen Admin-/Finanz-Tab und deinen offenen Chat-Kanal in der Browser-URL und im Sitzungsspeicher. So springst du nicht mehr ungewollt zur Startseite zurück.',
      },
      {
        q: 'Warum sehe ich bei mir keinen Hell-/Dunkel-Schalter oder manche Menüpunkte nicht?',
        a: 'Über die Rollen-Matrix kann der System-Admin gezielt Module ausblenden und das Design (Hell/Dunkel & Schriftart) für bestimmte Rollen festlegen, damit alles übersichtlich bleibt. Die Sehhilfe „A+“ bleibt aber für jeden verfügbar.',
      },
      {
        q: 'Ich bekomme keine Push-Benachrichtigungen aufs Handy — was soll ich prüfen?',
        a: 'Öffne oben die 🔔 Glocke und prüfe, ob dort „Hintergrund-Push aktiv“ steht. Falls „Blockiert“ erscheint, erlaube Mitteilungen in den Browser-Website-Einstellungen. Auf dem iPhone muss die Seite zuerst über „Teilen → Zum Home-Bildschirm“ als App gespeichert werden.',
      },
      {
        q: 'Wie melde ich mich kurzfristig krank oder in den Urlaub?',
        a: 'Tippe oben rechts direkt auf den roten Button „Abwesend melden“ (bzw. im Namens-Menü auf „Abwesend melden (Krank / Urlaub)“). Das gilt automatisch für den Pony-Plan, Eventplaner und das Team-Verzeichnis.',
      },
    ],
  },

  /* ========================================================================
     2. PONY- & PFERDE-PLAN
     ======================================================================== */
  {
    id: 'pony',
    emoji: '🐴',
    shortLabel: 'Pony-Plan',
    title: 'Pony- & Pferde-Plan: Planen, Pflegen & Vertretungen',
    subtitle: 'Tägliche Betreuung, Woche A/B, Pflege-Doku mit XP-Anbindung und Krankheits-Vertretung.',
    accentBg: 'from-emerald-600 to-teal-600',
    targetModule: 'pony',
    targetLabel: 'Pony-Plan öffnen',
    secondaryModule: 'horse-skills',
    secondaryLabel: 'Horse Skill Board',
    quickFacts: [
      { icon: '📆', label: 'Woche A / Woche B', value: 'Gerade KW = Woche A • Ungerade KW = Woche B' },
      { icon: '🏆', label: 'XP-Anbindung', value: 'Jede abgehakte Doku zählt live im Skill Board' },
      { icon: '🤒', label: 'Ersatz gesucht', value: 'Abwesenheit markiert Termine rot für Vertretung' },
      { icon: '📄', label: 'Pflege-Historie', value: 'Nachweis-Log mit PDF- & CSV-Export' },
    ],
    steps: [
      {
        emoji: '📅',
        title: 'Dein Pony, Woche A/B & Tagesansicht',
        badge: 'Übersicht',
        text: 'Am PC siehst du alle Pferde und Wochentage in einer übersichtlichen Tabelle; am Smartphone erscheinen fingerfreundliche Tageskarten zum Durchwischen.',
        details: [
          'Woche A gilt immer für gerade Kalenderwochen (KW 2, 4, 6 …), Woche B für ungerade Kalenderwochen (KW 1, 3, 5 …).',
          'Mit den Pfeilen oben springst du vorwärts/rückwärts durch die Wochen oder mit „Heute“ direkt zurück zum aktuellen Tag.',
          'Jedes Pferd hat eine eigene Erkennungsfarbe und sein Profilfoto.',
        ],
      },
      {
        emoji: '➕',
        title: 'Einträge anlegen, wiederholen & verschieben',
        badge: 'Planung',
        text: 'Tippe auf ein freies Feld bei deinem Pony, um dich einzutragen — wahlweise einmalig oder als feste wöchentliche Serie.',
        details: [
          'Wiederholungs-Optionen: Einmalig, Jede Woche, Nur Woche A oder Nur Woche B.',
          'Leitung & berechtigte Rollen können Einträge am PC bequem per Drag & Drop auf einen anderen Tag oder ein anderes Pferd ziehen.',
          'Bei Kinderkonten erscheint der Eintrag zunächst mit einem kleinen Geist 👻, bis Mama oder Papa ihn bestätigen.',
        ],
      },
      {
        emoji: '✅',
        title: 'Pflege-Doku ausfüllen (füttert das Horse Skill Board!)',
        badge: 'Live-XP',
        text: 'Nach deinem Stalldienst tippst du auf deinen Eintrag → „Erledigt / Doku“, um kurz festzuhalten, was gemacht wurde und wie es dem Pferd ging.',
        details: [
          'Wähle mit einem Tipp deine Aktivitäten aus (z. B. Reiten, Longieren, Bodenarbeit, Freie Bewegung, Putzen/Pflege, Füttern/Misten).',
          'Bewerte die Stimmung / das Wohlbefinden des Pferdes (😊 sehr gut bis 😟 unwohl).',
          'Jede gespeicherte Pflege-Doku vergibt automatisch XP im Horse Skill Board und aktualisiert Balance & Übungsbedarf!',
        ],
        tip: 'Ist dir etwas aufgefallen (z. B. Hufeisen locker, kleine Schramme oder Husten)? Setze das Auffälligkeits-Häkchen und schreibe eine kurze Notiz — so sieht das Team es sofort.',
      },
      {
        emoji: '🌾',
        title: 'Allgemeine Stall-Fütterung ganz unten',
        text: 'Die Fütterungs-Zeile ganz unten im Plan zeigt für jeden Tag, wer die allgemeine Versorgung im Stall übernimmt.',
        details: [
          'Hier werden Heu, Kraftfutter, Wasser und allgemeine Stalldienste eingetragen und abgehakt.',
          'Auch Fütterungsdienste reagieren automatisch auf Krank-/Urlaubsmeldungen und können von anderen übernommen werden.',
        ],
      },
      {
        emoji: '🤒',
        title: 'Krankheit, Urlaub & Urlaubsanträge',
        badge: 'Vertretung',
        text: 'Wenn du nicht in den Stall kannst, meldest du deine Abwesenheit direkt über „Abwesend melden“ oben in der Cloud-Leiste.',
        details: [
          'Bei Krankheit werden deine Pony-Termine sofort rot als „Ersatz gesucht“ markiert, damit das Team einspringen kann.',
          'Urlaubs- oder Frei-Anträge landen zur Prüfung bei der Leitung (Genehmigung oder Ablehnung inkl. optionaler Vertretung) und du bekommst eine 🔔 Rückmeldung.',
        ],
      },
      {
        emoji: '🤝',
        title: 'Einspringen & Pflege-Historie einsehen',
        text: 'Offene Vertretungen sind sofort rot hervorgehoben — und die gesamte Pflege-Doku bleibt für die Leitung nachvollziehbar gespeichert.',
        details: [
          'Tippe bei einem roten „Ersatz gesucht“-Eintrag auf „Vertretung übernehmen“ (für einen einzelnen Tag oder direkt für einen gesamten Zeitraum).',
          'Leitung & berechtigte Rollen können über „Historie & Log“ alle erledigten Pflege-Nachweise filtern und als CSV oder PDF exportieren.',
        ],
      },
    ],
    faqs: [
      {
        q: 'Woran erkenne ich, ob gerade Woche A oder Woche B ist?',
        a: 'Die aktive Woche steht immer direkt oben im Pony-Plan-Kopf. Merkregel: Gerade Kalenderwochen (KW 2, 4, 6 …) sind Woche A, ungerade Kalenderwochen (KW 1, 3, 5 …) sind Woche B.',
      },
      {
        q: 'Warum sollte ich nach dem Stall kurz die Pflege-Doku abhaken?',
        a: 'So weiß der nächste Helfer sofort, ob das Pony schon geritten, longiert oder nur geputzt wurde — außerdem berechnet die Cloud daraus automatisch die Trainingsbalance und XP im Horse Skill Board.',
      },
      {
        q: 'Kann ich eine ganze Urlaubswoche eines anderen Mitglieds auf einmal übernehmen?',
        a: 'Ja! Über die Zeitraum-Vertretung im Pony-Plan lassen sich mehrere Tage eines abwesenden Mitglieds gebündelt übernehmen.',
      },
    ],
  },

  /* ========================================================================
     3. HORSE SKILL BOARD (NEU!)
     ======================================================================== */
  {
    id: 'skillboard',
    emoji: '🏆',
    shortLabel: 'Horse Skill Board',
    title: 'Horse Skill Board: XP, Skill-Radar & Direkt-Vergleich',
    subtitle: 'Alle Trainingsfortschritte, Stärken und Übungsbedarfe der Pferde live aus der Pony-Plan-Doku.',
    accentBg: 'from-violet-600 to-indigo-600',
    targetModule: 'horse-skills',
    targetLabel: 'Skill Board öffnen',
    secondaryModule: 'pony',
    secondaryLabel: 'Zur Pony-Doku',
    quickFacts: [
      { icon: '⚡', label: 'Datenquelle', value: '100 % live aus der Pony-Plan Pflege-Doku' },
      { icon: '🕸️', label: '5 Bereiche', value: 'Reiten, Longieren, Bodenarbeit, Frei, Regen.' },
      { icon: '⚔️', label: 'Vergleich', value: 'Direkt-Duell (Pferd A vs. Pferd B) + Tabelle' },
      { icon: '⏳', label: 'Zeiträume', value: '30 Tage • 90 Tage • 12 Monate • Gesamt' },
    ],
    steps: [
      {
        emoji: '⚡',
        title: 'Wie sammeln die Pferde XP & Level?',
        badge: 'Automatisch',
        text: 'Sobald im Pony-Plan eine Pflege- oder Trainingseinheit abgehakt wird, berechnet das Skill Board automatisch die Erfahrungspunkte (XP) und Stufen.',
        details: [
          'Anspruchsvollere Arbeit (z. B. Reiten oder Longieren) bringt mehr XP als leichte Bewegung oder reine Pflege.',
          'Ein gutes Wohlbefinden (😊) gibt einen kleinen Bonus, damit ausgewogenes, pferdefreundliches Training belohnt wird.',
          'Jedes Pferd steigt über Stufen (Tiers wie G-1 bis G-5+) und Level 1–100 auf — oben rechts schaltest du den Zeitraum um (30 Tage, 90 Tage, 12 Monate oder Gesamt).',
        ],
      },
      {
        emoji: '📊',
        title: 'Tab „Analyse“: Profil, Radar & Übungsbedarf',
        badge: 'Einzel-Ansicht',
        text: 'Klicke oben auf eine Pferdekarte (am Handy wischst du durch die Kartenleiste), um die vollständige Trainings-Analyse dieses Pferdes zu sehen.',
        details: [
          '5-Achsen Skill-Radar: Zeigt auf einen Blick die Verteilung auf Reiten, Longieren, Bodenarbeit, Freie Bewegung und Regeneration.',
          'Balance-Score & Wohlfühl-Score: Zeigen, wie abwechslungsreich gearbeitet wurde und wie wohl sich das Pferd dabei fühlte.',
          'Automatische Übungsbedarf-Karten (Priorität hoch / mittel / niedrig) empfehlen dir, welcher Bereich als Nächstes drankommen sollte.',
        ],
        tip: 'In der Analyse kannst du direkt über dem Radar ein zweites Pferd als Vergleichs-Overlay („vs. …“) einblenden.',
      },
      {
        emoji: '⚔️',
        title: 'Tab „Vergleich“: Direkt-Duell & Alle-Pferde-Tabelle',
        badge: 'Desktop & Mobil',
        text: 'Im Tab „Vergleich“ stellst du zwei Pferde mit Foto-Karten direkt gegeneinander und siehst alle Pferde in einer gemeinsamen Matrix.',
        details: [
          'VS-Foto-Karten: Wähle oben in der Pferdeleiste oder in den Duell-Karten Pferd A und Pferd B — mit dem VS-Button tauschst du beide mit 1 Klick.',
          'Gemeinsames Radar, Zeitverlauf-Kurve und 5 Balken-Duelle zeigen sofort, welches Pferd in welchem Bereich weiter ist.',
          'Unten listet „Alle Pferde im direkten Vergleich“ jedes Pferd mit Foto, Rang, XP, Einheiten, Wohlfühl-%, Balance und Übungsbedarf — ein Klick auf eine Zeile öffnet sofort dessen Einzel-Analyse.',
        ],
      },
      {
        emoji: '📜',
        title: 'Aktivitäten-Protokoll & Rangliste',
        text: 'Unten im Tab „Analyse“ findest du die Stall-Rangliste sowie das durchsuchbare Protokoll aller dokumentierten Einheiten.',
        details: [
          'Filtere das Protokoll nach Bereich (z. B. nur Bodenarbeit) oder tippe ein Stichwort in die Suche ein.',
          'So siehst du jederzeit, wer wann was mit dem Pferd trainiert hat und welche Notizen hinterlegt wurden.',
        ],
      },
      {
        emoji: '📷',
        title: 'Pferdebilder, Pferde verwalten & XP-Regeln (Leitung)',
        badge: 'Leitung / Admin',
        text: 'Administratoren und Rollen mit dem Recht „Skill Board verwalten“ können Fotos, Pferde und die komplette XP-Berechnung frei anpassen.',
        details: [
          'Pferdefoto ändern: Am PC einfach mit der Maus über ein Pferdebild fahren und auf das Kamera-Symbol klicken (am Handy direkt auf der Profilkarte).',
          'Button „Pferde verwalten“: Neue Pferde anlegen, Farben anpassen oder inaktive Pferde entfernen.',
          'Tab „XP-Regeln“: Punktwerte pro Aktivität, Stimmungs-Bonus, Level-Kurve oder fertige Tempo-Vorlagen speichern.',
        ],
      },
    ],
    faqs: [
      {
        q: 'Warum steht bei einem Pferd 0 XP, obwohl es im Stall war?',
        a: 'XP entstehen nur aus abgehakten Pflege-Dokumentationen im Pony-Plan. Prüfe außerdem oben rechts den Zeitraum-Filter (z. B. von „30 Tage“ auf „Gesamt“ umschalten).',
      },
      {
        q: 'Wer darf Pferdebilder hochladen oder die XP-Regeln ändern?',
        a: 'Standardmäßig der Entwickler-Admin und der 1. Vorstand — im Rollenmanager lässt sich das Recht „Skill Board verwalten“ aber gezielt jeder Haupt- oder Zusatzrolle (z. B. Reitlehrer oder Stallleitung) geben.',
      },
      {
        q: 'Hat das Skill Board eine eigene Handy-Ansicht?',
        a: 'Ja! Auf Smartphones schaltet das Skill Board automatisch in eine speziell optimierte Touch-Ansicht mit wischbaren Pferde-Karten und kompakten Duell-Karten.',
      },
    ],
  },

  /* ========================================================================
     4. EVENTPLANER & SCHICHTEN
     ======================================================================== */
  {
    id: 'events',
    emoji: '🎪',
    shortLabel: 'Eventplaner',
    title: 'Eventplaner: Feste, Bereiche, Posten & Einsatzlisten',
    subtitle: 'Bei Festen wie dem Ponyfest siehst du sofort deine Schichten und kannst freie Plätze übernehmen.',
    accentBg: 'from-amber-600 to-orange-600',
    targetModule: 'shifts',
    targetLabel: 'Eventplaner öffnen',
    quickFacts: [
      { icon: '🔓', label: 'Frei eintragen', value: 'Selbst mit 1 Klick übernehmen (auch als Springer)' },
      { icon: '🔒', label: 'Feste Zuteilung', value: 'Leitung teilt ein → Glocke informiert dich' },
      { icon: '🖨️', label: 'Druckliste', value: 'PDF-Einsatzliste inkl. Schreiblinien & A–Z' },
      { icon: '📥', label: '.ics Export', value: 'Eigene Schichten direkt in den Handy-Kalender' },
    ],
    steps: [
      {
        emoji: '🟢',
        title: 'Sofort sehen: „Deine nächsten Einsätze“',
        badge: 'Start',
        text: 'Ganz oben im Eventplaner fasst eine grüne Box alle Schichten zusammen, bei denen du bereits eingeteilt bist — so verpasst du keinen Einsatz.',
        details: [
          'Zeigt Eventname, Datum, Bereich (z. B. Kasse oder Pony führen), deinen konkreten Posten (z. B. dein Pony) und die exakte Uhrzeit.',
          'Über den Filter „Meine“ blendest du alle fremden Schichten aus und siehst nur deinen persönlichen Zeitplan.',
        ],
      },
      {
        emoji: '🔓',
        title: 'Bereiche mit „Frei eintragen“ & Springer',
        badge: 'Selbstwahl',
        text: 'In offenen Bereichen (z. B. Kasse, Grill, Kuchenverkauf, Springer) kannst du dich jederzeit selbst für freie Zeiten eintragen.',
        details: [
          'Öffne das Event, wähle eine Schicht mit freien Plätzen und tippe auf „Schicht übernehmen“ oder bei Posten (z. B. Pommes, Ausgabe) auf „Wählen“.',
          'Als Springer kannst du dich auch zusätzlich zu einer bestehenden Schicht eintragen — doppelte Zeiten werden hier nicht blockiert.',
          'Bei Kinderkonten erzeugt die Auswahl automatisch eine 👻 Vormerkung zur Eltern-Freigabe.',
        ],
      },
      {
        emoji: '🔒',
        title: 'Bereiche mit „Feste Zuteilung“ (z. B. Pony führen)',
        badge: 'Gesperrt',
        text: 'Manche Bereiche sind mit einem Schloss markiert — hier plant die Leitung fest ein, wer welches Pony oder welche verantwortliche Station übernimmt.',
        details: [
          'Sobald dich die Leitung einteilt und das Event veröffentlicht, bekommst du automatisch eine 🔔 Benachrichtigung an der Glocke (und per Handy-Push).',
          'Einzelne Posten (z. B. alle Ponys aus dem Pony-Plan) zeigen dir genau, für wen oder was du zuständig bist.',
        ],
      },
      {
        emoji: '🤒',
        title: 'Krank oder verhindert bei fester Zuteilung?',
        text: 'Bei fest zugeteilten Schichten kannst du dich nicht einfach still herauslöschen, damit keine Lücke unbemerkt bleibt.',
        details: [
          'Tippe direkt an deiner Schicht auf „Krank / Urlaub melden“.',
          'Dein Name wird als abwesend markiert, die Leitung erhält sofort eine Meldung und genau dein Posten wird als Vertretungsplatz frei.',
        ],
      },
      {
        emoji: '🖨️',
        title: 'Druckliste, CSV-Export & Handy-Kalender (.ics)',
        badge: 'Praxis',
        text: 'Für den Aushang am Fest oder deinen privaten Kalender exportierst du deine Daten mit wenigen Klicks.',
        details: [
          'Handy-Kalender: Im Eventplaner auf „Meine“ → „Meine Schichten als .ics speichern“ tippen und die Datei öffnen.',
          'Einsatzliste drucken: Am Event auf „Einsatzliste drucken“ klicken — optional mit Schreiblinien für freie Plätze und einer Mitglieder-Übersicht A–Z.',
          'Veröffentlichte Events erscheinen zusätzlich automatisch im Team-Kalender.',
        ],
      },
    ],
    faqs: [
      {
        q: 'Warum sehe ich ein Event noch nicht, von dem der Vorstand gesprochen hat?',
        a: 'Neue Events starten im Entwurfs-Modus („Nur für Leitung sichtbar“). Erst wenn die Planung steht und die Leitung auf „Jetzt veröffentlichen“ klickt, erscheint das Event für alle Mitglieder und im Team-Kalender.',
      },
      {
        q: 'Was bedeutet „(Extern)“ hinter einem Namen in der Schichtliste?',
        a: 'Administratoren können auch Helfer ohne eigenes Cloud-Konto (z. B. Eltern oder Gasthelfer) direkt in eine Schicht oder auf einen Posten eintragen — diese werden mit „(Extern)“ markiert.',
      },
      {
        q: 'Kann ich meine Schichten in Google Kalender oder Apple Kalender übernehmen?',
        a: 'Ja! Tippe im Eventplaner auf „Meine“ und dann auf „Meine Schichten als .ics speichern“. Die .ics-Datei lässt sich in jedem Kalender-Programm öffnen.',
      },
    ],
  },

  /* ========================================================================
     5. KINDER & ELTERN
     ======================================================================== */
  {
    id: 'kids',
    emoji: '👻',
    shortLabel: 'Kinder & Eltern',
    title: 'Für Kinder & Eltern: Sicher & gemeinsam planen',
    subtitle: 'Kinder suchen sich selbst Termine aus — Mama oder Papa geben mit 1 Klick ihr OK.',
    accentBg: 'from-amber-500 to-rose-500',
    targetModule: 'pony',
    targetLabel: 'Zum Pony-Plan',
    quickFacts: [
      { icon: '👻', label: 'Geist-Symbol', value: 'Zeigt vorgemerkte Kinder-Termine vor Freigabe' },
      { icon: '💬', label: 'Eltern-Info', value: 'Sofort per Chat-Nachricht & gelbem Banner oben' },
      { icon: '✅', label: '4 Optionen', value: 'Bestätigen • Ändern • Übernehmen • Löschen' },
      { icon: '🔐', label: 'Schutz', value: 'Kinder-Modus nur durch Admin änderbar' },
    ],
    steps: [
      {
        emoji: '🧒',
        title: '1. Das Kind wählt seinen Wunsch-Termin',
        badge: 'Selbstständig',
        text: 'Ob im Pony-Plan oder bei einem offenen Bereich im Eventplaner: Kinder tippen einfach selbst auf ihr Wunsch-Pony oder ihre Wunsch-Schicht.',
        details: [
          'Der Eintrag wird sofort vorgemerkt und erscheint gestrichelt mit einem kleinen Geist 👻.',
          'So sehen alle sofort, dass das Kind sich den Termin wünscht, aber die Eltern noch kurz ihr OK geben.',
        ],
      },
      {
        emoji: '💬',
        title: '2. Mama & Papa werden automatisch informiert',
        badge: 'Automatisch',
        text: 'Sobald ein Kind eine Vormerkung erstellt, benachrichtigt die Cloud automatisch alle verknüpften Elternteile.',
        details: [
          'Es geht sofort eine direkte Chat-Nachricht an die Eltern raus.',
          'Zusätzlich erscheint ganz oben in der Cloud ein auffälliges gelbes Freigabe-Banner — egal, auf welcher Seite man sich gerade befindet.',
        ],
      },
      {
        emoji: '✅',
        title: '3. Eltern entscheiden mit einem einzigen Klick',
        badge: '1-Klick',
        text: 'Direkt im gelben Banner oben stehen vier klare Aktionen zur Verfügung:',
        details: [
          '„Bestätigen“: Der Geist 👻 verschwindet und der Termin wird fest für das Kind eingetragen.',
          '„Ändern“: Ein anderes Datum, ein anderes Pony oder eine passendere Schichtzeit auswählen.',
          '„Übernehmen“: Das Elternteil übernimmt den Termin stattdessen selbst.',
          '„Löschen“: Die Vormerkung wird sauber entfernt und das Kind weiß Bescheid.',
        ],
        tip: 'So können Kinder stolz mitplanen, und Eltern behalten immer die volle Kontrolle über Zeiten und Fahrten.',
      },
      {
        emoji: '🔐',
        title: 'Einrichtung & Schutz des Kinder-Modus',
        text: 'Kinder können ihren Kinder-Modus nicht selbst abschalten — das ist serverseitig fest geschützt.',
        details: [
          'Ausschließlich Administratoren aktivieren im Admin-Center beim Konto des Kindes den Kinder-Modus und verknüpfen Mama und/oder Papa.',
          'In der Benutzer-Übersicht und im Profil sind die verknüpften Eltern bzw. Kinder jederzeit klar sichtbar.',
        ],
      },
    ],
    faqs: [
      {
        q: 'Können beide Elternteile (Mama UND Papa) verknüpft werden?',
        a: 'Ja! Im Admin-Center können mehrere Eltern-Konten einem Kind zugeordnet werden. Beide erhalten dann die Freigabe-Anfrage; sobald ein Elternteil bestätigt, ist der Termin fest.',
      },
      {
        q: 'Was passiert, wenn ein Kind sich selbst wieder austragen möchte?',
        a: 'Bei offenen Schichten oder eigenen Vormerkungen ist das jederzeit möglich. Bei festen Zuteilungen (z. B. Pony führen) meldet man einfach „Krank / Urlaub“, damit die Leitung informiert wird.',
      },
      {
        q: 'Warum steht neben einem Kinder-Namen im Chat ein kleines „KIND“-Schild?',
        a: 'Das hilft allen erwachsenen Mitgliedern und der Leitung im Chat auf den ersten Blick rücksichtsvoll und klar zu kommunizieren.',
      },
    ],
  },

  /* ========================================================================
     6. TEAM-CHAT & DISCORD-FUNKTIONEN
     ======================================================================== */
  {
    id: 'chat',
    emoji: '💬',
    shortLabel: 'Chat & Glocke',
    title: 'Team-Chat: Kanäle, Private Gruppen, Twemojis & Moderation',
    subtitle: 'Discord-Erlebnis auf dem eigenen Server — mit Kategorien, Medien, Mobil-Emoji-Drawer und Profilkarten.',
    accentBg: 'from-blue-600 to-indigo-600',
    targetModule: 'chat',
    targetLabel: 'Team-Chat öffnen',
    quickFacts: [
      { icon: '↩️', label: 'Neue Zeile', value: 'Shift + Enter (Enter sendet)' },
      { icon: '⬆️', label: 'Letzte Nachricht ändern', value: 'Pfeil-hoch (↑) bei leerem Textfeld' },
      { icon: '📱', label: 'Handy-Emojis', value: 'Panel tauscht direkt mit Tastatur' },
      { icon: '🔒', label: 'Private Gruppen', value: 'Jeder kann eigene Gruppen starten' },
    ],
    steps: [
      {
        emoji: '📢',
        title: 'Globale Team-Kanäle, Kategorien & Private Gruppen',
        badge: 'Struktur',
        text: 'Links (am Handy über das Menü-Symbol ☰) findest du alle Kanäle ordentlich sortiert wie in Discord.',
        details: [
          'Globale Team-Kanäle (z. B. #allgemein) sind in auf- und zuklappbaren Kategorien gruppiert — Anlegen, Umbenennen oder Löschen globaler Kanäle ist über die Rollen-Matrix geschützt.',
          '„Deine Privaten Gruppen“: Über „+ Gruppe“ darfst du eigene private Gruppen-Chats mit Wunschname, Gruppensymbol und ausgewählten Mitgliedern erstellen und verwalten.',
          '1:1-Direktnachrichten: Klicke in der Mitgliederliste einfach auf eine Person, um privat zu schreiben.',
        ],
      },
      {
        emoji: '😄',
        title: 'Twemoji-Eingabefeld, Auto-Grow & Tastenkürzel',
        badge: 'Komfort',
        text: 'Das Eingabefeld zeigt Emojis schon während des Tippens als gestochen scharfe Discord-Twemojis und wächst bei längeren Texten automatisch mit.',
        details: [
          'Enter sendet die Nachricht; Shift + Enter fügt einen Zeilenumbruch ein.',
          'Tippfehler entdeckt? Drücke bei leerem Eingabefeld einfach die Pfeil-hoch-Taste (↑), um sofort deine letzte eigene Nachricht zu bearbeiten (oder über das Stift-Symbol an der Nachricht).',
          'Mit „@“ öffnet sich die Erwähnungs-Auswahl für Mitglieder; Links zu YouTube zeigen direkt einen eingebauten Player.',
        ],
      },
      {
        emoji: '📱',
        title: 'Smartphone-Emoji- & GIF-Leiste (wie in Discord)',
        badge: 'Mobil-Upgrade',
        text: 'Auf dem Smartphone verdeckt das Emoji- und GIF-Fenster dein Eingabefeld nicht mehr — es tauscht direkt den Platz mit der Tastatur.',
        details: [
          'Tippe auf das Smiley- oder GIF-Symbol: Die Tastatur fährt ein und das Emoji-/GIF-Panel dockt sauber darunter an, sodass du Text & Cursor immer siehst.',
          'Mit der ⌫-Taste rechts in der Emoji-Leiste löschst du Emojis oder Zeichen direkt zurück, ohne die Tastatur zu öffnen.',
          'Ein Tipp auf das ⌨️ Tastatur-Symbol (oder direkt ins Textfeld) holt sofort wieder deine Handy-Tastatur zurück.',
        ],
      },
      {
        emoji: '📎',
        title: 'Fotos, Cloud-Dateien, GIFs, Antworten & Pins',
        text: 'Über das runde „+“-Symbol links neben dem Textfeld und die Aktionen an jeder Nachricht teilst du Inhalte in Sekunden.',
        details: [
          'Foto/Datei direkt vom Handy oder PC schicken, oder eine vorhandene Datei aus deiner Cloud verknüpfen (mit direkter Vorschau im Chat).',
          'GIF-Suche mit Schnell-Kategorien, eigenem .gif-Upload und direktem Link-Einfügen.',
          'Nachrichten beantworten (mit Zitat-Sprung), mit Emojis reagieren, wichtige Infos anpinnen (📌) oder mit der Lupe oben den gesamten Kanal durchsuchen.',
        ],
      },
      {
        emoji: '🪪',
        title: 'Mitglieder-Profilkarte im Chat',
        badge: 'Profil',
        text: 'Ein Klick auf einen Avatar oder Namen im Chat öffnet die große Profilkarte des Mitglieds.',
        details: [
          'Zeigt Online-Status, Zuletzt-online-Zeit, Statusspruch, alle System- und Zusatzrollen, eventuelle Abwesenheiten und gemeinsame Gruppen.',
          'Bei Konten mit Admin-Style-Effekten erscheinen hier zusätzlich der animierte Profil-Banner und das animierte Profilbild.',
          'Direkt aus der Karte kannst du eine Direktnachricht starten, eine neue Gruppe gründen oder das Mitglied mit @ erwähnen.',
        ],
      },
      {
        emoji: '🛡️',
        title: 'Chat-Moderation & Kanal-Wartung (Leitung / Moderatoren)',
        badge: 'Moderation',
        text: 'Rollen mit Moderationsrechten halten den Chat fair und aufgeräumt — Entwickler-Admins sind dabei stets geschützt.',
        details: [
          'Über die Profilkarte eines Mitglieds: Temporär (z. B. 15 Min., 1 Std., 24 Std.) oder dauerhaft stummschalten sowie schriftliche Verwarnungen aussprechen.',
          'Verwarnte Mitglieder sehen ein deutliches Banner mit „Verstanden“-Quittierung; stummgeschaltete Mitglieder sehen den Grund und die Restzeit.',
          'Über das Zahnrad-Symbol oben im Team-Kanal lassen sich Kanalname & Kategorie ändern oder der Textverlauf komplett säubern.',
        ],
      },
    ],
    faqs: [
      {
        q: 'Warum kann ich keinen neuen öffentlichen Team-Kanal anlegen?',
        a: 'Damit der Chat übersichtlich bleibt, dürfen normale Benutzer nur „Deine Privaten Gruppen“ und 1:1-Chats erstellen. Globale Team-Kanäle & Kategorien werden über die Rollen-Matrix verwaltet.',
      },
      {
        q: 'Wie bearbeite oder lösche ich eine eigene Nachricht am Handy?',
        a: 'Tippe auf deine Nachricht (oder auf das kleine „…“-Symbol rechts): Unten öffnet sich das Aktionsmenü mit Antworten, Reagieren, Kopieren, Bearbeiten und Löschen.',
      },
      {
        q: 'Was bedeuten die bunten Schilder neben manchen Namen?',
        a: 'Das sind die Systemrollen (z. B. Entwickler, 1. Vorstand, Verwaltung) und optionale Vereins-Zusatzrollen (z. B. Reitlehrer, Event-Team, Chat-Moderator).',
      },
      {
        q: 'Werden große Bilder oder Videos beim Hochladen geschützt?',
        a: 'Ja — hochgeladene Chat-Anhänge liegen sicher auf eurem eigenen NUC-Server und sind nur für angemeldete Cloud-Mitglieder abrufbar.',
      },
    ],
  },

  /* ========================================================================
     7. TEAM-KALENDER & AUFGABEN-BOARD
     ======================================================================== */
  {
    id: 'calendar',
    emoji: '📅',
    shortLabel: 'Kalender & Aufgaben',
    title: 'Team-Kalender (Google-Ansichten) & Kanban Aufgaben-Board',
    subtitle: '1 Woche, 2 Wochen oder Monat — mit Live-Synchronisierung aller Kanban-Aufgaben und Events.',
    accentBg: 'from-violet-600 to-purple-600',
    targetModule: 'calendar',
    targetLabel: 'Kalender öffnen',
    secondaryModule: 'tasks',
    secondaryLabel: 'Aufgaben-Board',
    quickFacts: [
      { icon: '🗓️', label: '3 Ansichten', value: '1 Woche (Stunden) • 2 Wochen • Monat' },
      { icon: '🔁', label: 'Kanban ↔ Kalender', value: 'Aufgaben erscheinen live im Kalender' },
      { icon: '🔎', label: 'Filter', value: 'Alle • Termine • Aufgaben • Eventplaner' },
      { icon: '📥', label: '.ics Export', value: 'Einzeln oder komplett für Handy & Outlook' },
    ],
    steps: [
      {
        emoji: '🗓️',
        title: '3 Kalender-Ansichten: 1 Woche, 2 Wochen & Monat',
        badge: 'Google-Stil',
        text: 'Wechsle oben jederzeit zwischen den drei Ansichten — deine Lieblingsansicht wird automatisch gespeichert.',
        details: [
          '1 Woche: Echtes Stundenraster (06:00–22:00, erweitert sich bei früheren/späteren Terminen automatisch) mit roter Jetzt-Linie, proportionaler Dauer, Klick-auf-Stunde zum direkten Anlegen und eigener Ganztägig-/Aufgaben-Leiste oben (am Handy als 7-Tage-Karten).',
          '2 Wochen: Zeigt 14 Tage in zwei hohen Wochenzeilen inkl. Kalenderwoche (KW) und ausführlichen Terminkarten mit Uhrzeit, Ort und Priorität.',
          'Monat: Kontrastreiche Karten mit farbigem linken Balken, bis zu 4 Einträgen pro Tag und einem klickbaren Tages-Detail-Fenster bei „+X weitere anzeigen“.',
        ],
      },
      {
        emoji: '🎛️',
        title: 'Quellen-Filter, Suche & „Erledigte ausblenden“',
        badge: 'Übersicht',
        text: 'Mit der Filterleiste über dem Kalender behältst du auch in vollen Wochen sofort den Durchblick.',
        details: [
          'Filter-Buttons mit Zähler: Alle, Termine (Team-Termine), Aufgaben (Kanban) oder Eventplaner.',
          'Schalter „Erledigte ausblenden“: Blendet abgehakte Kanban-Aufgaben im Kalender mit 1 Klick aus (Einstellung wird gemerkt).',
          'Live-Suche rechts filtert sofort nach Titel, Beschreibung, Ort, Kategorie oder zugewiesenen Personen.',
        ],
      },
      {
        emoji: '🔁',
        title: 'Live-Sync: Kanban-Aufgaben direkt im Kalender',
        badge: 'Neu',
        text: 'Jede Aufgabe, die im Aufgaben-Board angelegt wird, erscheint automatisch im Team-Kalender — ganz ohne doppeltes Eintragen.',
        details: [
          'Aufgaben mit Fälligkeitsdatum stehen exakt an diesem Datum; neue Aufgaben ohne Frist erscheinen am Erstellungsdatum (Archiv-Spalten ohne Frist bleiben ausgeblendet).',
          'Farbcodierung nach Dringlichkeit: Rot = Dringend, Gelb/Amber = Hoch, Violett = Mittel, Grau = Niedrig, Grün durchgestrichen = Erledigt.',
          'Klick auf eine Aufgabe im Kalender: Zeigt Beschreibung, Checklisten-Stand (z. B. 3/6) & Zuweisung — du kannst Fälligkeitsdatum & Spalte direkt dort umstellen oder mit „Im Aufgaben-Board öffnen“ zur Karte springen!',
        ],
      },
      {
        emoji: '✅',
        title: 'Aufgaben-Board (Kanban) wie Trello nutzen',
        badge: 'Teamwork',
        text: 'Im Modul „Aufgaben“ organisiert das Team Projekte in beliebig vielen Boards und Spalten (z. B. Offen, In Arbeit, Prüfung, Erledigt, Monats Archiv).',
        details: [
          'Quick-Add: Direkt unten in jeder Spalte eine neue Karte inkl. optionalem Termin (erscheint sofort im Kalender!) anlegen.',
          'Verschieben: Am PC einfach per Drag & Drop in die nächste Spalte ziehen; am Handy über die großen Pfeil-Buttons direkt auf der Karte.',
          'Karten-Details: Priorität, Fälligkeitsdatum, Labels, zugewiesene Teammitglieder und interaktive Checklisten — oben filterst du mit „Nur meine“ auf deine eigenen Aufgaben.',
        ],
      },
      {
        emoji: '🎪',
        title: 'Eventplaner-Verknüpfung & `.ics`-Export',
        text: 'Alle veröffentlichten Vereins-Events landen automatisch im Kalender, und alles lässt sich in externe Kalender exportieren.',
        details: [
          'Klick auf ein Eventplaner-Event im Kalender → „Schichten & Bereiche öffnen“ springt direkt zu den Schichten.',
          'Über „.ics Export“ (oben oder direkt an einem einzelnen Termin / einer Aufgabe) überträgst du Termine in Google Kalender, Apple Kalender oder Outlook.',
        ],
      },
    ],
    faqs: [
      {
        q: 'Erscheinen auch schon ältere Aufgaben aus dem Aufgaben-Board im Kalender?',
        a: 'Ja! Der Kalender liest die Aufgaben live aus der Datenbank — alle vorhandenen offenen und fälligen Karten sind sofort sichtbar.',
      },
      {
        q: 'Kann ich ein Fälligkeitsdatum direkt im Kalender verschieben?',
        a: 'Ja! Klicke im Kalender einfach auf die Aufgabe, wähle im Fenster das neue Fälligkeitsdatum (oder eine andere Spalte wie „Erledigt“) und klicke auf „Übernehmen“.',
      },
      {
        q: 'Darf jedes Mitglied eigene Team-Termine im Kalender anlegen?',
        a: 'Ja — tippe einfach auf einen Tag (bzw. in der 1-Woche-Ansicht direkt auf die gewünschte Uhrzeit) oder oben auf „Neuer Termin“. Bearbeiten/Löschen darf der Ersteller sowie Rollen mit Kalender-Verwaltungsrecht.',
      },
    ],
  },

  /* ========================================================================
     8. DATEIEN, CRAFT OFFICE & CLOUD-MAIL
     ======================================================================== */
  {
    id: 'files',
    emoji: '📁',
    shortLabel: 'Dateien & Mail',
    title: 'Dateien, Globaler Ordner, Craft Office Suite & Cloud-Mail',
    subtitle: 'Dateien sicher auf dem eigenen Server speichern, im Browser bearbeiten, teilen und mailen.',
    accentBg: 'from-cyan-600 to-blue-600',
    targetModule: 'files',
    targetLabel: 'Dateien öffnen',
    secondaryModule: 'mail',
    secondaryLabel: 'Cloud-Mail öffnen',
    quickFacts: [
      { icon: '🌍', label: 'Globaler Ordner', value: 'Zentrale Vereins-Dokumente für alle' },
      { icon: '📝', label: 'Craft Office', value: 'WordCraft, GridCraft & DeckCraft im Browser' },
      { icon: '⏱️', label: 'Auto-Speichern', value: 'Alle 3 Sekunden automatisch gesichert' },
      { icon: '✉️', label: 'Cloud-Mail Pro', value: 'Intern + externe IMAP/SMTP-Konten' },
    ],
    steps: [
      {
        emoji: '☁️',
        title: 'Eigene Ablage, Globaler Ordner & Mehrfach-Auswahl',
        badge: 'Speicher',
        text: 'Unter „Dateien“ hast du deinen persönlichen Cloud-Speicher (mit Speicheranzeige links unten) sowie Zugriff auf den gemeinsamen Globalen Ordner.',
        details: [
          'Globaler Team-Ordner: Alle Mitglieder können Listen, Formulare & Dokumente ansehen und herunterladen. Hochladen und Bearbeiten ist für berechtigte Rollen/Benutzer freigeschaltet.',
          'Komfort-Werkzeuge: Ordner anlegen, Drag & Drop Upload, Dateien verschieben, Bild-Galerie mit Vollbild-Lightbox und Mehrfach-Auswahl für Sammel-Download als ZIP.',
          'Automatische Versionierung: Lädst du eine Datei mit demselben Namen neu hoch, zählt die Cloud sauber v2, v3 usw. hoch.',
        ],
      },
      {
        emoji: '📝',
        title: 'Craft Office Suite direkt im Browser',
        badge: 'Ohne MS Office',
        text: 'Erstelle und bearbeite echte Office-Dateien direkt in der Cloud — auf PC, Tablet und Laptop ohne installierte Zusatzsoftware.',
        details: [
          'WordCraft (.docx): Briefe, Protokolle, Aushänge und Berichte formatieren.',
          'GridCraft (.xlsx): Tabellen, Kalkulationen und Listen mit Formeln.',
          'DeckCraft (.pptx): Präsentationen und Folien direkt im Browser gestalten.',
        ],
        tip: 'Alle Craft-Editoren speichern automatisch alle 3 Sekunden direkt zurück in deine Cloud-Dateien!',
      },
      {
        emoji: '🔗',
        title: 'Dateien intern & extern sicher teilen',
        text: 'Über das Teilen-Symbol an jeder Datei oder jedem Ordner gibst du Inhalte kontrolliert frei.',
        details: [
          'Intern teilen: Wähle gezielt Cloud-Mitglieder aus, die Zugriff erhalten sollen.',
          'Öffentlicher Freigabelink: Erstelle einen Download-Link für Externe — optional geschützt mit eigenem Passwort und automatischem Ablaufdatum.',
        ],
      },
      {
        emoji: '✉️',
        title: 'Cloud-Mail Pro (Intern, Extern & HTML-Signaturen)',
        badge: 'E-Mail',
        text: 'Im Modul „Mail“ schreibst du sowohl teamintern als auch über deine regulären E-Mail-Adressen.',
        details: [
          'Jedes Mitglied besitzt automatisch ein internes Postfach (<benutzername>@hr-cloud.local) für schnelle Vereins-Post.',
          'Unter „Externe Konten“ kannst du zusätzlich dein eigenes E-Mail-Postfach per IMAP/SMTP anbinden und synchronisieren.',
          'Im Signatur-Manager gestaltest du professionelle HTML-Signaturen und hängst Dateien direkt aus deiner Cloud an.',
        ],
      },
    ],
    faqs: [
      {
        q: 'Warum kann ich im Globalen Ordner nur herunterladen, aber nichts hochladen?',
        a: 'Standardmäßig dürfen normale Mitglieder den Globalen Ordner einsehen und herunterladen, damit wichtige Vereins-Dokumente nicht versehentlich gelöscht werden. Schreibrechte vergibt der Admin gezielt über die Rollen-Matrix oder das Benutzerkonto.',
      },
      {
        q: 'Wird ein geöffnetes WordCraft-Dokument gespeichert, wenn ich den Tab schließe?',
        a: 'WordCraft, GridCraft und DeckCraft sichern Änderungen automatisch alle 3 Sekunden. Für volle Sicherheit kurz auf „Speichern“ klicken, bis der grüne Status erscheint.',
      },
      {
        q: 'Kann ich mehrere Fotos gleichzeitig herunterladen?',
        a: 'Ja! Markiere mehrere Dateien über die Auswahl-Kästchen und klicke in der Aktionsleiste auf „Als ZIP herunterladen“.',
      },
    ],
  },

  /* ========================================================================
     9. FINANZEN & BELEG-OCR (NEU — nur für Finanz- / Admin-Rollen)
     ======================================================================== */
  {
    id: 'finance',
    emoji: '💶',
    shortLabel: 'Finanzen & OCR',
    title: 'Finanzen (SKR 42), Hybrid-Beleg-OCR & Admin-Tresor',
    subtitle: 'Kassenbuch, Bankkonten, Pferde- & Event-Kostenstellen sowie automatische Rechnungserkennung.',
    accentBg: 'from-emerald-700 to-teal-700',
    targetModule: 'finance',
    targetLabel: 'Finanzen öffnen',
    financeOnly: true,
    quickFacts: [
      { icon: '📒', label: 'Kontenrahmen', value: 'SKR 42 inkl. 4 Vereinssphären' },
      { icon: '📸', label: 'Hybrid-OCR', value: 'Foto, PDF & ZUGFeRD-E-Rechnung + Mathe-Check' },
      { icon: '🔐', label: 'Admin-Tresor', value: 'Geschützte Belegablage & Export' },
      { icon: '🐴', label: 'Kostenstellen', value: 'Auswertung je Pferd, Event & Monat' },
    ],
    steps: [
      {
        emoji: '📒',
        title: 'Kassenbuch, Buchungen & Vereinssphären (SKR 42)',
        badge: 'Buchhaltung',
        text: 'Erfasse alle Einnahmen, Ausgaben und geplanten Zahlungen sauber strukturiert nach dem Vereins-Kontenrahmen SKR 42.',
        details: [
          'Zuordnung zu den 4 Sphären: Ideeller Bereich, Zweckbetrieb, Vermögensverwaltung und Wirtschaftlicher Geschäftsbetrieb.',
          'Status-Steuerung (Bezahlt / Offen / Geplant) mit automatischen Zahlungs-Erinnerungen für fällige Rechnungen.',
          'Alle Filter (Jahr, Sphäre, Konto, Kostenstelle, Suche) und der aktive Finanz-Tab bleiben auch nach F5 erhalten.',
        ],
      },
      {
        emoji: '📸',
        title: 'Hybrid Beleg-OCR-Scanner (Foto, PDF & ZUGFeRD)',
        badge: 'Smart-Scan',
        text: 'Statt Rechnungen abzutippen, lädst du einfach ein Foto oder PDF hoch — der Scanner liest die Buchungsdaten automatisch aus.',
        details: [
          'Erkennt ZUGFeRD-XML-Rechnungen direkt verlustfrei sowie gescannte PDFs und Handy-Fotos per Hybrid-OCR.',
          'Extrahiert Lieferant, Rechnungsdatum, Belegnummer, Netto, MwSt.-Satz und Bruttobetrag inkl. automatischer mathematischer Gegenprüfung.',
          'Mit 1 Klick übernimmst du die geprüften Werte direkt in die neue Buchung.',
        ],
        tip: 'Die OCR-Anbieter und Geschwindigkeitseinstellungen konfiguriert der Entwickler-Admin unter Admin → Beleg-OCR.',
      },
      {
        emoji: '🏦',
        title: 'Bankkonten, Barkasse & Kostenstellen',
        text: 'Behalte den Überblick über alle Kontostände und wofür das Geld im Verein genau ausgegeben wird.',
        details: [
          'Mehrere Girokonten und Barkassen parallel verwalten — jeder Buchung wird das passende Konto und die Zahlungsart zugeordnet.',
          'Kostenstellen für einzelne Pferde (z. B. Futter, Schmied, Tierarzt) und Events (z. B. Ponyfest) ermöglichen genaue Auswertungen.',
        ],
      },
      {
        emoji: '🔐',
        title: 'Admin-Tresor, Berichte & Kassenprüfer-Export',
        badge: 'Tresor',
        text: 'Originalbelege werden separat und sicher im Admin-Tresor abgelegt und lassen sich jederzeit wiederfinden.',
        details: [
          'Nur Rollen mit dem Recht „Admin-Tresor & Beleg-OCR-Scanner“ sehen den Tresor-Tab und können Tresor-Belege öffnen oder exportieren.',
          'Im Tab „Berichte“ siehst du Monatsverläufe, Sphären-Summen und die Kostenübersicht pro Pferd auf einen Blick.',
        ],
      },
    ],
    faqs: [
      {
        q: 'Wer hat Zugriff auf das Finanzmodul und wer auf den Admin-Tresor?',
        a: 'Beides wird getrennt über die Rollen-Matrix gesteuert („Finanzen einsehen & verbuchen“ vs. „Admin-Tresor & Beleg-OCR-Scanner“). So kann z. B. eine Rolle Buchungen einsehen, ohne Zugriff auf sensible Tresor-Belege zu haben — oder eine Zusatzrolle „Kassenwart“ beides erhalten.',
      },
      {
        q: 'Was ist eine ZUGFeRD-Rechnung?',
        a: 'Viele Lieferanten verschicken PDF-Rechnungen, in denen die Rechnungsdaten unsichtbar als XML eingebettet sind. Unser Scanner liest diese XML-Daten sofort und fehlerfrei aus.',
      },
      {
        q: 'Bleiben meine Buchungen bei einem Update oder Backup erhalten?',
        a: 'Ja! Sowohl die Finanz-Collections in MongoDB als auch der gesamte Admin-Tresor im storage/-Ordner sind vollständig vor Updates geschützt und in jedem Vollbackup enthalten.',
      },
    ],
  },

  /* ========================================================================
     10. LEITUNG, ROLLEN & TECHNIK (nur für Konten mit Admin-Zugang)
     ======================================================================== */
  {
    id: 'admin',
    emoji: '🛡️',
    shortLabel: 'Leitung & Admin',
    title: 'Leitfaden für Entwickler-Admin, Vorstand, Manager & Verwaltung',
    subtitle: '6-Rollen-Matrix, Theme-Schutz, Admin-Style Studio, White-Label-Menü, Backups & NUC Auto-Deploy.',
    accentBg: 'from-indigo-600 to-slate-800',
    targetModule: 'admin',
    targetLabel: 'Admin-Center öffnen',
    adminOnly: true,
    quickFacts: [
      { icon: '👑', label: 'Rang 0 (Unantastbar)', value: 'Entwickler / Admin — exklusiver Technik-Tresor' },
      { icon: '🏛️', label: 'Vereinsführung', value: '1. Vorstand (Rang 1) & 2. Vorstand (Rang 2)' },
      { icon: '🧩', label: 'Zusatzrollen', value: '23 Einzelrechte additiv kombinierbar' },
      { icon: '🚀', label: 'NUC Auto-Deploy', value: 'Live-Monitor + Push-/Chat-Alarme' },
    ],
    steps: [
      {
        emoji: '👑',
        title: 'Das 6-Rollen-Modell & Entwickler-Schutz',
        badge: 'Sicherheit',
        text: 'Die Cloud trennt strikt zwischen technischer Entwicklung und operativer Vereinsführung — so kann niemand versehentlich das System verstellen.',
        details: [
          '6 Hauptrollen in klarer Rangfolge: Entwickler / Admin (Rang 0) → 1. Vorstand (1) → 2. Vorstand (2) → Manager (3) → Verwaltung (4) → Benutzer (5).',
          'Unantastbar: Keine andere Rolle kann ein Entwickler-Konto (admin) bearbeiten, sperren, stummschalten, verwarnen, löschen oder sich selbst hochstufen.',
          'Der Technik-Tresor (Rollenmanager, Menü & Texte, Backups, System-Updates, Handy & LAN, GIF-APIs, Beleg-OCR) bleibt immer exklusiv bei Entwickler-Admins.',
        ],
      },
      {
        emoji: '🎛️',
        title: 'Rechte- & Admin-Matrix, Theme-Schutz & Zusatzrollen',
        badge: 'Rollenmanager',
        text: 'Unter Admin → Rollenmanager konfigurierst du für jede der 5 Nicht-Entwickler-Rollen jedes Detail einzeln.',
        details: [
          'Admin-Unterbereiche gezielt ausblenden (Benutzerkonten, Logs, Globaler Ordner, Plugins) sowie Benutzer-Einzelrechte (Sehen, Anlegen, Bearbeiten, Sperren, Löschen) fein steuern.',
          'Hauptmodule pro Rolle ausblendbar (z. B. Finanzen oder Skill Board) + Schalter „Design & Theme fixieren“, der Hell-/Dunkel- und Schriftart-Änderungen serverseitig sperrt.',
          'Eigene Zusatzrollen (z. B. Chat-Moderator, Kassenwart, Stallleitung, Reitlehrer) nutzen denselben 23-Rechte-Baukasten und wirken additiv zur Hauptrolle.',
        ],
      },
      {
        emoji: '✨',
        title: 'Admin-Style Studio V2 (Avatar-Effekte & Profil-Banner)',
        badge: 'Admin-Exklusiv',
        text: 'Alle Benutzer mit Admin-Panel-Zugang erhalten unter „Mein Profil“ das exklusive Admin-Style Studio.',
        details: [
          '16 animierte Profilbild-Effekte (u. a. Runen-Rad, Vegvisir-Kompass, realistische Flammen, Tesla-Blitze, 0/1-Binärcode-Regen, Schwarzes Loch, Plasma-Portal, Sonnenfinsternis) mit freier Haupt- & Akzentfarbe.',
          '9 animierte Profil-Hintergründe (Banner) mit Option „Dezent auf ganze Profilkarte legen“ — sichtbar beim Klick im Chat, im eigenen Profil und direkt auf den Kacheln der Benutzer-Übersicht.',
          '6 animierte Online-Status-Leuchten (Blinken, Atmen, Radar-Ping, Strobe, RGB) sowie Namens-Glow oder animierter Namens-Farbverlauf.',
        ],
      },
      {
        emoji: '🙈',
        title: 'Events vorplanen, sperren & externe Personen',
        badge: 'Eventplaner',
        text: 'Größere Feste planst du in Ruhe im Hintergrund und schaltest sie erst frei, wenn alle Bereiche stehen.',
        details: [
          'Neue Events starten als Entwurf (unsichtbar für normale Mitglieder & Kalender). Erst „Jetzt veröffentlichen“ macht sie sichtbar und benachrichtigt bereits Eingeteilte.',
          'Direkt auf jeder Bereichs-Karte mit 1 Klick zwischen 🔓 Frei eintragen und 🔒 Gesperrt (Feste Zuteilung) umschalten; Posten per 1-Klick mit allen Pferden füllen.',
          'Externe Personen ohne Cloud-Konto kann ausschließlich der Admin in Schichten/Posten eintragen — sie erscheinen mit „(Extern)“ in Ansicht, Druckliste & CSV.',
        ],
      },
      {
        emoji: '🎨',
        title: 'Menü & Texte (White-Label-Editor)',
        badge: 'Entwickler',
        text: 'Unter Admin → Menü & Texte passt du die gesamte Cloud ohne Programmieren an andere Vereine, Betriebe oder Teams an.',
        details: [
          'App-Name, Untertitel, Seitenleisten-Überschrift, Modulnamen, Kurztexte und Standard-Startseite frei umbenennen.',
          'Einzelne Module global ein-/ausblenden, die Reihenfolge anpassen und die 4 angepinnten Schnell-Buttons der Handy-Leiste festlegen.',
          'Mit fertigen Branchen-Vorlagen schaltest du das komplette Wording in Sekunden um.',
        ],
      },
      {
        emoji: '🚀',
        title: 'System-Updates & NUC Live Auto-Deploy Monitor',
        badge: 'DevOps',
        text: 'Unter Admin → System-Updates überwachst du automatische Deployments direkt auf deinem NUC — ganz ohne Terminal.',
        details: [
          'Live-Status zeigt sofort: Bereit & synchron, Deployment läuft (mit aktuellem Schritt, Commit, PID & Laufzeit im 4s-Refresh) oder Fehlgeschlagen.',
          'Bei einem Build-Fehler extrahiert der Monitor automatisch die exakten error TS / FEHLER-Zeilen mit „Fehler kopieren“-Button, Live-journalctl-Logs und Marker-Reset.',
          'Unter „Alarme“ aktivierst du automatische Push-Meldungen an Admins und optional automatische Status-Posts durch den Auto-Deploy Bot in einen Team-Chat-Kanal.',
        ],
      },
      {
        emoji: '💾',
        title: 'Vollbackups, Restore & Aktivitäts-Log',
        badge: 'Datensicherheit',
        text: 'Vor größeren Änderungen sicherst du die gesamte Cloud mit einem einzigen Klick.',
        details: [
          'Unter Admin → Backup & Restore erstellst du ein vollständiges ZIP-Backup (alle MongoDB-Collections, Einstellungen, Eventplaner, Finanzen & Dateien) und lädst es herunter oder spielst es zurück.',
          'Unter „Online- & Aktivitäts-Log“ siehst du live, wer gerade online ist, wann jemand zuletzt angemeldet war und alle wichtigen System- & Moderations-Aktionen.',
        ],
      },
      {
        emoji: '📡',
        title: 'Handy & LAN-Freigabe, APIs, Globaler Ordner & Plugins',
        text: 'Alle technischen Zusatzmodule liegen übersichtlich im Admin-Center bereit.',
        details: [
          'Handy & LAN-Freigabe: Zeigt die lokale Netzwerk-URL samt QR-Code zum schnellen Scannen im Vereins-WLAN.',
          'GIF-APIs & Beleg-OCR: Externe API-Keys für GIF-Suche und Hybrid-OCR-Erkennung sicher konfigurieren und testen.',
          'Globaler Ordner & Plugins: Globalen Team-Ordner freischalten/umbenennen sowie modulare Plugins aktivieren und prüfen.',
        ],
      },
    ],
    faqs: [
      {
        q: 'Was ist der Unterschied zwischen Entwickler-Admin und 1. / 2. Vorstand?',
        a: 'Der Entwickler-Admin (role: admin) hat exklusiven Zugriff auf Technik, Updates, Auto-Deploy, Backups, Rollen-Matrix, Menü-Branding und APIs. 1. und 2. Vorstand steuern den kompletten Vereinsalltag (Benutzer, Finanzen, Urlaubsfreigaben, Events, Chat-Moderation), können aber keine Technik-Einstellungen verstellen und niemals Entwickler-Konten verändern.',
      },
      {
        q: 'Wie gebe ich einem normalen Mitglied gezielt nur Finanzen oder Chat-Moderation?',
        a: 'Lege im Rollenmanager unter „Eigene Zusatzrollen“ z. B. die fertige Vorlage „Kassenwart“ oder „Chat-Moderator“ an (oder stelle dir aus den 23 Rechten eine eigene Rolle zusammen) und weise sie dem Mitglied zu — das Mitglied behält seine normale Hauptrolle und bekommt genau diese Zusatzrechte.',
      },
      {
        q: 'Was passiert, wenn beim Auto-Deployment auf dem NUC ein Fehler auftritt?',
        a: 'auto-deploy.sh baut immer zuerst in einem getrennten Staging-Ordner. Schlägt der Build fehl, läuft deine Live-Cloud komplett unterbrechungsfrei weiter, und der Auto-Deploy Monitor schickt dir sofort die exakten Fehlerzeilen an die Glocke (und optional in den Chat).',
      },
      {
        q: 'Wo sehe ich, welche Daten bei einem System-Update geschützt sind?',
        a: 'Unter Admin → System-Updates sind alle geschützten Pfade aufgelistet: .env.local, Caddyfile sowie der gesamte storage/-Ordner (Dateien, Avatare, Pferdebilder, Admin-Tresor & Backups) bleiben bei Updates immer unberührt.',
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
  const [roleSettings, setRoleSettings] = useState<RoleManagerSettings | null>(null);

  // Aktuelle Rollen-Matrix laden, damit auch Zusatzrollen (z. B. Kassenwart) passende Kapitel sehen
  useEffect(() => {
    let active = true;
    fetch('/api/admin/roles', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return;
        const json = await res.json();
        if (active && json?.settings) {
          setRoleSettings(json.settings as RoleManagerSettings);
        }
      })
      .catch(() => {
        // Fallback auf Basis-Rollenregeln
      });
    return () => {
      active = false;
    };
  }, []);

  const effPerms = useMemo(
    () => resolveEffectivePermissions(user, roleSettings),
    [user, roleSettings]
  );

  const visibleTabs = useMemo(
    () =>
      MANUAL_TABS.filter((t) => {
        if (t.adminOnly && !effPerms.canAccessAdminPanel) return false;
        if (t.financeOnly && !effPerms.capabilities.canManageFinance && !effPerms.canAccessAdminPanel) {
          return false;
        }
        if (t.id === 'skillboard' && !effPerms.isModuleAllowed('horse-skills')) {
          return false;
        }
        return true;
      }),
    [effPerms]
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
      faqIndex?: number;
      emoji: string;
      title: string;
      text: string;
    }> = [];
    for (const tab of visibleTabs) {
      for (const st of tab.steps) {
        const detailText = (st.details || []).join(' ');
        if (
          st.title.toLowerCase().includes(q) ||
          st.text.toLowerCase().includes(q) ||
          detailText.toLowerCase().includes(q) ||
          (st.tip || '').toLowerCase().includes(q) ||
          (st.badge || '').toLowerCase().includes(q) ||
          tab.title.toLowerCase().includes(q) ||
          tab.shortLabel.toLowerCase().includes(q)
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
      tab.faqs.forEach((fq, idx) => {
        if (fq.q.toLowerCase().includes(q) || fq.a.toLowerCase().includes(q)) {
          hits.push({
            tab,
            kind: 'faq',
            faqIndex: idx,
            emoji: '❓',
            title: fq.q,
            text: fq.a,
          });
        }
      });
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
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#93C5FD]">
              <span>Aktuelles Handbuch • Mit Beispielen &amp; Details</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 px-2 py-0.5 text-[10px] font-extrabold normal-case">
                <Sparkles className="h-3 w-3" /> {visibleTabs.length} Themenbereiche
              </span>
            </div>
            <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight mt-0.5">
              Hallo {user.profile.displayName || user.username}! Wie können wir helfen?
            </h1>
            <p className="text-xs sm:text-sm text-[#C4CBD4] mt-0.5">
              Wähle unten ein Thema oder nutze die Schnellsuche — Schritt für Schritt erklärt, für Einsteiger, Kinder und Leitung.
            </p>
          </div>
        </div>

        {/* Suchfeld */}
        <div className="relative w-full lg:w-80 shrink-0">
          <Search className="h-4 w-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Suchen (z. B. Skill Board, Kanban, OCR, Push)..."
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
              Zurück zu den Themen
            </button>
          </div>

          {searchResults.length === 0 ? (
            <div className="rounded-xl bg-white dark:bg-[#22262C] border border-dashed border-[#B8B8B8] dark:border-[#4A4E57] p-6 text-center text-sm text-[#606060] dark:text-[#A3A3A3]">
              Nichts zu „{search}“ gefunden. Probiere z. B. <strong>Pony</strong>,{' '}
              <strong>Skill Board</strong>, <strong>Kanban</strong>, <strong>Geist</strong>,{' '}
              <strong>Emoji</strong>, <strong>Rollen</strong> oder <strong>Auto-Deploy</strong>.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {searchResults.map((hit, i) => (
                <button
                  key={`${hit.tab.id}_${i}`}
                  type="button"
                  onClick={() => {
                    setActiveTabId(hit.tab.id);
                    if (hit.kind === 'faq' && typeof hit.faqIndex === 'number') {
                      setOpenFaqKey(`${hit.tab.id}_${hit.faqIndex}`);
                    } else {
                      setOpenFaqKey(null);
                    }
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
                  <p className="text-xs text-[#505050] dark:text-[#BDBDBD] leading-relaxed line-clamp-3">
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
              THEMEN-TABS (kompakt am Handy scrollbar, am PC übersichtlich)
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
                  className={`inline-flex items-center gap-2 rounded-2xl px-3.5 sm:px-4 py-2.5 text-xs sm:text-sm font-extrabold border-2 transition shrink-0 min-h-[44px] ${
                    isActive
                      ? 'bg-[#1473e6] text-white border-[#1473e6] shadow-md scale-[1.01]'
                      : 'bg-[#EDEDED] dark:bg-[#2F3238] text-[#222222] dark:text-[#E5E5E5] border-[#C2C2C2] dark:border-[#464A52] hover:border-[#1473e6]'
                  }`}
                >
                  <span className="text-base sm:text-lg leading-none">{tab.emoji}</span>
                  <span>{tab.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* ================================================================
              AKTIVER TAB-INHALT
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

              {onNavigate && (activeTab.targetModule || activeTab.secondaryModule) && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {activeTab.secondaryModule && (
                    <button
                      type="button"
                      onClick={() => onNavigate(activeTab.secondaryModule!)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-black/25 hover:bg-black/35 border border-white/25 text-white px-3.5 py-2 text-xs font-extrabold backdrop-blur-sm transition min-h-[40px]"
                    >
                      <span>{activeTab.secondaryLabel || 'Öffnen'}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {activeTab.targetModule && (
                    <button
                      type="button"
                      onClick={() => onNavigate(activeTab.targetModule!)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white text-[#1E1E1E] hover:bg-white/90 px-4 py-2 text-xs sm:text-sm font-extrabold shadow transition min-h-[40px]"
                    >
                      <span>🚀 {activeTab.targetLabel || 'Direkt ausprobieren'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 sm:p-6 space-y-5">
              {/* Visuelle Bild-Erklärung */}
              <ManualVisualCard id={activeTab.id} />

              {/* Kompakte Kurz-Fakten / Tastenkürzel */}
              {activeTab.quickFacts && activeTab.quickFacts.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {activeTab.quickFacts.map((fact) => (
                    <div
                      key={fact.label}
                      className="rounded-xl bg-white/80 dark:bg-[#22262C] border border-[#CFD2DA] dark:border-[#3D424D] px-3 py-2.5 flex items-start gap-2.5"
                    >
                      <span className="text-lg leading-none shrink-0 mt-0.5">{fact.icon}</span>
                      <div className="min-w-0">
                        <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#1473e6] dark:text-[#60A5FA]">
                          {fact.label}
                        </div>
                        <div className="text-xs font-semibold text-[#222] dark:text-[#E5E7EB] leading-snug mt-0.5">
                          {fact.value}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Nummerierte Detail-Karten */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {activeTab.steps.map((step, idx) => (
                  <div
                    key={step.title}
                    className="rounded-2xl bg-white dark:bg-[#22262C] border border-[#D2D2D8] dark:border-[#3E434D] p-4 shadow-sm flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="h-7 w-7 rounded-full bg-[#1473e6] text-white text-xs font-extrabold flex items-center justify-center shrink-0 shadow-sm">
                          {idx + 1}
                        </span>
                        <span className="text-xl leading-none shrink-0">{step.emoji}</span>
                        <h3 className="font-extrabold text-sm sm:text-base text-[#1A1A1A] dark:text-[#F5F5F5] leading-snug">
                          {step.title}
                        </h3>
                      </div>
                      {step.badge && (
                        <span className="rounded-full bg-[#1473e6]/12 text-[#1473e6] dark:text-[#93C5FD] border border-[#1473e6]/30 px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap shrink-0">
                          {step.badge}
                        </span>
                      )}
                    </div>

                    <p className="text-xs sm:text-sm text-[#333333] dark:text-[#D8D8D8] leading-relaxed">
                      {step.text}
                    </p>

                    {step.details && step.details.length > 0 && (
                      <ul className="space-y-1.5 pt-1 border-t border-[#EAEAF0] dark:border-[#323741]">
                        {step.details.map((detail, di) => (
                          <li
                            key={di}
                            className="flex items-start gap-2 text-xs text-[#3F444E] dark:text-[#C5CCD8] leading-relaxed"
                          >
                            <span className="h-1.5 w-1.5 rounded-full bg-[#1473e6] dark:bg-[#60A5FA] shrink-0 mt-1.5" />
                            <span>{detail}</span>
                          </li>
                        ))}
                      </ul>
                    )}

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

              {/* Häufige Fragen (aufklappbar) */}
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
                            <div className="px-3.5 pb-3 pt-1 text-xs sm:text-sm text-[#404040] dark:text-[#CCCCCC] leading-relaxed border-t border-[#ECECF0] dark:border-[#32363E]">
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
