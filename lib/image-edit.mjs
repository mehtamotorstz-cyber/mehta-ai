import { GoogleGenAI } from "@google/genai";

// Photo editing and image creation for MEHTA AI.
// On Netlify the image model is reached through Netlify AI Gateway (NETLIFY_AI_GATEWAY_KEY / _URL are set
// automatically at runtime). Elsewhere, a GEMINI_API_KEY can be used instead.
// IMAGE_MODEL can point to another Gemini image model that AI Gateway supports.
export const DEFAULT_IMAGE_MODEL = "gemini-nano-banana-3";

const MAX_PROMPT = 2000;
const MAX_IMAGE_BYTES = 4.5 * 1024 * 1024;
const INPUT_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Clear, user-facing messages for every way this can fail. `code` lets the browser show them in its own language. */
export const IMAGE_ERRORS = {
  image_api_missing: {
    status: 503,
    error:
      "Photo editing isn't connected yet: an image-editing API key is needed. On Netlify this comes from AI Gateway automatically; check that AI features are turned on for this project. On another host, set GEMINI_API_KEY as a private environment variable. Your photo was not changed."
  },
  image_api_rejected: {
    status: 503,
    error:
      "The image-editing API key was not accepted. The site owner needs to check the image API key (or that AI features are turned on for this project on Netlify). Your photo was not changed."
  },
  image_model_unavailable: {
    status: 503,
    error:
      "The image-editing model isn't available. The site owner needs to set IMAGE_MODEL to an image model that the configured API supports. Your photo was not changed."
  },
  image_rate_limited: { status: 429, error: "The image service is busy or its usage limit was reached. Please try again in a minute." },
  image_refused: {
    status: 422,
    error: "The image model didn't return a picture for this request. Try describing the change differently."
  },
  image_invalid: { status: 400, error: "That photo couldn't be read. Try a JPG, PNG or WebP picture." },
  image_too_large: { status: 413, error: "That photo is too large. Try a smaller picture." },
  prompt_missing: { status: 400, error: "Describe what you'd like to create or change first." },
  image_failed: { status: 502, error: "Something went wrong while creating the image. Please try again." }
};

export class ImageError extends Error {
  constructor(code, detail) {
    super(IMAGE_ERRORS[code]?.error || code);
    this.code = code;
    this.status = IMAGE_ERRORS[code]?.status || 500;
    if (detail) this.detail = detail;
  }
}

/** The client for the configured image API, or null when nothing is configured. */
function imageClient() {
  const gatewayKey = process.env.NETLIFY_AI_GATEWAY_KEY;
  const gatewayUrl = process.env.NETLIFY_AI_GATEWAY_URL;
  if (gatewayKey && gatewayUrl) {
    return new GoogleGenAI({ apiKey: gatewayKey, httpOptions: { baseUrl: gatewayUrl.replace(/\/$/, "") } });
  }
  if (process.env.GEMINI_API_KEY) {
    const baseUrl = process.env.GOOGLE_GEMINI_BASE_URL;
    return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, ...(baseUrl ? { httpOptions: { baseUrl } } : {}) });
  }
  return null;
}

export function imageModel() {
  const model = (process.env.IMAGE_MODEL || "").trim();
  return model || DEFAULT_IMAGE_MODEL;
}

/** Validates the request body: { mode: "edit" | "create", prompt, image?: "data:image/...;base64,..." }. */
export function parseImageRequest(body) {
  const mode = body?.mode === "create" ? "create" : "edit";
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim().slice(0, MAX_PROMPT) : "";
  if (!prompt) throw new ImageError("prompt_missing");
  if (mode === "create") return { mode, prompt };

  const match = typeof body?.image === "string" ? body.image.match(/^data:(image\/[a-z+.-]+);base64,([A-Za-z0-9+/=\s]+)$/i) : null;
  if (!match || !INPUT_TYPES.includes(match[1].toLowerCase())) throw new ImageError("image_invalid");
  const bytes = Buffer.from(match[2], "base64");
  if (!bytes.length) throw new ImageError("image_invalid");
  if (bytes.length > MAX_IMAGE_BYTES) throw new ImageError("image_too_large");
  return { mode, prompt, image: { mimeType: match[1].toLowerCase(), bytes } };
}

const EDIT_GUIDE =
  "You are MEHTA AI's photo editor. Edit the attached photo according to the user's instruction below. " +
  "Keep the same subject, its identity, proportions, camera angle and framing unless the instruction asks to change them. " +
  "Make the result photorealistic and high quality, with natural lighting, reflections and shadows. " +
  "For restoration requests (for example a damaged, dented, rusty or faded car), repair all visible damage so it looks brand new while keeping the same make, model and colour unless told otherwise. " +
  "For studio styling, place the subject in a clean professional studio setting with soft, even lighting. " +
  "After the image, add one short sentence describing what you changed, written in the same language as the user's instruction.";

const CREATE_GUIDE =
  "You are MEHTA AI's image creator. Create one high-quality image that matches the user's description below. " +
  "After the image, add one short sentence describing it, written in the same language as the user's description.";

function mapApiError(error) {
  const status = Number(error?.status ?? error?.code);
  const message = String(error?.message || "");
  if (status === 401 || status === 403 || /api key|unauthori[sz]ed|permission/i.test(message)) return new ImageError("image_api_rejected", message);
  if (status === 404 || /model.*(not found|not supported|unavailable|unknown)|unsupported model/i.test(message)) return new ImageError("image_model_unavailable", message);
  if (status === 429) return new ImageError("image_rate_limited", message);
  if (status === 400 && /model/i.test(message)) return new ImageError("image_model_unavailable", message);
  return new ImageError("image_failed", message || String(error));
}

/** Runs the edit (or creation). Returns { bytes, mimeType, text }. Throws ImageError. */
export async function runImageModel({ mode, prompt, image }) {
  const client = imageClient();
  if (!client) throw new ImageError("image_api_missing");

  const parts = [{ text: `${mode === "create" ? CREATE_GUIDE : EDIT_GUIDE}\n\nUser's ${mode === "create" ? "description" : "instruction"}: ${prompt}` }];
  if (image) parts.push({ inlineData: { mimeType: image.mimeType, data: image.bytes.toString("base64") } });

  let response;
  try {
    response = await client.models.generateContent({
      model: imageModel(),
      contents: [{ role: "user", parts }],
      config: { responseModalities: ["TEXT", "IMAGE"] }
    });
  } catch (error) {
    throw mapApiError(error);
  }

  const candidate = response?.candidates?.[0];
  const outParts = candidate?.content?.parts || [];
  const picture = outParts.find(part => part?.inlineData?.data);
  const text = outParts
    .filter(part => typeof part?.text === "string" && !part.thought)
    .map(part => part.text.trim())
    .filter(Boolean)
    .join(" ")
    .slice(0, 600);

  if (!picture) {
    const reason = response?.promptFeedback?.blockReason || candidate?.finishReason || "";
    throw new ImageError("image_refused", [reason, text].filter(Boolean).join(": "));
  }
  return {
    bytes: Buffer.from(picture.inlineData.data, "base64"),
    mimeType: picture.inlineData.mimeType || "image/png",
    text
  };
}

export const EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const CONTENT_TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
export const IMAGE_KEY_PATTERN = /^[a-z0-9-]{8,64}\.(jpg|png|webp)$/;
