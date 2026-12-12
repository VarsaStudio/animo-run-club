/// <reference types="vite/client" />
/// <reference types="react-router" />
/// <reference types="@shopify/oxygen-workers-types" />
/// <reference types="@shopify/hydrogen/react-router-types" />

// Enhance TypeScript's built-in typings.
import '@total-typescript/ts-reset';

declare global {
  interface Env {
    /** Lets the team see the site before launch via ?preview=<token>. */
    LAUNCH_PREVIEW_TOKEN?: string;
    /** ISO time to unlock at instead of LAUNCH_AT, for testing locally. */
    LAUNCH_AT_OVERRIDE?: string;
  }
}
