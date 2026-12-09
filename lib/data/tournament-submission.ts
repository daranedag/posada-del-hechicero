import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { queryDatabase, withDatabaseTransaction } from "@/lib/db/server";
import { validateDeckList } from "@/lib/mtg/deck-validator";
import { commanderFormatCode, deckSources } from "@/lib/player-portal";
import { hashEditToken } from "@/lib/data/player-portal";
import type { CustomerIdentity } from "@/lib/auth/customer";
import type { Tournament, TournamentFormat } from "@/lib/types";

export const submissionSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(120),
  email: z.string().trim().email().or(z.literal("")),
  archetype: z.string().trim().min(1).max(120).regex(/^[^\r\n]+$/),
  source: z.enum(deckSources),
  deckList: z.string().trim().min(20).max(100000),
  editToken: z.string().trim().min(1).max(128).optional(),
  accountEdit: z.boolean().optional(),
  expectedUserId: z.string().uuid().optional(),
}).refine(input => !(input.editToken && input.accountEdit), {message:"Modo de edición inválido."});
type SubmissionInput = z.infer<typeof submissionSchema>;
export class SubmissionError extends Error {
  constructor(message: string, readonly status: number, readonly validation?: unknown) {super(message);}
}
function assertOpen(tournament: Pick<Tournament,"status"|"submission_deadline">) {
  if (tournament.status !== "open") throw new SubmissionError("La recepción de listas no está abierta.",409);
  if (Date.parse(tournament.submission_deadline) <= Date.now()) throw new SubmissionError("El plazo para editar listas ya terminó.",409);
}

