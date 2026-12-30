import { getPosUser } from "@/lib/auth/pos";
import { handlePosTerminalRequest } from "@/lib/data/pos-terminal-operations";

export const dynamic = "force-dynamic";
export function POST(request: Request) {
  return handlePosTerminalRequest(request, async () => {
    const user = await getPosUser();
    return user ? { kind: "seller", ...user } : null;
  });
}
