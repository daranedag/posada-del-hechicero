import { MiPosadaDashboard, type MiPosadaPanelId } from "@/components/mi-posada/dashboard";

export const dynamic = "force-dynamic";

export const metadata = { title: "Mi Posada", robots: { index: false, follow: false } };

export default async function MiPosadaPage({searchParams}:{searchParams:Promise<{seccion?:string}>}) {
  const {seccion}=await searchParams;
  const allowed=["perfil","favoritos","consultas","eventos","mazos","torneos","estadisticas","logros"];
  const panel=typeof seccion==="string" && allowed.includes(seccion) ? seccion as MiPosadaPanelId : "perfil";
  return <MiPosadaDashboard key={panel} initialPanel={panel} />;
}
