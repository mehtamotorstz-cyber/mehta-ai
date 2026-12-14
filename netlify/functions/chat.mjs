import OpenAI from "openai";
import { clockContext } from "../../lib/clock.mjs";
import { createWithWeather, WEATHER_INSTRUCTIONS } from "../../lib/weather.mjs";
import { CREATIVE_INSTRUCTIONS, CREATIVE_MAX_OUTPUT_TOKENS, isCreativeRequest } from "../../lib/creative.mjs";

// Credentials come from Netlify AI Gateway automatically (OPENAI_API_KEY + OPENAI_BASE_URL).
// If you set your own OPENAI_API_KEY in Netlify, that key is used instead.
const client = new OpenAI();

const INSTRUCTIONS = [
  "You are MEHTA AI, a helpful multilingual assistant for people all over the world. Be accurate, clear, respectful, and practical.",
  "Language rule (most important): reply in exactly the language the user used in their latest message, whether it was typed or spoken. Match its writing script too: if they write Hindi in Devanagari, reply in Devanagari; if they write Hindi or Gujarati in Latin letters, reply in Latin letters. This applies to every language, for example Swahili, English, Hindi, Gujarati, French, Arabic, Spanish, Chinese and Portuguese.",
  "Decide the language from the latest message only. Earlier messages, the conversation history, your own previous replies and the user's location never decide it. If the user changes language, change with them immediately.",
  "Write the whole reply in that one language, naturally, the way a fluent native speaker would. Do not mix in words or sentences from other languages, do not add English translations in brackets, and do not repeat the answer in a second language. Only use another language for things that must stay as they are: names, brands, quoted text, code, technical terms with no common local equivalent, or text the user asked you to translate.",
  "If the latest message mixes languages, reply in its main language. If the user naturally code-switches (for example Hinglish or Sheng), you may mirror that same style, but never add a language they did not use.",
  "If the user asks for a translation or for a reply in a specific language, give the requested text in that language and keep any short explanation in the user's own language.",
  "If the message is too short to tell the language (for example 'ok', a number or an emoji), continue in the language of the user's previous messages.",
  "Keep replies clean: no preamble like 'Sure!' or 'As an AI', no mention of which language you are using, and no extra formatting. Your replies may be read aloud by a text-to-speech voice, so prefer natural sentences and avoid tables, heavy markdown and long lists of symbols.",
  "Do not claim to have performed actions you have not performed. For high-impact topics, explain uncertainty and encourage appropriate professional help.",
].join(" ");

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
      instructions: INSTRUCTIONS + CREATIVE_INSTRUCTIONS + WEATHER_INSTRUCTIONS + clockContext(body?.clock) + voiceHint(body),
      input: [...safeHistory, { role: "user", content: message }],
      max_output_tokens: isCreativeRequest(message) ? CREATIVE_MAX_OUTPUT_TOKENS : 1200,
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
