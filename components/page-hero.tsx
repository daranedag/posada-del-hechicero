import type { LucideIcon } from "lucide-react";

export function PageHero({
  kicker,
  title,
  description,
  icon: Icon,
}: {
  kicker: string;
  title: string;
  description: string;
  icon: LucideIcon;
}) {
  return (
    <section className="pdh-art border-b border-brand-gold/30 bg-[radial-gradient(ellipse_at_top_right,#5F397E,#140B2E_70%)]">
      <div className="pdh-container grid gap-8 py-14 sm:py-20 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <p className="pdh-kicker">
            <Icon className="size-4" /> {kicker}
          </p>
          <h1 className="pdh-display-xl mt-4 max-w-4xl">{title}</h1>
        </div>
        <p className="max-w-lg text-sm leading-7 text-brand-parchment sm:text-base">{description}</p>
      </div>
    </section>
  );
}
