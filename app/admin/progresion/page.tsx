import { AdminActionForm } from "@/components/admin-action-form";
import { FormSubmitButton } from "@/components/form-submit-button";
import { requireAdmin } from "@/lib/auth/admin";
import { readXpRules } from "@/lib/data/player-portal";
import type { XpRules } from "@/lib/player-portal";
import { saveXpRulesAction } from "./actions";

export const metadata={title:"Experiencia del gremio"};
export const dynamic="force-dynamic";
const fields: {key:keyof XpRules;label:string;description:string}[]=[
  {key:"tournament",label:"Participación en torneo",description:"Por torneo finalizado con resultado oficial."},
  {key:"win",label:"Victoria",description:"Por cada partida ganada."},
  {key:"draw",label:"Empate",description:"Por cada partida empatada."},
  {key:"champion",label:"Campeón",description:"Bonificación por primer lugar."},
  {key:"event",label:"Actividad verificada",description:"Por asistencia verificada a una actividad sin torneo vinculado."},
];
export default async function ProgressionPage({searchParams}:{searchParams:Promise<{estado?:string}>}) {
  await requireAdmin();
  const [rules,{estado}]=await Promise.all([readXpRules(),searchParams]);
  return <section className="pdh-container py-10">
    <p className="pdh-kicker">Comunidad</p><h1 className="mt-3 text-4xl">Experiencia del gremio</h1>
    <p className="mt-3 max-w-3xl text-sm text-muted-foreground">Define los valores de XP. Los cambios recalculan la experiencia histórica de todos los miembros, sin duplicar participaciones. No son puntos canjeables.</p>
    {estado && <p role="status" className="pdh-panel mt-5 p-3 text-sm">{estado==="guardado"?"Reglas actualizadas.":"No pudimos guardar las reglas. Revisa que todos los valores sean enteros no negativos."}</p>}
    <AdminActionForm className="pdh-panel mt-6 grid max-w-3xl gap-5 p-6" action={saveXpRulesAction}>
      {fields.map(field=><label key={field.key} className="grid gap-2 sm:grid-cols-[1fr_10rem] sm:items-center">
        <span><span className="block font-bold">{field.label}</span><span className="block text-xs text-muted-foreground">{field.description}</span></span>
        <span className="flex items-center gap-2"><input type="number" min={0} max={1000000} step={1} name={field.key} required defaultValue={rules[field.key]} className="pdh-input"/><span className="text-sm">XP</span></span>
      </label>)}
      <div className="border-t border-border pt-4"><FormSubmitButton label="Guardar reglas de XP"/></div>
    </AdminActionForm>
  </section>;
}
