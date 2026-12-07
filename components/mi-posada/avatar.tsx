import { Dice5, Flame, Layers, Moon, Shield, Sparkles, WandSparkles } from "lucide-react";
import type { CustomerProfile } from "@/lib/mi-posada";

const icons = { wizard: WandSparkles, dice: Dice5, cards: Layers, flame: Flame, moon: Moon, shield: Shield, sparkles: Sparkles };

export function CustomerAvatar({ avatar, name, className = "" }: { avatar: CustomerProfile["avatar"]; name: string; className?: string }) {
  const Icon = avatar === "initials" ? null : icons[avatar];
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0] ?? "").join("").toUpperCase() || "?";
  return <span className={`grid size-12 shrink-0 place-items-center rounded-full border border-brand-lavender/25 bg-brand-plum text-lg font-bold text-white ${className}`} aria-hidden="true">
    {Icon ? <Icon className="size-[55%]" /> : initials}
  </span>;
}
