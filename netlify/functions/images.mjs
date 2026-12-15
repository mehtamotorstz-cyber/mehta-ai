import { CONTENT_TYPES, IMAGE_KEY_PATTERN } from "../../lib/image-edit.mjs";
import { photoStore } from "../../lib/photo-store.mjs";

// GET /api/images/<key> — serves an uploaded or edited photo stored by /api/image.
export default async (req, context) => {
  const key = String(context.params?.key || "");
  if (!IMAGE_KEY_PATTERN.test(key)) return new Response("Not found", { status: 404 });

  const data = await photoStore().get(key, { type: "arrayBuffer" });
  if (!data) return new Response("Not found", { status: 404 });

  return new Response(data, {
    headers: {
      "Content-Type": CONTENT_TYPES[key.split(".").pop()] || "application/octet-stream",
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff"
    }
  });
};

export const config = {
  path: "/api/images/:key"
};
