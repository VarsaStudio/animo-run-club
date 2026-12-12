/**
 * The drop goes live at 11:59 PM New York time on 22 Dec 2026. Until then
 * every page redirects to the countdown (see launch.server.ts).
 */
export const LAUNCH_AT = Date.parse('2026-12-22T23:59:00-05:00');

/** The launch day in New York time as MM.DD.YYYY, for the countdown page. */
export function formatLaunchDate(launchAt: number) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
  }).formatToParts(launchAt);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value;
  return `${part('month')}.${part('day')}.${part('year')}`;
}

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
