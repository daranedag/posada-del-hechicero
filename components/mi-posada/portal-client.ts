"use client";

import type { PortalMutation, PlayerPortal, PersonalDeck, DeckSummary } from "@/lib/player-portal";

type Reply = { userId: string; portal?: PlayerPortal; deck?: PersonalDeck; decks?: DeckSummary[]; deckId?:string; error?:string };
export class PortalRequestError extends Error {
  constructor(message:string,readonly status:number){super(message);}
}
export async function portalRequest(userId:string, query="", mutation?:PortalMutation, signal?:AbortSignal): Promise<Reply> {
  const response=await fetch(`/api/mi-posada/jugador${query ? `?${query}` : ""}`,{
    method:mutation?"POST":"GET",cache:"no-store",credentials:"same-origin",
    ...(mutation?{headers:{"Content-Type":"application/json"},body:JSON.stringify(mutation)}:{}),
    signal:signal ?? AbortSignal.timeout(120000),
  });
  const reply:Reply=await response.json();
  if(!response.ok) throw new PortalRequestError(reply.error ?? "No pudimos conectar con Mi Posada.",response.status);
  if(reply.userId!==userId) throw new PortalRequestError("Tu sesión cambió. Vuelve a entrar a Mi Posada.",403);
  return reply;
}