export async function submitTournamentDeck(code: string, input: SubmissionInput, identity: CustomerIdentity | null) {
  if (input.expectedUserId && input.expectedUserId !== identity?.id) throw new SubmissionError("Tu sesión cambió. Vuelve a iniciar sesión.",401);
  if (input.accountEdit && !identity) throw new SubmissionError("Inicia sesión para editar tu inscripción.",401);
  const {rows:[raw]} = await queryDatabase("admin","SELECT id,code,format_code,status,submission_deadline,max_players FROM public.pdh_tournaments WHERE code=$1",[code.toUpperCase()]);
  if (!raw) throw new SubmissionError("El torneo no existe.",404);
  const tournament = raw as unknown as Tournament;
  if (tournament.format_code === commanderFormatCode) throw new SubmissionError("Commander solo está disponible en Mis mazos.",400);
  assertOpen(tournament);
  if (input.accountEdit) {
    const {rowCount}=await queryDatabase("admin","SELECT 1 FROM public.pdh_players WHERE tournament_id=$1 AND user_id=$2",[tournament.id,identity!.id]);
    if(!rowCount)throw new SubmissionError("No tienes una inscripción en este torneo.",404);
  } else if(input.editToken) {
    const {rowCount}=await queryDatabase("admin","SELECT 1 FROM public.pdh_players WHERE tournament_id=$1 AND token_hash=$2 AND user_id IS NULL",[tournament.id,hashEditToken(input.editToken)]);
    if(!rowCount)throw new SubmissionError("El enlace de edición no es válido para este torneo.",403);
  } else if(identity) {
    const {rowCount}=await queryDatabase("admin","SELECT 1 FROM public.pdh_players WHERE tournament_id=$1 AND user_id=$2",[tournament.id,identity.id]);
    if(rowCount)throw new SubmissionError("Ya tienes una inscripción. Usa el enlace de edición en Mis torneos.",409);
  }
  const {rows:[format]} = await queryDatabase("admin","SELECT code,label,scryfall_key,min_main_cards,max_sideboard_cards,max_copies FROM public.pdh_formats WHERE code=$1",[tournament.format_code]);
  if (!format) throw new SubmissionError("No pudimos cargar las reglas del formato.",500);
  const validation = await validateDeckList(input.deckList,format as unknown as TournamentFormat).catch(() => {
    throw new SubmissionError("No fue posible validar la lista con Scryfall.",503);
  });
  if (!validation.valid) throw new SubmissionError("La lista aún no es legal.",422,validation);
  if (validation.cards.some(card => card.quantity > 999)) throw new SubmissionError("Una carta supera la cantidad máxima admitida.",422);

  // A single transaction keeps capacity, ownership, player, version history
  // and card snapshots consistent, including concurrent submissions.
  return withDatabaseTransaction("admin",async client => {
    const {rows:[locked]} = await client.query("SELECT id,code,format_code,status,submission_deadline,max_players FROM public.pdh_tournaments WHERE id=$1 FOR UPDATE",[tournament.id]);
    if (!locked) throw new SubmissionError("El torneo no existe.",404);
    assertOpen(locked as Tournament);
    if (locked.format_code !== tournament.format_code) throw new SubmissionError("El formato cambió. Vuelve a validar la lista.",409);

    let playerId: string;
    let linked = false;
    let editToken: string | undefined;
    if (input.accountEdit) {
      const {rows:[player]} = await client.query("SELECT id FROM public.pdh_players WHERE tournament_id=$1 AND user_id=$2 FOR UPDATE",[tournament.id,identity!.id]);
      if (!player) throw new SubmissionError("No tienes una inscripción en este torneo.",404);
      playerId = player.id; linked = true;
    } else if (input.editToken) {
      const {rows:[player]} = await client.query("SELECT id,user_id FROM public.pdh_players WHERE tournament_id=$1 AND token_hash=$2 FOR UPDATE",[tournament.id,hashEditToken(input.editToken)]);
      if (!player || player.user_id) throw new SubmissionError("El enlace de edición no es válido para este torneo.",403);
      playerId = player.id; linked = false;
      editToken = input.editToken;
    } else {
      if (identity) {
        const duplicate = await client.query("SELECT 1 FROM public.pdh_players WHERE tournament_id=$1 AND user_id=$2",[tournament.id,identity.id]);
        if (duplicate.rowCount) throw new SubmissionError("Ya tienes una inscripción. Usa el enlace de edición en Mis torneos.",409);
      }
      const {rows:[count]} = await client.query("SELECT count(*)::int AS total FROM public.pdh_players WHERE tournament_id=$1",[tournament.id]);
      if (locked.max_players && count.total >= locked.max_players) throw new SubmissionError("El torneo ya alcanzó su cupo máximo.",409);
      const token = randomBytes(24).toString("base64url");
      linked = !!identity;
      if (!linked) editToken = token;
      const {rows:[player]} = await client.query(`INSERT INTO public.pdh_players
        (tournament_id,first_name,last_name,email,token_hash,user_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,
      [tournament.id,input.firstName,input.lastName,identity?.email ?? (input.email || null),hashEditToken(token),identity?.id ?? null]);
      playerId = player.id;
    }
    if (input.accountEdit || input.editToken) await client.query("UPDATE public.pdh_players SET first_name=$1,last_name=$2,email=$3 WHERE id=$4",
      [input.firstName,input.lastName,linked ? identity!.email : input.email || null,playerId]);

    const {rows:[previous]} = await client.query("SELECT COALESCE(max(version_number),0)::int AS version FROM public.pdh_deck_submissions WHERE player_id=$1",[playerId]);
    const version = previous.version + 1;
    await client.query("UPDATE public.pdh_deck_submissions SET is_current=false WHERE player_id=$1 AND is_current",[playerId]);
    const {rows:[submission]} = await client.query(`INSERT INTO public.pdh_deck_submissions
      (tournament_id,player_id,version_number,source,archetype,raw_list,main_count,sideboard_count,validation_status,validation_summary,is_current)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,'valid',$9::jsonb,true) RETURNING id`,
    [tournament.id,playerId,version,input.source,input.archetype,input.deckList,validation.mainCount,validation.sideboardCount,
      JSON.stringify({warnings:validation.warnings,checked_at:new Date().toISOString(),provider:"Scryfall"})]);
    await client.query(`INSERT INTO public.pdh_deck_cards(submission_id,board,quantity,card_name,scryfall_id,oracle_id,set_code,collector_number,type_line,legality)
      SELECT $1,c.board,c.quantity,c.card_name,c.scryfall_id,c.oracle_id,c.set_code,c.collector_number,c.type_line,c.legality
      FROM jsonb_to_recordset($2::jsonb) AS c(board text,quantity int,card_name text,scryfall_id uuid,oracle_id uuid,set_code text,collector_number text,type_line text,legality text)`,
    [submission.id,JSON.stringify(validation.cards)]);
    return { version, linked, editToken, editPath: linked ? `/torneos/${tournament.code}/mi-lista` : `/torneos/${tournament.code}/editar/${editToken}`,
      validation: {mainCount:validation.mainCount,sideboardCount:validation.sideboardCount,warnings:validation.warnings} };
  });
}
