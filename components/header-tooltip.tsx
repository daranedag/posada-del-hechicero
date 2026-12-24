"use client";

import { Tooltip } from "@base-ui/react/tooltip";
import type { ReactElement } from "react";

export const headerIconButton = "relative grid size-10 shrink-0 touch-manipulation place-items-center rounded-md border border-input bg-card text-foreground transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring sm:size-11";

export function HeaderTooltip({ label, children, disabled = false }: { label: string; children: ReactElement; disabled?: boolean }) {
  return (
    <Tooltip.Root disabled={disabled}>
      <Tooltip.Trigger render={children} delay={350} />
      <Tooltip.Portal>
        <Tooltip.Positioner side="bottom" sideOffset={8} collisionPadding={8} className="z-[60]">
          <Tooltip.Popup className="max-w-56 rounded-md border border-border bg-popover px-3 py-2 text-center text-xs font-semibold text-popover-foreground shadow-lg">
            {label}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
