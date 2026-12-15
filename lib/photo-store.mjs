import { getStore } from "@netlify/blobs";

/** Netlify Blobs store for uploaded and edited photos. Previews and branch deploys keep theirs apart from production. */
export function photoStore() {
  const context = globalThis.Netlify?.context?.deploy?.context;
  return getStore(context === "production" ? "mehta-photos" : "mehta-photos-preview");
}
