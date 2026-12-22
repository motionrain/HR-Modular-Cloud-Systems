'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Delete, Search, X } from 'lucide-react';
import { DiscordEmoji } from '@/components/chat/DiscordEmoji';

interface EmojiEntry {
  e: string;
  k: string; // deutsche & englische Suchbegriffe
}

interface EmojiGroup {
  id: string;
  label: string;
  icon: string;
  items: EmojiEntry[];
}

const RECENT_EMOJIS_KEY = 'hr_cloud_recent_emojis_v1';

const EMOJI_GROUPS: EmojiGroup[] = [
  {
    id: 'smileys',
    label: 'Smileys & Gefühle',
    icon: '😀',
    items: [
      { e: '😀', k: 'lachen froh grinsen happy' },
      { e: '😃', k: 'lachen froh smiley' },
      { e: '😄', k: 'lachen sehr gut froh' },
      { e: '😁', k: 'grinsen zaehne froh' },
      { e: '😆', k: 'lachen haha lol' },
      { e: '😅', k: 'schwitz lachen peinlich uff' },
      { e: '🤣', k: 'rofl lachen lol witzig' },
      { e: '😂', k: 'lachen traenen haha lol' },
      { e: '🙂', k: 'laecheln gut ok' },
      { e: '🙃', k: 'kopfstand ironie spass' },
      { e: '😉', k: 'zwinkern wink' },
      { e: '😊', k: 'laecheln lieb rot werden' },
      { e: '😇', k: 'engel brav unschuldig' },
      { e: '🥰', k: 'verliebt herzen lieb suess' },
      { e: '😍', k: 'herzaugen verliebt toll super' },
      { e: '🤩', k: 'sterne wow begeistert mega' },
      { e: '😘', k: 'kuss bussi lieb' },
      { e: '😗', k: 'kuss pfeifen' },
      { e: '😚', k: 'kuss suess' },
      { e: '😋', k: 'lecker essen zunge' },
      { e: '😛', k: 'zunge frech spass' },
      { e: '😜', k: 'zwinkern zunge verrueckt' },
      { e: '🤪', k: 'verrueckt albern spass' },
      { e: '😝', k: 'zunge haha frech' },
      { e: '🤑', k: 'geld reich euro' },
      { e: '🤗', k: 'umarmung hug lieb' },
      { e: '🤭', k: 'kichern ups geheimnis' },
      { e: '🤫', k: 'psst leise geheim' },
      { e: '🤔', k: 'denken gruebeln frage hmm' },
      { e: '🫡', k: 'salutieren jawohl verstanden' },
      { e: '🤐', k: 'schweigen mund zu' },
      { e: '🤨', k: 'skeptisch augenbraue echt' },
      { e: '😐', k: 'neutral mittel ok' },
      { e: '😑', k: 'genervt neutral' },
      { e: '😶', k: 'sprachlos still' },
      { e: '😏', k: 'grinsen schlau' },
      { e: '😒', k: 'unzufrieden genervt' },
      { e: '🙄', k: 'augenrollen genervt' },
      { e: '😬', k: 'grimasse uups peinlich' },
      { e: '😌', k: 'erleichtert ruhig friedlich' },
      { e: '😔', k: 'traurig schade' },
      { e: '😪', k: 'muede schlaefrig' },
      { e: '😴', k: 'schlafen muede nacht zzz' },
      { e: '😷', k: 'krank maske arzt' },
      { e: '🤒', k: 'krank fieber thermometer' },
      { e: '🤕', k: 'verletzt pflaster aua' },
      { e: '🤢', k: 'uebel krank schlecht' },
      { e: '🤧', k: 'niesen erkaeltet krank' },
      { e: '🥵', k: 'heiss schwitzen sommer' },
      { e: '🥶', k: 'kalt frieren winter' },
      { e: '😵', k: 'schwindelig ko' },
      { e: '🤯', k: 'kopf explodiert krass wow' },
      { e: '🤠', k: 'cowboy hut pferd reiten western' },
      { e: '🥳', k: 'party feiern geburtstag fest' },
      { e: '🥸', k: 'verkleidet spass' },
      { e: '😎', k: 'cool sonnenbrille laeuft' },
      { e: '🤓', k: 'schlau brille lernen' },
      { e: '🧐', k: 'pruefen genau lupe' },
      { e: '😕', k: 'verwirrt nicht gut' },
      { e: '😟', k: 'besorgt schade' },
      { e: '😮', k: 'oh staunen ueberrascht' },
      { e: '😲', k: 'erstaunt wow' },
      { e: '😳', k: 'rot peinlich oh' },
      { e: '🥺', k: 'bitte niedlich augen' },
      { e: '😢', k: 'weinen traurig traene' },
      { e: '😭', k: 'heulen weinen traurig' },
      { e: '😱', k: 'schock angst hilfe' },
      { e: '😤', k: 'wuetend schnauben' },
      { e: '😠', k: 'boese wuetend sauer' },
      { e: '🤬', k: 'fluchen sehr wuetend' },
      { e: '😈', k: 'teufel frech boese' },
      { e: '👻', k: 'geist geistereintrag halloween' },
      { e: '💀', k: 'totenkopf krass' },
      { e: '💩', k: 'kacka misten pferdeapfel' },
      { e: '🤡', k: 'clown lustig' },
      { e: '🙈', k: 'affe nichts sehen peinlich' },
      { e: '🙉', k: 'affe nichts hoeren' },
      { e: '🙊', k: 'affe nichts sagen' },
    ],
  },
  {
    id: 'horses',
    label: 'Pferde, Ponys & Tiere',
    icon: '🐴',
    items: [
      { e: '🐴', k: 'pferd pony kopf stall' },
      { e: '🐎', k: 'pferd galopp rennen pony' },
      { e: '🦄', k: 'einhorn pony magie' },
      { e: '🏇', k: 'reiten pferd reiter' },
      { e: '🎠', k: 'karussell pferd ponyfest' },
      { e: '🦓', k: 'zebra tier' },
      { e: '🫏', k: 'esel pony stall' },
      { e: '🐕', k: 'hund hofhund tier' },
      { e: '🐶', k: 'hund welpe suess' },
      { e: '🐈', k: 'katze stallkatze' },
      { e: '🐱', k: 'katze miau' },
      { e: '🐰', k: 'hase kaninchen' },
      { e: '🐑', k: 'schaf weide' },
      { e: '🐐', k: 'ziege bauernhof' },
      { e: '🐄', k: 'kuh weide' },
      { e: '🐖', k: 'schwein glueck' },
      { e: '🐓', k: 'hahn bauernhof' },
      { e: '🐔', k: 'huhn bauernhof' },
      { e: '🦆', k: 'ente vogel' },
      { e: '🦉', k: 'eule nacht' },
      { e: '🦅', k: 'adler vogel' },
      { e: '🐦', k: 'vogel' },
      { e: '🐝', k: 'biene hummel sommer' },
      { e: '🐞', k: 'marienkaefer glueck' },
      { e: '🦋', k: 'schmetterling sommer' },
      { e: '🐾', k: 'pfoten spuren tier' },
      { e: '🦊', k: 'fuchs wald' },
      { e: '🦌', k: 'reh hirsch wald ausritt' },
      { e: '🐿️', k: 'eichhoernchen wald' },
      { e: '🦔', k: 'igel herbst' },
      { e: '🐸', k: 'frosch teich' },
      { e: '🐢', k: 'schildkroete langsam' },
      { e: '🦁', k: 'loewe stark' },
      { e: '🐻', k: 'baer teddy' },
      { e: '🐼', k: 'panda suess' },
      { e: '🐨', k: 'koala suess' },
      { e: '🐧', k: 'pinguin winter' },
      { e: '🐬', k: 'delfin meer' },
      { e: '🥕', k: 'karotte moehre leckerli futter' },
      { e: '🍎', k: 'apfel leckerli futter' },
      { e: '🌾', k: 'heu stroh fuetterung getreide' },
      { e: '🪣', k: 'eimer wasser putzen stall' },
      { e: '🧹', k: 'besen misten stall sauber' },
      { e: '🧲', k: 'hufeisen glueck magnet' },
    ],
  },
  {
    id: 'hands',
    label: 'Gesten & Leute',
    icon: '👍',
    items: [
      { e: '👍', k: 'daumen hoch ja ok gut super' },
      { e: '👎', k: 'daumen runter nein schlecht' },
      { e: '👏', k: 'applaus klatschen bravo' },
      { e: '🙌', k: 'jubel hurra yeah super' },
      { e: '👐', k: 'offene haende' },
      { e: '🤝', k: 'handschlag deal abgemacht team' },
      { e: '🙏', k: 'danke bitte' },
      { e: '🫶', k: 'herz haende liebe danke' },
      { e: '💪', k: 'stark muskel kraft schaffen' },
      { e: '👋', k: 'winken hallo tschuess' },
      { e: '✌️', k: 'peace sieg cool' },
      { e: '🤞', k: 'daumen druecken glueck' },
      { e: '👌', k: 'ok perfekt genau' },
      { e: '🤙', k: 'anrufen chill cool' },
      { e: '☝️', k: 'achtung hinweis eins' },
      { e: '👆', k: 'oben zeigen' },
      { e: '👇', k: 'unten zeigen' },
      { e: '👉', k: 'rechts zeigen' },
      { e: '👈', k: 'links zeigen' },
      { e: '✋', k: 'stopp halt melden' },
      { e: '✍️', k: 'schreiben doku notiz' },
      { e: '🤷', k: 'schulterzucken keine ahnung' },
      { e: '🤦', k: 'facepalm oh nein' },
      { e: '🙋', k: 'melden ich helfe' },
      { e: '👧', k: 'maedchen kind' },
      { e: '👦', k: 'junge kind' },
      { e: '👩', k: 'frau mama mutter' },
      { e: '👨', k: 'mann papa vater' },
      { e: '👨‍👩‍👧', k: 'familie eltern kind' },
      { e: '🏃', k: 'rennen laufen unterwegs' },
      { e: '💃', k: 'tanzen party' },
      { e: '🕺', k: 'tanzen party' },
    ],
  },
  {
    id: 'hearts',
    label: 'Herzen & Party',
    icon: '❤️',
    items: [
      { e: '❤️', k: 'herz rot liebe danke' },
      { e: '🧡', k: 'herz orange' },
      { e: '💛', k: 'herz gelb freundschaft' },
      { e: '💚', k: 'herz gruen gesundheit ok' },
      { e: '💙', k: 'herz blau cloud' },
      { e: '💜', k: 'herz lila violett' },
      { e: '🖤', k: 'herz schwarz' },
      { e: '🤍', k: 'herz weiss' },
      { e: '🤎', k: 'herz braun pferd' },
      { e: '💕', k: 'herzen liebe' },
      { e: '💖', k: 'glitzer herz' },
      { e: '💗', k: 'wachsendes herz' },
      { e: '💓', k: 'schlagendes herz' },
      { e: '💞', k: 'herzen kreis' },
      { e: '💝', k: 'geschenk herz' },
      { e: '💔', k: 'gebrochenes herz traurig' },
      { e: '❤️‍🩹', k: 'gute besserung heilen' },
      { e: '🔥', k: 'feuer mega heiss stark' },
      { e: '✨', k: 'glitzer funkeln magie neu' },
      { e: '⭐', k: 'stern super favorit' },
      { e: '🌟', k: 'leuchtender stern' },
      { e: '💫', k: 'sternschnuppe wow' },
      { e: '💥', k: 'boom knall krass' },
      { e: '💯', k: 'hundert prozent perfekt' },
      { e: '🎉', k: 'party konfetti feiern' },
      { e: '🎊', k: 'konfetti fest' },
      { e: '🎈', k: 'luftballon geburtstag' },
      { e: '🎁', k: 'geschenk geburtstag' },
      { e: '🏆', k: 'pokal gewinner turnier' },
      { e: '🥇', k: 'gold medaille erster platz' },
      { e: '🥈', k: 'silber medaille' },
      { e: '🥉', k: 'bronze medaille' },
      { e: '🏅', k: 'medaille lob' },
      { e: '👑', k: 'krone koenig admin' },
      { e: '💎', k: 'diamant edel' },
    ],
  },
  {
    id: 'food',
    label: 'Essen & Trinken',
    icon: '🍕',
    items: [
      { e: '🥕', k: 'karotte moehre' },
      { e: '🍎', k: 'apfel obst' },
      { e: '🍐', k: 'birne obst' },
      { e: '🍌', k: 'banane obst' },
      { e: '🍓', k: 'erdbeere obst' },
      { e: '🍉', k: 'melone sommer' },
      { e: '🍒', k: 'kirschen' },
      { e: '🥨', k: 'brezel snack' },
      { e: '🥐', k: 'croissant fruehstueck' },
      { e: '🍞', k: 'brot' },
      { e: '🧀', k: 'kaese' },
      { e: '🍕', k: 'pizza essen' },
      { e: '🍔', k: 'burger essen' },
      { e: '🍟', k: 'pommes snack' },
      { e: '🌭', k: 'hotdog wurst ponyfest' },
      { e: '🥪', k: 'sandwich brot' },
      { e: '🥗', k: 'salat gesund' },
      { e: '🍝', k: 'nudeln pasta' },
      { e: '🍰', k: 'kuchen torte kaffee ponyfest' },
      { e: '🎂', k: 'geburtstagstorte kuchen' },
      { e: '🧁', k: 'muffin cupcake kuchen' },
      { e: '🍪', k: 'keks plätzchen' },
      { e: '🍫', k: 'schokolade suess' },
      { e: '🍦', k: 'eis sommer' },
      { e: '☕', k: 'kaffee pause morgen' },
      { e: '🍵', k: 'tee warm' },
      { e: '🧃', k: 'saft trinken kinder' },
      { e: '🥤', k: 'getraenk cola limo' },
      { e: '🍺', k: 'bier feierabend' },
      { e: '🥂', k: 'anstossen sekt feiern' },
    ],
  },
  {
    id: 'nature',
    label: 'Natur & Wetter',
    icon: '☀️',
    items: [
      { e: '☀️', k: 'sonne wetter schoen' },
      { e: '🌤️', k: 'sonne wolke wetter' },
      { e: '⛅', k: 'bewoelkt wetter' },
      { e: '🌧️', k: 'regen wetter nass' },
      { e: '⛈️', k: 'gewitter sturm blitz' },
      { e: '🌩️', k: 'blitz gewitter' },
      { e: '❄️', k: 'schnee winter kalt' },
      { e: '⛄', k: 'schneemann winter' },
      { e: '💨', k: 'wind sturm schnell' },
      { e: '🌈', k: 'regenbogen bunt' },
      { e: '🌙', k: 'mond nacht abend' },
      { e: '🌸', k: 'blume fruehling rosa' },
      { e: '🌻', k: 'sonnenblume sommer' },
      { e: '🌹', k: 'rose blume' },
      { e: '💐', k: 'blumenstrauss danke gute besserung' },
      { e: '🍀', k: 'kleeblatt glueck' },
      { e: '🌿', k: 'blatt natur weide' },
      { e: '🌳', k: 'baum wald ausritt' },
      { e: '🌲', k: 'tanne wald winter' },
      { e: '🍂', k: 'herbst blatt' },
      { e: '💧', k: 'wasser tropfen traenke' },
      { e: '🌊', k: 'welle meer urlaub' },
      { e: '🏡', k: 'haus hof stall' },
      { e: '⛺', k: 'zelt lager event' },
    ],
  },
  {
    id: 'activities',
    label: 'Aktivitäten & Sport',
    icon: '🎪',
    items: [
      { e: '🏇', k: 'reiten pferd sport' },
      { e: '🎪', k: 'zelt ponyfest fest' },
      { e: '🎵', k: 'musik lied' },
      { e: '🎶', k: 'musik noten' },
      { e: '🎸', k: 'gitarre musik' },
      { e: '🎤', k: 'mikrofon singen ansage' },
      { e: '📸', k: 'kamera foto bild' },
      { e: '🎬', k: 'video film' },
      { e: '🎨', k: 'malen kreativ basteln' },
      { e: '🎮', k: 'spielen gaming' },
      { e: '⚽', k: 'fussball sport' },
      { e: '🚲', k: 'fahrrad fahren' },
      { e: '🚗', k: 'auto fahren abholen' },
      { e: '🚜', k: 'traktor hof stall' },
      { e: '✈️', k: 'flugzeug urlaub reise' },
      { e: '🏖️', k: 'strand urlaub ferien' },
      { e: '🏕️', k: 'camping natur' },
      { e: '📚', k: 'buecher schule lernen' },
    ],
  },
  {
    id: 'symbols',
    label: 'Symbole & Cloud',
    icon: '✅',
    items: [
      { e: '✅', k: 'haken ok erledigt ja fertig' },
      { e: '❌', k: 'kreuz nein falsch ausfall' },
      { e: '⚠️', k: 'achtung warnung vorfall wichtig' },
      { e: '🚫', k: 'verboten abwesend gesperrt' },
      { e: '❓', k: 'frage fragezeichen' },
      { e: '❗', k: 'ausrufezeichen wichtig' },
      { e: 'ℹ️', k: 'info hinweis' },
      { e: '📌', k: 'pin angepinnt merken' },
      { e: '📎', k: 'klammer anhang datei' },
      { e: '📅', k: 'kalender termin datum' },
      { e: '⏰', k: 'wecker uhrzeit zeit' },
      { e: '🔔', k: 'glocke benachrichtigung' },
      { e: '📣', k: 'megafon ankuendigung info' },
      { e: '💬', k: 'chat nachricht' },
      { e: '📧', k: 'mail email brief' },
      { e: '📁', k: 'ordner datei' },
      { e: '📄', k: 'dokument doku pdf' },
      { e: '📱', k: 'handy smartphone app' },
      { e: '💻', k: 'laptop pc computer' },
      { e: '🔒', k: 'schloss sicher' },
      { e: '🔑', k: 'schluessel stall zugang' },
      { e: '🛠️', k: 'werkzeug reparatur arbeit' },
      { e: '💡', k: 'idee tipp lampe' },
      { e: '🎯', k: 'ziel genau treffer' },
      { e: '🚀', k: 'rakete start los' },
      { e: '💶', k: 'euro geld finanzen kasse' },
      { e: '🔄', k: 'vertretung tauschen wiederholen' },
    ],
  },
];

