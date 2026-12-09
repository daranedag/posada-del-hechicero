import { z } from "zod";
import { isDate } from "@/lib/events/calendar";
import type { Tournament, TournamentFormat } from "@/lib/types";

export const deckLimit = 50;
export const commanderFormatCode = "commander";
export const eventLimit = 200;
export const deckSources = ["moxfield","manabox","arena","mtgo","plain-text","other"] as const;
export const deckSourceLabels: Record<typeof deckSources[number], string> = {
  moxfield: "Moxfield", manabox: "ManaBox", arena: "MTG Arena", mtgo: "MTGO / MTGTop8", "plain-text": "Texto simple", other: "Otro",
};
export type DeckSource = typeof deckSources[number];
export const eventIntentSchema = z.object({
  eventId: z.string().uuid(),
  date: z.string().refine(isDate, "Fecha inválida."),
  intent: z.enum(["saved", "going"]).nullable(),
});
export type EventIntent = z.infer<typeof eventIntentSchema>;
export type EventChoice = Omit<EventIntent, "intent"> & { intent: "saved" | "going" };
export interface PersonalEvent extends EventIntent {
  title: string; startsAt: string | null; endsAt: string | null; location: string | null;
  status: "available" | "past" | "cancelled" | "unavailable"; attended: boolean; tournamentId: string | null;
}
export const deckInputSchema = z.object({
  id: z.string().uuid().nullable(),
  revision: z.number().int().min(0),
  name: z.string().trim().min(1).max(120),
  archetype: z.string().trim().min(1).max(120).regex(/^[^\r\n]+$/),
  formatCode: z.string().min(1).max(30),
  source: z.enum(deckSources),
  deckList: z.string().trim().min(1).max(100000),
});
export type DeckInput = z.infer<typeof deckInputSchema>;
export interface DeckSummary {
  id: string; revision: number; name: string; archetype: string; formatCode: string; source: DeckSource;
  mainCount: number; sideboardCount: number; validationStatus: "unchecked" | "valid" | "invalid";
  validatedAt: string | null; updatedAt: string;
}
export interface PersonalDeck extends DeckSummary {
  deckList: string;
  validation: { errors?: string[]; warnings?: string[] };
}
export interface TournamentResult {
  rank: number; wins: number; losses: number; draws: number; matchPoints: number;
}
export interface PersonalTournament {
  id: string; code: string; name: string; formatCode: string; startsAt: string; deadline: string;
  status: Tournament["status"]; registeredAt: string; archetype: string | null; version: number | null;
  mainCount: number | null; sideboardCount: number | null; result: TournamentResult | null;
  editHref: string | null;
}
export interface PlayerPortal {
  formats: TournamentFormat[];
  events: PersonalEvent[];
  decks: DeckSummary[];
  tournaments: PersonalTournament[];
  stats: PlayerStats;
  progression: Progression;
}
export const portalMutationSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save-deck"), userId: z.string().uuid(), deck: deckInputSchema, validate: z.boolean() }),
  z.object({ action: z.literal("delete-deck"), userId: z.string().uuid(), id: z.string().uuid(), revision: z.number().int().positive() }),
  z.object({ action: z.literal("claim-tournament"), userId: z.string().uuid(), code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{6,12}$/), token: z.string().regex(/^[A-Za-z0-9_-]{16,128}$/) }),
  z.object({ action: z.literal("import-tournament-deck"), userId: z.string().uuid(), tournamentId: z.string().uuid() }),
]);
export type PortalMutation = z.infer<typeof portalMutationSchema>;

export function tournamentEditHref(code: string, status: Tournament["status"], deadline: string, now = Date.now()) {
  return status === "open" && Date.parse(deadline) > now ? `/torneos/${encodeURIComponent(code)}/mi-lista` : null;
}

