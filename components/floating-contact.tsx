"use client";

import { MessageCircle } from "lucide-react";
import { usePathname } from "next/navigation";
import { instagramChatUrl } from "@/lib/contact";

const chatUrl = instagramChatUrl(process.env.NEXT_PUBLIC_INSTAGRAM_URL);

/** Quick Instagram chat on phones; the catalog's back-to-top button keeps the right corner. */
export function FloatingContact() {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) return null;
  return (
    <a href={chatUrl} target="_blank" rel="noopener noreferrer" aria-label="Escríbenos por Instagram (abre en otra pestaña)"
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-[max(1rem,env(safe-area-inset-left))] z-30 inline-flex h-12 items-center gap-2 rounded-full border border-brand-lavender/50 bg-primary px-4 text-sm font-bold text-primary-foreground shadow-[var(--brillo-magico)] transition hover:bg-primary-hover md:hidden">
      <MessageCircle className="size-5" aria-hidden="true" />
      Escríbenos
    </a>
  );
}