export function EmojiPickerPopover({
  onSelect,
  onClose,
  onSwitchToGif,
  onDeleteBackward,
  variant = 'floating',
}: {
  onSelect: (emoji: string) => void;
  onClose: () => void;
  onSwitchToGif?: () => void;
  onDeleteBackward?: () => void;
  variant?: 'floating' | 'docked';
}) {
  const isDocked = variant === 'docked';
  const [groupId, setGroupId] = useState<string>('smileys');
  const [query, setQuery] = useState<string>('');
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_EMOJIS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setRecent(parsed.slice(0, 24));
      }
    } catch {
      // ignore
    }
  }, []);

  const handlePick = (emoji: string) => {
    setRecent((prev) => {
      const next = [emoji, ...prev.filter((x) => x !== emoji)].slice(0, 24);
      try {
        window.localStorage.setItem(RECENT_EMOJIS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    onSelect(emoji);
  };

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const seen = new Set<string>();
    const out: EmojiEntry[] = [];
    for (const grp of EMOJI_GROUPS) {
      for (const item of grp.items) {
        if (seen.has(item.e)) continue;
        if (item.e.includes(q) || item.k.toLowerCase().includes(q) || grp.label.toLowerCase().includes(q)) {
          seen.add(item.e);
          out.push(item);
        }
      }
    }
    return out;
  }, [query]);

  const activeGroup = EMOJI_GROUPS.find((g) => g.id === groupId) || EMOJI_GROUPS[0];

  return (
    <>
      {!isDocked && (
        <div className="fixed inset-0 z-40 bg-black/45 sm:bg-transparent" onClick={onClose} />
      )}
      <div
        data-no-page-swipe="true"
        className={
          isDocked
            ? 'w-full h-[min(320px,42dvh)] min-h-[245px] bg-[#E8E9EC] dark:bg-[#1E2126] border-t border-[#C4C4C4] dark:border-[#363B44] overflow-hidden flex flex-col shrink-0 select-none'
            : 'fixed inset-x-0 bottom-0 sm:inset-x-auto sm:absolute sm:bottom-14 sm:right-0 w-full sm:w-[370px] rounded-t-3xl sm:rounded-2xl bg-[#EDEDED] dark:bg-[#23262C] border-t-2 sm:border border-[#A8A8A8] dark:border-[#444A54] shadow-2xl overflow-hidden z-50 pb-safe flex flex-col max-h-[68dvh] sm:max-h-[430px]'
        }
      >
        {/* Discord-Style Top Bar: Griffleiste (mobil) + Emojis | GIFs Tabs + Close */}
        <div
          className={`bg-[#E0E0E0] dark:bg-[#1B1E23] border-b border-[#C4C4C4] dark:border-[#363B44] shrink-0 ${
            isDocked ? 'px-2.5 pt-1.5 pb-1.5 space-y-1.5' : 'px-3 pt-2.5 pb-2 space-y-2'
          }`}
        >
          {isDocked && (
            <div className="flex justify-center">
              <span className="h-1 w-9 rounded-full bg-black/20 dark:bg-white/20" />
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <div
              className={`rounded-xl bg-[#CCCCCC] dark:bg-[#2A2E36] p-0.5 ${
                isDocked && onSwitchToGif ? 'flex-1 grid grid-cols-2 gap-0.5' : 'inline-flex'
              }`}
            >
              <button
                type="button"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-lg text-xs font-extrabold bg-[#1473e6] text-white shadow-sm"
              >
                <DiscordEmoji emoji="😀" className="h-4 w-4" />
                <span>{isDocked ? 'Emojis' : 'Discord Emojis'}</span>
              </button>
              {onSwitchToGif && (
                <button
                  type="button"
                  onClick={onSwitchToGif}
                  className="inline-flex items-center justify-center px-3 py-1 rounded-lg text-xs font-extrabold text-[#333333] dark:text-[#CBD5E1] hover:bg-black/5 dark:hover:bg-white/10"
                >
                  GIFs
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 shrink-0"
              aria-label="Emoji-Auswahl schließen"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Live-Suche */}
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[#666666] dark:text-[#9CA3AF] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Emoji suchen (z. B. pony, lachen, danke, herz)..."
              className="w-full rounded-xl border border-[#B8B8B8] dark:border-[#444A54] bg-white dark:bg-[#282C34] pl-8 pr-8 py-1.5 text-xs outline-none focus:border-[#1473e6]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-black/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Emoji-Gitter */}
        <div className={isDocked ? "flex-1 min-h-0 overflow-y-auto p-2 space-y-2" : "flex-1 overflow-y-auto p-2.5 space-y-3"}>
          {query.trim() ? (
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#5A5A5A] dark:text-[#9CA3AF] px-1 mb-1.5">
                Suchergebnisse ({searchResults.length})
              </div>
              {searchResults.length === 0 ? (
                <div className="py-8 text-center text-xs opacity-70">
                  Kein Emoji fuer „{query}“ gefunden.
                </div>
              ) : (
                <div className={isDocked ? "grid grid-cols-8 gap-0.5" : "grid grid-cols-7 sm:grid-cols-8 gap-1"}>
                  {searchResults.map((item) => (
                    <button
                      key={item.e}
                      type="button"
                      onClick={() => handlePick(item.e)}
                      title={item.k}
                      className={isDocked ? "h-10 rounded-xl hover:bg-[#D4D4D4] dark:hover:bg-[#353A44] active:scale-90 flex items-center justify-center transition" : "h-11 sm:h-10 rounded-xl hover:bg-[#D4D4D4] dark:hover:bg-[#353A44] active:scale-90 flex items-center justify-center transition"}
                    >
                      <DiscordEmoji emoji={item.e} className="h-7 w-7 sm:h-6 sm:w-6" title={item.k} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {groupId === 'recent' ? (
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#5A5A5A] dark:text-[#9CA3AF] px-1 mb-1.5">
                    Zuletzt verwendet
                  </div>
                  {recent.length === 0 ? (
                    <div className="py-8 text-center text-xs opacity-70">
                      Noch keine Emojis verwendet — tippe unten auf eine Kategorie!
                    </div>
                  ) : (
                    <div className={isDocked ? "grid grid-cols-8 gap-0.5" : "grid grid-cols-7 sm:grid-cols-8 gap-1"}>
                      {recent.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => handlePick(emoji)}
                          className={isDocked ? "h-10 rounded-xl hover:bg-[#D4D4D4] dark:hover:bg-[#353A44] active:scale-90 flex items-center justify-center transition" : "h-11 sm:h-10 rounded-xl hover:bg-[#D4D4D4] dark:hover:bg-[#353A44] active:scale-90 flex items-center justify-center transition"}
                        >
                          <DiscordEmoji emoji={emoji} className="h-7 w-7 sm:h-6 sm:w-6" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  {recent.length > 0 && groupId === 'smileys' && (
                    <div className="mb-3">
                      <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#5A5A5A] dark:text-[#9CA3AF] px-1 mb-1">
                        Zuletzt genutzt
                      </div>
                      <div className={isDocked ? "grid grid-cols-8 gap-0.5" : "grid grid-cols-7 sm:grid-cols-8 gap-1"}>
                        {recent.slice(0, 8).map((emoji) => (
                          <button
                            key={`rec_${emoji}`}
                            type="button"
                            onClick={() => handlePick(emoji)}
                            className={isDocked ? "h-10 rounded-xl hover:bg-[#D4D4D4] dark:hover:bg-[#353A44] active:scale-90 flex items-center justify-center transition" : "h-11 sm:h-10 rounded-xl hover:bg-[#D4D4D4] dark:hover:bg-[#353A44] active:scale-90 flex items-center justify-center transition"}
                          >
                            <DiscordEmoji emoji={emoji} className="h-7 w-7 sm:h-6 sm:w-6" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#5A5A5A] dark:text-[#9CA3AF] px-1 mb-1.5">
                    {activeGroup.label}
                  </div>
                  <div className={isDocked ? "grid grid-cols-8 gap-0.5" : "grid grid-cols-7 sm:grid-cols-8 gap-1"}>
                    {activeGroup.items.map((item, idx) => (
                      <button
                        key={`${item.e}_${idx}`}
                        type="button"
                        onClick={() => handlePick(item.e)}
                        title={item.k}
                        className={isDocked ? "h-10 rounded-xl hover:bg-[#D4D4D4] dark:hover:bg-[#353A44] active:scale-90 flex items-center justify-center transition" : "h-11 sm:h-10 rounded-xl hover:bg-[#D4D4D4] dark:hover:bg-[#353A44] active:scale-90 flex items-center justify-center transition"}
                      >
                        <DiscordEmoji emoji={item.e} className="h-7 w-7 sm:h-6 sm:w-6" title={item.k} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Untere Discord-Kategorie-Leiste */}
        {!query.trim() && (
          <div className="flex items-center justify-between px-1.5 py-1.5 bg-[#DFDFDF] dark:bg-[#1B1E23] border-t border-[#C4C4C4] dark:border-[#363B44] overflow-x-auto no-scrollbar shrink-0">
            <button
              type="button"
              onClick={() => setGroupId('recent')}
              title="Zuletzt verwendet"
              className={`h-9 min-w-[36px] px-1.5 rounded-lg flex items-center justify-center transition ${
                groupId === 'recent'
                  ? 'bg-[#1473e6] text-white'
                  : 'text-[#555555] dark:text-[#A3ABB5] hover:bg-black/10 dark:hover:bg-white/10'
              }`}
            >
              <Clock className="h-4 w-4" />
            </button>
            {EMOJI_GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGroupId(g.id)}
                title={g.label}
                className={`h-9 min-w-[36px] px-1.5 rounded-lg flex items-center justify-center transition ${
                  g.id === groupId
                    ? 'bg-[#1473e6] text-white shadow-sm'
                    : 'hover:bg-black/10 dark:hover:bg-white/10'
                }`}
              >
                <DiscordEmoji emoji={g.icon} className="h-5 w-5" title={g.label} />
              </button>
            ))}
            {onDeleteBackward && (
              <button
                type="button"
                onClick={onDeleteBackward}
                title="Letztes Zeichen / Emoji löschen"
                aria-label="Löschen"
                className="h-9 min-w-[38px] px-1.5 ml-0.5 rounded-lg bg-black/8 dark:bg-white/10 hover:bg-rose-500/20 text-[#333333] dark:text-[#E5E7EB] active:scale-90 flex items-center justify-center shrink-0 transition"
              >
                <Delete className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
