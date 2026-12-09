import { normalizeCardName } from "./card-name.ts";

export type DeckBoard = "main" | "sideboard" | "commander";

export interface ParsedDeckCard {
  board: DeckBoard;
  quantity: number;
  name: string;
}

export interface ParsedDeckLine {
  lineNumber: number;
  name: string;
}

export interface ParsedDeck {
  cards: ParsedDeckCard[];
  cardLines: ParsedDeckLine[];
  invalidLines: Array<{ lineNumber: number; text: string }>;
  mainCount: number;
  sideboardCount: number;
}

const sideboardHeaders = /^(sideboard|side board|side|companion|companions|banquillo|reserva|acompa(?:n|ñ)ante)$/i;
const mainHeaders = /^(deck|mainboard|main board|main deck|maindeck|main|mazo|mazo principal|principal)$/i;
const commanderHeaders = /^(commanders?|comandantes?|command zone|zona de mando)(\s*\(\d+\))?$/i;
const commanderMarker = /\s+(?:\*CMDR\*|\[Commander\])\s*$/i;
const categoryHeader = /^(creatures?|lands?|spells?|instants?|sorceries|enchantments?|artifacts?|planeswalkers?|battles?|other)(\s*\(\d+\))?:?$/i;

function cleanCardName(rawName: string) {
  return rawName
    .replace(/\s+\([A-Z0-9]{2,8}\)\s+[A-Za-z0-9-]+(?:\s+\*[^*]+\*)?\s*$/i, "")
    .replace(/\s+\[[A-Z0-9]{2,8}\](?:\s+[A-Za-z0-9-]+)?\s*$/i, "")
    .replace(/\s+\*[^*]+\*\s*$/, "")
    .trim();
}

export function parseDeckList(raw: string, commander = false): ParsedDeck {
  let currentBoard: DeckBoard = "main";
  let commanderSectionHasCards = false;
  const aggregated = new Map<string, ParsedDeckCard>();
  const cardLines: ParsedDeckLine[] = [];
  const invalidLines: ParsedDeck["invalidLines"] = [];
  const lines = raw.replace(/^\uFEFF/, "").split(/\r?\n/);

  for (const [lineIndex, originalLine] of lines.entries()) {
    let line = originalLine.trim();
    const header = line.replace(/^\/\/\s*/, "").replace(/:$/, "").trim();
    const sectionHeader = header.replace(/\s*\(\d+\)$/, "");
    if (commanderHeaders.test(header)) {
      if (commander) {
        currentBoard = "commander";
        commanderSectionHasCards = false;
      }
      else invalidLines.push({ lineNumber: lineIndex + 1, text: originalLine.trim() });
      continue;
    }
    if (commander && sideboardHeaders.test(sectionHeader)) {
      currentBoard = "sideboard";
      continue;
    }
    if (commander && mainHeaders.test(sectionHeader)) {
      currentBoard = "main";
      continue;
    }
    if (commander && categoryHeader.test(header)) {
      if (currentBoard === "commander") currentBoard = "main";
      continue;
    }
    if (commander && !line && currentBoard === "commander" && commanderSectionHasCards) {
      currentBoard = "main";
    }
    if (!line || line.startsWith("#") || line.startsWith("// ")) continue;

    if (sideboardHeaders.test(line.replace(/:$/, ""))) {
      currentBoard = "sideboard";
      continue;
    }
    if (mainHeaders.test(line.replace(/:$/, ""))) {
      currentBoard = "main";
      continue;
    }
    if (categoryHeader.test(line)) continue;

    if (/^(SB|SIDEBOARD|BANQUILLO|RESERVA):\s*/i.test(line)) {
      currentBoard = "sideboard";
      line = line.replace(/^(SB|SIDEBOARD|BANQUILLO|RESERVA):\s*/i, "");
    }

    const match = line.match(/^(\d{1,3})\s*[xX]?\s+(.+)$/);
    if (!match) {
      invalidLines.push({ lineNumber: lineIndex + 1, text: originalLine.trim() });
      continue;
    }

    const quantity = Number(match[1]);
    const markedCommander = commanderMarker.test(match[2]);
    if (markedCommander && !commander) {
      invalidLines.push({ lineNumber: lineIndex + 1, text: originalLine.trim() });
      continue;
    }
    const board = markedCommander ? "commander" : currentBoard;
    const name = cleanCardName(match[2].replace(commanderMarker, ""));
    if (!name || quantity < 1 || quantity > 999) {
      invalidLines.push({ lineNumber: lineIndex + 1, text: originalLine.trim() });
      continue;
    }

    cardLines.push({ lineNumber: lineIndex + 1, name });
    if (currentBoard === "commander") commanderSectionHasCards = true;
    const key = `${board}:${normalizeCardName(name)}`;
    const previous = aggregated.get(key);
    if (previous) previous.quantity += quantity;
    else aggregated.set(key, { board, quantity, name });
  }

  const cards = [...aggregated.values()];
  return {
    cards,
    cardLines,
    invalidLines,
    // Commander(s) count toward the 100-card deck, but not the sideboard.
    mainCount: cards.filter((card) => card.board !== "sideboard").reduce((sum, card) => sum + card.quantity, 0),
    sideboardCount: cards.filter((card) => card.board === "sideboard").reduce((sum, card) => sum + card.quantity, 0),
  };
}
