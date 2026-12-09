/**
 * The drop goes live at midnight New York time on 12 Dec 2026. Until then
 * every page redirects to the countdown (see launch.server.ts).
 */
export const LAUNCH_AT = Date.parse('2026-12-12T00:00:00-05:00');

/** The only page visitors can open while the site is locked. */
export const COUNTDOWN_PATH = '/countdown';

/**
 * When the site unlocks: LAUNCH_AT, or the time in LAUNCH_AT_OVERRIDE (local
 * testing only: never set it on a deployed environment).
 */
export function getLaunchAt(env?: {LAUNCH_AT_OVERRIDE?: string}) {
  const override = env?.LAUNCH_AT_OVERRIDE
    ? Date.parse(env.LAUNCH_AT_OVERRIDE)
    : NaN;
  return Number.isNaN(override) ? LAUNCH_AT : override;
}

export function isLocked(launchAt: number, now = Date.now()) {
  return now < launchAt;
}
