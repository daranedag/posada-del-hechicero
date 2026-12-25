"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath, updateTag } from "next/cache";
import { publicCacheTags } from "@/lib/data/public-cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { parseDayFirstDateTime } from "@/lib/dates";
import { chileInstant } from "@/lib/events/calendar";
import { adminDb } from "@/lib/db/admin";
import { withDatabaseTransaction } from "@/lib/db/server";

const tournamentSchema = z.object({
  name: z.string().trim().min(3).max(180),
  formatCode: z.enum(["standard", "pioneer", "modern", "pauper"]),
  startsAt: z.string().min(16),
  deadline: z.string().min(16),
  location: z.string().trim().min(3).max(240),
  maxPlayers: z.coerce.number().int().min(2).max(1000).optional(),
  notes: z.string().trim().max(3000),
});
const tournamentIdSchema = z.string().uuid();
const tournamentStatusSchema = z.enum(["open", "locked", "completed", "cancelled"]);

function tournamentDateTime(formData: FormData, name: "startsAt" | "deadline") {
  const local = parseDayFirstDateTime(formData.get(`${name}Date`), formData.get(`${name}Time`));
  return local ? chileInstant(local) : null;
}

function createCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(5);
  return `PDH${[...bytes].map((byte) => alphabet[byte % alphabet.length]).join("")}`;
}

export async function createTournamentAction(formData: FormData) {
  const user = await requireAdmin();
  const input = tournamentSchema.safeParse({
    name: formData.get("name"), formatCode: formData.get("formatCode"), startsAt: tournamentDateTime(formData, "startsAt"), deadline: tournamentDateTime(formData, "deadline"),
    location: formData.get("location"), maxPlayers: formData.get("maxPlayers") || undefined, notes: formData.get("notes") ?? "",
  });
  if (!input.success) redirect("/admin/torneos/nuevo?error=datos");

  const startsAt = input.data.startsAt;
  const deadline = input.data.deadline;

  const code = createCode();
  const { data, error } = await adminDb.from("pdh_tournaments").insert([{
    owner_id: user.id, code, name: input.data.name, format_code: input.data.formatCode, starts_at: startsAt,
    submission_deadline: deadline, location: input.data.location, max_players: input.data.maxPlayers ?? null,
    public_notes: input.data.notes || null, status: "open",
  }]).select("id").single();
  if (error || !data) redirect("/admin/torneos/nuevo?error=guardar");
  revalidatePath("/torneos");
  revalidatePath("/admin/torneos");
  redirect(`/admin/torneos/${(data as { id: string }).id}`);
}

export async function updateTournamentStatusAction(formData: FormData) {
  await requireAdmin();
  const id = tournamentIdSchema.safeParse(formData.get("id"));
  const status = tournamentStatusSchema.safeParse(formData.get("status"));
  if (!id.success || !status.success) redirect("/admin/torneos?estado=torneo-error");

  const { data, error } = await adminDb
    .from("pdh_tournaments")
    .update({ status: status.data })
    .eq("id", id.data)
    .select("id,code,status")
    .maybeSingle();

  const updatedTournament = data as { id: string; code: string; status: string } | null;
  if (error || !updatedTournament || updatedTournament.status !== status.data) {
    redirect(`/admin/torneos/${id.data}?estado=error`);
  }

  revalidatePath("/admin/torneos");
  revalidatePath(`/admin/torneos/${id.data}`);
  revalidatePath("/torneos");
  revalidatePath(`/torneos/${updatedTournament.code}`);
  redirect(`/admin/torneos/${id.data}?estado=actualizado`);
}

export async function updateTournamentDeadlineAction(formData: FormData) {
  return updateTournamentDateTime(formData, "deadline");
}

export async function updateTournamentStartAction(formData: FormData) {
  return updateTournamentDateTime(formData, "startsAt");
}

async function updateTournamentDateTime(formData: FormData, name: "startsAt" | "deadline") {
  await requireAdmin();
  const id = tournamentIdSchema.safeParse(formData.get("id"));
  if (!id.success) redirect("/admin/torneos?estado=torneo-error");

  const column = name === "startsAt" ? "starts_at" : "submission_deadline";
  const status = name === "startsAt" ? "inicio" : "cierre";
  const instant = tournamentDateTime(formData, name);
  if (!instant) redirect(`/admin/torneos/${id.data}?estado=error-${status}`);

  const { data, error } = await adminDb
    .from("pdh_tournaments")
    .update({ [column]: instant })
    .eq("id", id.data)
    .select("id,code,starts_at,submission_deadline")
    .maybeSingle();

  const updatedTournament = data as { id: string; code: string; starts_at: string; submission_deadline: string } | null;
  if (
    error
    || !updatedTournament
    || new Date(updatedTournament[column]).getTime() !== new Date(instant).getTime()
  ) {
    redirect(`/admin/torneos/${id.data}?estado=error-${status}`);
  }

  revalidatePath("/admin/torneos");
  revalidatePath(`/admin/torneos/${id.data}`);
  revalidatePath("/torneos");
  revalidatePath(`/torneos/${updatedTournament.code}`);
  redirect(`/admin/torneos/${id.data}?estado=${status}-actualizado`);
}

