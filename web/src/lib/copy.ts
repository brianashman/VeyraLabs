/** The name and commit of a frozen test copy, set in its web/.env.local. A release build has none, and shows nothing. */
export const copy = (import.meta as ImportMeta & { env: { VITE_COPY?: string } }).env.VITE_COPY
