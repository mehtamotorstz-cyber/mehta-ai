import { randomUUID } from "node:crypto";
import { photoStore } from "../../lib/photo-store.mjs";
import { EXTENSIONS, IMAGE_ERRORS, ImageError, parseImageRequest, runImageModel } from "../../lib/image-edit.mjs";

// POST /api/image — edit an uploaded photo (mode "edit") or create a new picture (mode "create").
// Both the uploaded photo and the result are kept in Netlify Blobs and returned as /api/images/<key> links,
// so chats in the browser keep small links instead of large image data.

const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function keep(store, bytes, mimeType) {
  const ext = EXTENSIONS[mimeType] || "png";
  const key = `${randomUUID()}.${ext}`;
  await store.set(key, new Uint8Array(bytes).buffer);
  return `/api/images/${key}`;
}

export default async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed. Use POST." }, 405);

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ code: "image_invalid", error: IMAGE_ERRORS.image_invalid.error }, 400);
  }

  try {
    const request = parseImageRequest(body);
    const store = photoStore();
    const original = request.image ? await keep(store, request.image.bytes, request.image.mimeType) : null;
    const result = await runImageModel(request);
    const image = await keep(store, result.bytes, result.mimeType);
    return json({ image, ...(original ? { original } : {}), text: result.text });
  } catch (error) {
    if (error instanceof ImageError) {
      if (error.status >= 500 || error.code === "image_refused") console.error("MEHTA AI image:", error.code, error.detail || "");
      return json({ code: error.code, error: error.message }, error.status);
    }
    console.error("MEHTA AI image request failed:", error?.message || error);
    return json({ code: "image_failed", error: IMAGE_ERRORS.image_failed.error }, 500);
  }
};

export const config = {
  path: "/api/image"
};
