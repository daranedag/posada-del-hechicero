import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { queryDatabase, withDatabaseTransaction } from "@/lib/db/server";
import { parseDeckList } from "@/lib/mtg/deck-parser";
import { validateDeckList } from "@/lib/mtg/deck-validator";
import type { CustomerIdentity } from "@/lib/auth/customer";
import type { TournamentFormat } from "@/lib/types";
import {
  commanderFormatCode, deckLimit, playerProgression, playerStatistics, tournamentEditHref, xpRuleSchema,
  type DeckSummary, type PersonalDeck, type PersonalTournament, type PlayerPortal, type PortalMutation, type XpRules,
} from "@/lib/player-portal";
import { PortalError, readPersonalEvents } from "./portal-events";

const deckColumns = `id,revision,name,archetype,format_code AS "formatCode",source,
  main_count AS "mainCount",sideboard_count AS "sideboardCount",validation_status AS "validationStatus",
  validated_at AS "validatedAt",updated_at AS "updatedAt"`;
const formatColumns = "code,label,scryfall_key,min_main_cards,max_sideboard_cards,max_copies";

export function hashEditToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function formats(client: PoolClient) {
  return (await client.query<TournamentFormat>(`SELECT ${formatColumns} FROM public.pdh_formats WHERE is_active OR code=$1 ORDER BY (code=$1), label`, [commanderFormatCode])).rows;
}
async function summaries(client: PoolClient, userId: string, formatCode?: string) {
  return (await client.query<DeckSummary>(`SELECT ${deckColumns} FROM public.pdh_customer_decks
    WHERE user_id=$1 AND ($2::text IS NULL OR format_code=$2) ORDER BY updated_at DESC,id`, [userId,formatCode ?? null])).rows;
}
export async function readDeckSummaries(userId: string, formatCode: string) {
  return withDatabaseTransaction("admin", client => summaries(client,userId,formatCode));
}
export async function readPersonalDeck(userId: string, deckId: string): Promise<PersonalDeck | null> {
  const { rows } = await queryDatabase("admin", `SELECT ${deckColumns},raw_list AS "deckList",validation_summary AS validation
    FROM public.pdh_customer_decks WHERE user_id=$1 AND id=$2`, [userId,deckId]);
  return (rows[0] as unknown as PersonalDeck | undefined) ?? null;
}

type ResultRow = Omit<PersonalTournament, "result" | "editHref"> & {
  rank: number | null; wins: number | null; losses: number | null; draws: number | null; matchPoints: number | null;
};
async function tournaments(client: PoolClient, userId: string): Promise<PersonalTournament[]> {
  const { rows } = await client.query<ResultRow>(`
    SELECT t.id,t.code,t.name,t.format_code AS "formatCode",t.starts_at AS "startsAt",t.submission_deadline AS deadline,t.status,
      p.created_at AS "registeredAt",d.archetype,d.version_number AS version,d.main_count AS "mainCount",d.sideboard_count AS "sideboardCount",
      s.rank,s.wins,s.losses,s.draws,s.match_points AS "matchPoints"
    FROM public.pdh_players p JOIN public.pdh_tournaments t ON t.id=p.tournament_id
    LEFT JOIN public.pdh_deck_submissions d ON d.player_id=p.id AND d.is_current
    LEFT JOIN public.pdh_standings s ON s.player_id=p.id AND s.tournament_id=t.id AND t.status='completed'
    WHERE p.user_id=$1 ORDER BY t.starts_at DESC,t.id`, [userId]);
  return rows.map(({rank,wins,losses,draws,matchPoints,...row}) => ({
    ...row, result: rank !== null ? {rank,wins:wins ?? 0,losses:losses ?? 0,draws:draws ?? 0,matchPoints:matchPoints ?? 0} : null,
    editHref: row.version !== null ? tournamentEditHref(row.code,row.status,row.deadline) : null,
  }));
}

async function xpConfig(client: PoolClient): Promise<XpRules> {
  const { rows: [row] } = await client.query("SELECT tournament,win,draw,champion,event FROM public.pdh_xp_rules WHERE singleton=true");
  return xpRuleSchema.parse(row);
}
export function readXpRules() { return withDatabaseTransaction("admin", xpConfig); }
export function saveXpRules(rules: XpRules) {
  const r = xpRuleSchema.parse(rules);
  return queryDatabase("admin", "UPDATE public.pdh_xp_rules SET tournament=$1,win=$2,draw=$3,champion=$4,event=$5 WHERE singleton=true",
    [r.tournament,r.win,r.draw,r.champion,r.event]);
}