export async function deleteTournamentAction(formData: FormData) {
  await requireAdmin();
  const id = tournamentIdSchema.safeParse(formData.get("id"));
  if (!id.success) redirect("/admin/torneos?estado=torneo-error");

  const { data, error } = await adminDb
    .from("pdh_tournaments")
    .delete()
    .eq("id", id.data)
    .select("id,code")
    .maybeSingle();

  const deletedTournament = data as { id: string; code: string } | null;
  if (error || !deletedTournament) redirect(`/admin/torneos/${id.data}?estado=error-eliminar`);

  // Deleting a linked tournament can clear its event registration URL via the database trigger.
  updateTag(publicCacheTags.calendar);
  revalidatePath("/");
  revalidatePath("/admin/torneos");
  revalidatePath("/torneos");
  revalidatePath(`/torneos/${deletedTournament.code}`);
  redirect("/admin/torneos?estado=torneo-eliminado");
}

export async function deleteTournamentPlayerAction(formData: FormData) {
  await requireAdmin();
  const tournamentId = tournamentIdSchema.safeParse(formData.get("tournamentId"));
  const playerId = tournamentIdSchema.safeParse(formData.get("playerIdToDelete"));
  if (!tournamentId.success) redirect("/admin/torneos?estado=jugador-error");
  if (!playerId.success) redirect(`/admin/torneos/${tournamentId.data}?estado=error-jugador`);

  const { data, error } = await adminDb
    .from("pdh_players")
    .delete()
    .eq("id", playerId.data)
    .eq("tournament_id", tournamentId.data)
    .select("id")
    .maybeSingle();

  if (error || !data) redirect(`/admin/torneos/${tournamentId.data}?estado=error-jugador`);

  revalidatePath(`/admin/torneos/${tournamentId.data}`);
  redirect(`/admin/torneos/${tournamentId.data}?estado=jugador-eliminado`);
}

export async function saveStandingsAction(formData: FormData) {
  await requireAdmin();
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const playerIds = formData.getAll("playerId").map(String);
  if (!tournamentIdSchema.safeParse(tournamentId).success || !playerIds.length ||
    playerIds.length > 1000 || new Set(playerIds).size !== playerIds.length ||
    playerIds.some(id => !tournamentIdSchema.safeParse(id).success)) return;
  const submitted = playerIds.map((playerId) => ({
    tournament_id: tournamentId, player_id: playerId,
    rank: Number(formData.get(`rank:${playerId}`) ?? 0), match_points: Number(formData.get(`points:${playerId}`) ?? 0),
    wins: Number(formData.get(`wins:${playerId}`) ?? 0), losses: Number(formData.get(`losses:${playerId}`) ?? 0), draws: Number(formData.get(`draws:${playerId}`) ?? 0),
  }));
  if (submitted.some(row => [row.rank,row.match_points,row.wins,row.losses,row.draws].some(n => !Number.isSafeInteger(n) || n<0 || n>2147483647))) return;
  const rows = submitted.filter(row=>row.rank>0);
  if (!rows.length || new Set(rows.map((row) => row.rank)).size !== rows.length) return;
  // Personal statistics and XP rely on official results. Replace them atomically
  // and reject players from another tournament before any write.
  try {
    await withDatabaseTransaction("admin",async client=>{
      const tournament=await client.query("SELECT id FROM public.pdh_tournaments WHERE id=$1 FOR UPDATE",[tournamentId]);
      if(!tournament.rowCount)return;
      const players=await client.query("SELECT id FROM public.pdh_players WHERE tournament_id=$1 AND id=ANY($2::uuid[])",[tournamentId,playerIds]);
      if(players.rowCount!==playerIds.length)return;
      await client.query("DELETE FROM public.pdh_standings WHERE tournament_id=$1",[tournamentId]);
      await client.query(`INSERT INTO public.pdh_standings(tournament_id,player_id,rank,match_points,wins,losses,draws)
        SELECT $1,r.player_id,r.rank,r.match_points,r.wins,r.losses,r.draws
        FROM jsonb_to_recordset($2::jsonb) AS r(player_id uuid,rank integer,match_points integer,wins integer,losses integer,draws integer)`,
      [tournamentId,JSON.stringify(rows)]);
    });
  } catch { return; }
  revalidatePath(`/admin/torneos/${tournamentId}`);
}
