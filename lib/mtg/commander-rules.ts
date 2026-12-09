import { findCardByName, normalizeCardName } from "./card-name.ts";
import type { ParsedDeck } from "./deck-parser.ts";
import type { ScryfallCard } from "./scryfall.ts";

const frontFace = (card: ScryfallCard) => card.card_faces?.[0] ?? card;
const typeLine = (card: ScryfallCard) => frontFace(card).type_line ?? card.type_line;
const oracleText = (card: ScryfallCard) => frontFace(card).oracle_text ?? card.oracle_text ?? "";
const cardName = (card: ScryfallCard) => frontFace(card).name;

function canBeCommander(card: ScryfallCard) {
  const face = frontFace(card);
  const type = typeLine(card);
  return /\bLegendary\b/i.test(type) && (
    /\bCreature\b/i.test(type) ||
    (/\b(?:Vehicle|Spacecraft)\b/i.test(type) && !!face.power && !!face.toughness)
  ) || /\bcan be your commander\b/i.test(oracleText(card));
}

function hasKeyword(card: ScryfallCard, keyword: string) {
  return card.keywords?.includes(keyword) ||
    oracleText(card).split("\n").some(line => line.trim() === keyword || line.startsWith(keyword + " ("));
}

function partnerName(card: ScryfallCard) {
  return oracleText(card).match(/^Partner with ([^(\n]+?)(?:\s*\(|$)/m)?.[1].trim();
}

function isDoctor(card: ScryfallCard) {
  const type = typeLine(card);
  return canBeCommander(card) && /\bCreature\b/.test(type) && /[—-]\s*Time Lord Doctor\s*$/.test(type);
}

function canShareCommandZone(first: ScryfallCard, second: ScryfallCard) {
  const bothEligible = canBeCommander(first) && canBeCommander(second);
  const firstPartner = partnerName(first);
  const secondPartner = partnerName(second);
  if (bothEligible && firstPartner && secondPartner &&
      normalizeCardName(firstPartner) === normalizeCardName(cardName(second)) &&
      normalizeCardName(secondPartner) === normalizeCardName(cardName(first))) return true;
  if (bothEligible && !firstPartner && !secondPartner && hasKeyword(first, "Partner") && hasKeyword(second, "Partner")) return true;
  if (bothEligible && hasKeyword(first, "Friends forever") && hasKeyword(second, "Friends forever")) return true;

  const allowsBackground = (card: ScryfallCard, background: ScryfallCard) =>
    canBeCommander(card) && hasKeyword(card, "Choose a Background") && /\bLegendary Enchantment\b.*\bBackground\b/.test(typeLine(background));
  if (allowsBackground(first, second) || allowsBackground(second, first)) return true;
  return bothEligible && ((hasKeyword(first, "Doctor's companion") && isDoctor(second)) ||
    (hasKeyword(second, "Doctor's companion") && isDoctor(first)));
}

export function commanderRuleErrors(parsed: ParsedDeck, cards: Map<string, ScryfallCard>) {
  const errors: string[] = [];
  if (parsed.mainCount !== 100) {
    errors.push(`Commander requiere exactamente 100 cartas, incluyendo el/los comandantes. Tienes ${parsed.mainCount}.`);
  }

  const entries = parsed.cards.filter(card => card.board === "commander");
  if (!entries.length || entries.length > 2 || entries.some(card => card.quantity !== 1)) {
    errors.push("Indica uno o dos comandantes, con una copia de cada uno, en la sección Commander.");
    return errors;
  }

  const commanders = entries.map(card => findCardByName(cards, card.name));
  // Missing/invalid names are already reported by the common validator.
  if (commanders.some(card => !card)) return errors;
  const [first, second] = commanders as ScryfallCard[];
  if (second) {
    if (!canShareCommandZone(first, second)) {
      errors.push(`${first.name} y ${second.name} no forman una pareja de comandantes admitida.`);
    }
  } else if (!canBeCommander(first)) {
    errors.push(`${first.name} no puede ser tu comandante.`);
  }

  // These cards choose or modify colors during deck construction. Do not
  // claim legality when this requires a choice the editor does not yet store.
  const special = commanders.find(card => card && (
    /\bRulebreaker\b/i.test(oracleText(card)) ||
    /as .* (?:enters|is in) the command zone.*choose a color/i.test(oracleText(card)) ||
    ["The Prismatic Piper", "Faceless One"].includes(cardName(card))
  ));
  if (special) {
    errors.push(`${special.name} utiliza una excepción de identidad de color que requiere revisión manual. Puedes guardar el mazo como borrador.`);
    return errors;
  }
  if (commanders.some(card => !card?.color_identity)) {
    errors.push("No pudimos determinar la identidad de color de todos los comandantes.");
    return errors;
  }
  const identity = new Set(commanders.flatMap(card => card?.color_identity ?? []));
  for (const entry of parsed.cards) {
    const card = findCardByName(cards, entry.name);
    if (!card || entry.board === "commander") continue;
    if (!card.color_identity) {
      errors.push(`No pudimos determinar la identidad de color de ${card.name}.`);
    } else if (card.color_identity.some(color => !identity.has(color))) {
      errors.push(`${card.name} está fuera de la identidad de color de tu comandante.`);
    }
  }
  return errors;
}
