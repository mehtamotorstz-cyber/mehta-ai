import OpenAI from "openai";
import { clockContext } from "../../lib/clock.mjs";
import { createWithWeather, WEATHER_INSTRUCTIONS } from "../../lib/weather.mjs";
import { CORE_INSTRUCTIONS, replyTokenLimit } from "../../lib/persona.mjs";
import { profileContext } from "../../lib/profile.mjs";
import { toolHint, toolTokenLimit } from "../../lib/tools.mjs";

// Credentials come from Netlify AI Gateway automatically (OPENAI_API_KEY + OPENAI_BASE_URL).
// If you set your own OPENAI_API_KEY in Netlify, that key is used instead.
const client = new OpenAI();

// Identity, language rules and the AI Brain / Personal Assistant / Creative Studio roles live in lib/persona.mjs.
const INSTRUCTIONS = CORE_INSTRUCTIONS;

// Optional hint from the browser: the speech recognition locale used for a spoken message (e.g. "sw-TZ").
const LOCALE_PATTERN = /^[a-z]{2,3}(-[a-z0-9]{2,8}){0,3}$/i;
function voiceHint(body) {
  if (body?.input !== "voice") return "";
  const lang = typeof body?.lang === "string" ? body.lang.trim() : "";
  if (!LOCALE_PATTERN.test(lang)) {
    return " The user's latest message was spoken and converted to text by speech recognition, so it may contain transcription mistakes; infer what they meant.";
  }
  return ` The user's latest message was spoken and converted to text by speech recognition set to the language "${lang}", so it may contain transcription mistakes; infer what they meant. Reply in the language they actually spoke; this is usually that language, but if the words are clearly in another language, follow the words.`;
}

// The browser sends up to the last 24 messages of the conversation as context.
const MAX_HISTORY = 24;

const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export default async (req) => {
  if (req.method !== "POST") {
    return json({ error: "Method not allowed. Use POST." }, 405);
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Ombi si sahihi (invalid JSON)." }, 400);
  }

  const message = typeof body?.message === "string" ? body.message.trim() : "";
  const history = Array.isArray(body?.history) ? body.history : [];

  if (!message) {
    return json({ error: "Andika ujumbe kwanza." }, 400);
  }
  if (message.length > 8000) {
    return json({ error: "Ujumbe ni mrefu sana. Tafadhali ufupishe." }, 413);
  }

  const safeHistory = history
    .filter(
      (item) =>
        item &&
        (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string"
    )
    .slice(-MAX_HISTORY)
    .map((item) => ({ role: item.role, content: item.content.slice(0, 4000) }));

  try {
    const response = await createWithWeather(client, {
      model: process.env.OPENAI_MODEL || "gpt-6-luna",
      instructions: INSTRUCTIONS + WEATHER_INSTRUCTIONS + clockContext(body?.clock) + voiceHint(body) + profileContext(body?.profile) + toolHint(body?.tool),
      input: [...safeHistory, { role: "user", content: message }],
      max_output_tokens: toolTokenLimit(body?.tool, replyTokenLimit(message)),
    });

    return json({ reply: response.output_text || "Samahani, sijapata jibu. Jaribu tena." });
  } catch (error) {
    console.error("MEHTA AI request failed:", error?.status, error?.message || error);
    const status = Number.isInteger(error?.status) ? error.status : 500;
    const text =
      status === 401
        ? "API key haijakubaliwa. Msimamizi akague Environment Variables kwenye Netlify."
        : status === 429
          ? "Matumizi au kiwango cha API kimefikia kikomo. Tafadhali jaribu baadaye."
          : status === 404 || status === 400
            ? "Model ya AI haipatikani. Msimamizi akague OPENAI_MODEL."
            : "Kumetokea hitilafu wakati wa kupata jibu. Tafadhali jaribu tena.";
    return json({ error: text }, status >= 400 && status < 600 ? status : 500);
  }
};

export const config = {
  path: "/api/chat",
};
