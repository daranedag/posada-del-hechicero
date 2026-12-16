export const accountPollInterval = 5 * 60_000;
export type AccountRefreshTrigger = "focus" | "navigation" | "poll" | "mount";

/** Manual refreshes and session changes bypass these automatic-request limits. */
export function shouldRefreshAccount(trigger: AccountRefreshTrigger, lastAttempt: number | null, authenticated: boolean, now: number) {
  if (trigger === "poll" && !authenticated) return false;
  if (lastAttempt === null) return true;
  const elapsed = now - lastAttempt;
  if (trigger === "mount" || trigger === "navigation") return elapsed >= 10_000;
  if (trigger === "poll") return elapsed >= accountPollInterval;
  return elapsed >= (authenticated ? 60_000 : 120_000);
}