export interface PlayerStats {
  tournaments: number; wins: number; losses: number; draws: number; matchPoints: number;
  matches: number; winRate: number | null; bestRank: number | null; championships: number; top8: number;
  byFormat: { formatCode: string; tournaments: number; wins: number; losses: number; draws: number; winRate: number | null }[];
}
const winRate = (wins: number, losses: number, draws: number) => wins + losses + draws ? Math.round(wins / (wins + losses + draws) * 1000) / 10 : null;
export function playerStatistics(tournaments: PersonalTournament[]): PlayerStats {
  const results = tournaments.filter(t => t.status === "completed" && t.result !== null);
  const stats = { tournaments: results.length, wins: 0, losses: 0, draws: 0, matchPoints: 0, matches: 0, winRate: null as number | null, bestRank: null as number | null, championships: 0, top8: 0 };
  const formats = new Map<string, PlayerStats["byFormat"][number]>();
  for (const t of results) {
    const r = t.result!;
    stats.wins += r.wins; stats.losses += r.losses; stats.draws += r.draws; stats.matchPoints += r.matchPoints;
    stats.bestRank = stats.bestRank === null ? r.rank : Math.min(stats.bestRank, r.rank);
    if (r.rank === 1) stats.championships++;
    if (r.rank <= 8) stats.top8++;
    const f = formats.get(t.formatCode) ?? { formatCode: t.formatCode, tournaments: 0, wins: 0, losses: 0, draws: 0, winRate: null };
    f.tournaments++; f.wins += r.wins; f.losses += r.losses; f.draws += r.draws; f.winRate = winRate(f.wins, f.losses, f.draws);
    formats.set(t.formatCode, f);
  }
  stats.matches = stats.wins + stats.losses + stats.draws;
  stats.winRate = winRate(stats.wins, stats.losses, stats.draws);
  return { ...stats, byFormat: [...formats.values()].sort((a, b) => b.tournaments - a.tournaments || a.formatCode.localeCompare(b.formatCode)) };
}

export const xpRuleSchema = z.object({
  tournament: z.number().int().min(0).max(1000000), win: z.number().int().min(0).max(1000000),
  draw: z.number().int().min(0).max(1000000), champion: z.number().int().min(0).max(1000000),
  event: z.number().int().min(0).max(1000000),
});
export type XpRules = z.infer<typeof xpRuleSchema>;
export const xpRules: XpRules = { tournament: 100, win: 20, draw: 10, champion: 50, event: 50 };
export const levels = [
  { name: "Aprendiz", xp: 0 }, { name: "Aventurero", xp: 200 }, { name: "Conjurador", xp: 500 },
  { name: "Hechicero", xp: 1000 }, { name: "Archimago", xp: 2000 }, { name: "Leyenda de la Posada", xp: 4000 },
] as const;
export interface Achievement { id: string; title: string; description: string; unlocked: boolean; progress: number; target: number }
export interface Progression { xp: number; level: string; nextLevel: string | null; levelFloor: number; nextThreshold: number | null; verifiedEvents: number; achievements: Achievement[]; rules: XpRules }

export function playerProgression(stats: PlayerStats, events: PersonalEvent[], rules: XpRules = xpRules): Progression {
  const verifiedEvents = events.filter(e => e.attended && !e.tournamentId && e.status === "past").length;
  const xp = stats.tournaments * rules.tournament + stats.wins * rules.win + stats.draws * rules.draw + stats.championships * rules.champion + verifiedEvents * rules.event;
  const index = levels.reduce((i, level, j) => xp >= level.xp ? j : i, 0);
  const milestone = (id: string, title: string, description: string, progress: number, target: number): Achievement => ({ id, title, description, progress: Math.min(progress, target), target, unlocked: progress >= target });
  return {
    xp, rules, level: levels[index].name, nextLevel: levels[index + 1]?.name ?? null,
    levelFloor: levels[index].xp, nextThreshold: levels[index + 1]?.xp ?? null, verifiedEvents,
    achievements: [
      milestone("first-tournament", "Primer conjuro", "Completa tu primer torneo con resultados registrados.", stats.tournaments, 1),
      milestone("champion", "Campeón de la Posada", "Consigue el primer puesto en un torneo.", stats.championships, 1),
      milestone("five-top8", "Maestro de estrategia", "Alcanza el Top 8 en cinco torneos.", stats.top8, 5),
      milestone("ten-tournaments", "Duelista del gremio", "Completa diez torneos.", stats.tournaments, 10),
      milestone("first-event", "Aventurero de la Posada", "Asiste a una actividad verificada por la tienda.", verifiedEvents, 1),
      milestone("ten-events", "Visitante frecuente", "Asiste a diez actividades verificadas.", verifiedEvents, 10),
      milestone("twenty-five", "Guardián del gremio", "Acumula 25 participaciones verificadas entre torneos y actividades.", stats.tournaments + verifiedEvents, 25),
    ],
  };
}
