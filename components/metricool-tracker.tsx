"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { shouldTrackMetricoolPath } from "@/lib/metricool";

declare const beTracker: { t(options: { hash: string }): void };

export function MetricoolTracker() {
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const lastTrackedPath = useRef<string | null>(null);
  const shouldTrack = shouldTrackMetricoolPath(pathname);

  useEffect(() => {
    if (!shouldTrack) {
      lastTrackedPath.current = null;
      return;
    }

    // Next.js keeps the root layout mounted during client-side navigation.
    // Only send a visit once per public page, after Metricool has loaded.
    if (!ready || lastTrackedPath.current === pathname || typeof beTracker === "undefined") return;
    if (!shouldTrackMetricoolPath(window.location.pathname)) return;

    try {
      beTracker.t({ hash: "9c38353d9758229489031b7e4e925c78" });
      lastTrackedPath.current = pathname;
    } catch {
      // Analytics must never interrupt the store if the tracker fails.
    }
  }, [pathname, ready, shouldTrack]);

  if (!shouldTrack) return null;

  return (
    <Script
      id="metricool-tracker"
      src="https://tracker.metricool.com/resources/be.js"
      strategy="afterInteractive"
      onReady={() => setReady(true)}
    />
  );
}