export async function readPlayerPortal(userId: string): Promise<PlayerPortal> {
  return withDatabaseTransaction("admin", async client => {
    const eventList = await readPersonalEvents(client,userId);
    const tournamentList = await tournaments(client,userId);
    const stats = playerStatistics(tournamentList);
    return { events: eventList, tournaments: tournamentList, decks: await summaries(client,userId), formats: await formats(client),
      stats, progression: playerProgression(stats,eventList,await xpConfig(client)) };
  });
}

async function assertDeckCapacity(client: PoolClient, userId: string) {
  const { rows: [row] } = await client.query("SELECT count(*)::int AS total FROM public.pdh_customer_decks WHERE user_id=$1", [userId]);
  if (row.total >= deckLimit) throw new PortalError(`Puedes guardar hasta ${deckLimit} mazos.`);
}

export async function mutatePlayerPortal(identity: CustomerIdentity, mutation: PortalMutation): Promise<{deck?:PersonalDeck;deckId?:string}> {
  if (mutation.userId !== identity.id) throw new PortalError("Tu sesión cambió.",403);
  const userId = identity.id;
  if (mutation.action === "save-deck") {
    const input = mutation.deck;
    // Check ownership before invoking the external validator.
    if (input.id && !await readPersonalDeck(userId,input.id)) throw new PortalError("Mazo no encontrado.",404);
    if (!input.id && input.revision !== 0) throw new PortalError("La revisión del mazo no es válida.");
    const { rows: [format] } = await queryDatabase("admin", `SELECT ${formatColumns} FROM public.pdh_formats WHERE code=$1 AND (is_active OR code=$2)`, [input.formatCode,commanderFormatCode]);
    if (!format) throw new PortalError("Selecciona un formato activo.",400);
    const parsed = parseDeckList(input.deckList,input.formatCode===commanderFormatCode);
    const validation = mutation.validate ? await validateDeckList(input.deckList,format as unknown as TournamentFormat).catch(() => {
      throw new PortalError("No pudimos consultar Scryfall. Guarda como borrador o vuelve a intentar.",503);
    }) : null;
    const summary = validation ? {errors:validation.errors,warnings:validation.warnings} : {};
    const status = validation ? validation.valid ? "valid" : "invalid" : "unchecked";
    return withDatabaseTransaction("admin", async client => {
      await client.query("SELECT id FROM public.pdh_users WHERE id=$1 FOR UPDATE",[userId]);
      const values = [userId,input.formatCode,input.name,input.archetype,input.source,input.deckList,
        parsed.mainCount,parsed.sideboardCount,status,JSON.stringify(summary)];
      let id: string;
      if (!input.id) {
        await assertDeckCapacity(client,userId);
        const { rows: [row] } = await client.query(`INSERT INTO public.pdh_customer_decks
          (user_id,format_code,name,archetype,source,raw_list,main_count,sideboard_count,validation_status,validation_summary,validated_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,CASE WHEN $9='unchecked' THEN NULL ELSE now() END) RETURNING id`,values);
        id = row.id;
      } else {
        const { rows: [row] } = await client.query(`UPDATE public.pdh_customer_decks SET format_code=$2,name=$3,archetype=$4,source=$5,raw_list=$6,
          main_count=$7,sideboard_count=$8,validation_status=$9,validation_summary=$10::jsonb,
          validated_at=CASE WHEN $9='unchecked' THEN NULL ELSE now() END,revision=revision+1
          WHERE user_id=$1 AND id=$11 AND revision=$12 RETURNING id`,[...values,input.id,input.revision]);
        if (!row) throw new PortalError("El mazo cambió. Abre la versión actual antes de sobrescribirla.");
        id = row.id;
      }
      const { rows: [deck] } = await client.query<PersonalDeck>(`SELECT ${deckColumns},raw_list AS "deckList",validation_summary AS validation FROM public.pdh_customer_decks WHERE id=$1 AND user_id=$2`,[id,userId]);
      return { deck };
    });
  }
  if (mutation.action === "delete-deck") {
    const result = await queryDatabase("admin","DELETE FROM public.pdh_customer_decks WHERE user_id=$1 AND id=$2 AND revision=$3",[userId,mutation.id,mutation.revision]);
    if (!result.rowCount) throw new PortalError("El mazo ya no existe o cambió. Actualiza la lista.");
    return {};
  }
  if (mutation.action === "claim-tournament") {
    return withDatabaseTransaction("admin", async client => {
      const { rows: [t] } = await client.query("SELECT id,status,submission_deadline FROM public.pdh_tournaments WHERE code=$1 FOR UPDATE",[mutation.code]);
      if (!t || t.status !== "open" || Date.parse(t.submission_deadline) <= Date.now()) throw new PortalError("Solo se vinculan inscripciones de torneos con recepción de listas abierta.");
      const { rows: [player] } = await client.query("SELECT id,user_id FROM public.pdh_players WHERE tournament_id=$1 AND token_hash=$2 FOR UPDATE",[t.id,hashEditToken(mutation.token)]);
      if (!player || (player.user_id && player.user_id !== userId)) throw new PortalError("El enlace no es válido o no pertenece a tu cuenta.",403);
      const submission=await client.query("SELECT 1 FROM public.pdh_deck_submissions WHERE player_id=$1 AND is_current",[player.id]);
      if(!submission.rowCount)throw new PortalError("Esta inscripción todavía no tiene una lista vigente.");
      const { rows: [existing] } = await client.query("SELECT id FROM public.pdh_players WHERE tournament_id=$1 AND user_id=$2",[t.id,userId]);
      if (existing && existing.id !== player.id) throw new PortalError("Tu cuenta ya tiene una inscripción en ese torneo.");
      // Replace the bearer credential on claim: the stable account link now
      // provides editing. Do not leave a second, transferable credential.
      await client.query("UPDATE public.pdh_players SET user_id=$1,email=$2,token_hash=$4 WHERE id=$3",
        [userId,identity.email,player.id,hashEditToken(randomBytes(24).toString("base64url"))]);
      return {};
    });
  }
  // Import the actual last submission of an owned tournament. The original
  // tournament snapshot is not modified and legality is not assumed today.
  return withDatabaseTransaction("admin", async client => {
    await client.query("SELECT id FROM public.pdh_users WHERE id=$1 FOR UPDATE",[userId]);
    await assertDeckCapacity(client,userId);
    const { rows: [row] } = await client.query(`
      SELECT d.raw_list,d.source,d.archetype,d.main_count,d.sideboard_count,t.name,t.format_code
      FROM public.pdh_players p JOIN public.pdh_tournaments t ON t.id=p.tournament_id
      JOIN public.pdh_deck_submissions d ON d.player_id=p.id AND d.is_current
      WHERE p.user_id=$1 AND t.id=$2`,[userId,mutation.tournamentId]);
    if (!row) throw new PortalError("No encontramos esa lista en tu historial.",404);
    const { rows: [inserted] } = await client.query(`INSERT INTO public.pdh_customer_decks
      (user_id,format_code,name,archetype,source,raw_list,main_count,sideboard_count)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [userId,row.format_code,String(row.archetype ?? row.name).slice(0,120),String(row.archetype ?? "Mazo de torneo").slice(0,120),row.source,row.raw_list,row.main_count,row.sideboard_count]);
    return { deckId: inserted.id as string };
  });
}

export async function getOwnedTournamentDeck(userId: string, code: string) {
  const { rows } = await queryDatabase("admin",`
    SELECT t.id,t.code,t.name,t.format_code AS "formatCode",t.status,t.submission_deadline AS deadline,
      p.first_name AS "firstName",p.last_name AS "lastName",p.email,
      d.raw_list AS "deckList",d.archetype,d.source,d.version_number AS version
    FROM public.pdh_tournaments t JOIN public.pdh_players p ON p.tournament_id=t.id
    JOIN public.pdh_deck_submissions d ON d.player_id=p.id AND d.is_current
    WHERE t.code=$1 AND p.user_id=$2`,[code.toUpperCase(),userId]);
  return (rows[0] as unknown as { id:string;code:string;name:string;formatCode:string;status:PersonalTournament["status"];deadline:string;firstName:string;lastName:string;email:string|null;deckList:string;archetype:string|null;source:string;version:number } | undefined) ?? null;
}
