import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin-nav";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
