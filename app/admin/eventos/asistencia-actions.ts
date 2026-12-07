"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/admin";
import { isDate } from "@/lib/events/calendar";
import { verifyAttendanceByEmail, verifyEventAttendance } from "@/lib/data/portal-events";

export async function verifyEventAttendanceAction(form:FormData) {
  const admin=await requireAdmin();
  const input=z.object({eventId:z.string().uuid(),userId:z.string().uuid(),date:z.string().refine(isDate),attended:z.enum(["yes","no"])}).safeParse(Object.fromEntries(form));
  if(!input.success) redirect("/admin/eventos");
  const {eventId,userId,date,attended}=input.data;
  const path=`/admin/eventos/${eventId}`;
  try{await verifyEventAttendance(admin.id,userId,eventId,date,attended==="yes");}
  catch{redirect(`${path}?fecha=${date}&asistencia=error#asistencia`);}
  revalidatePath(path);
  redirect(`${path}?fecha=${date}&asistencia=guardada#asistencia`);
}

export async function verifyAttendanceByEmailAction(form:FormData) {
  const admin=await requireAdmin();
  const input=z.object({eventId:z.string().uuid(),date:z.string().refine(isDate),email:z.string().trim().email().max(254)}).safeParse(Object.fromEntries(form));
  if(!input.success)redirect("/admin/eventos");
  const {eventId,date,email}=input.data;
  const path=`/admin/eventos/${eventId}`;
  try{await verifyAttendanceByEmail(admin.id,email,eventId,date);}
  catch{redirect(`${path}?fecha=${date}&asistencia=cuenta#asistencia`);}
  revalidatePath(path);
  redirect(`${path}?fecha=${date}&asistencia=guardada#asistencia`);
}
