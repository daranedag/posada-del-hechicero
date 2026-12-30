import { getAdminUser } from "@/lib/auth/admin";
import { handlePosTerminalRequest } from "@/lib/data/pos-terminal-operations";

export const dynamic = "force-dynamic";
export function POST(request: Request) {
  return handlePosTerminalRequest(request, async () => {
    const user = await getAdminUser();
    return user ? { kind: "admin", id: user.id, name: String(user.admin?.display_name ?? user.profile?.name ?? user.email ?? "").slice(0, 120) } : null;
  });
}
