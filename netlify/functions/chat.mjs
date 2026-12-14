import OpenAI from "openai";

// Credentials come from Netlify AI Gateway automatically (OPENAI_API_KEY + OPENAI_BASE_URL).
// If you set your own OPENAI_API_KEY in Netlify, that key is used instead.
const client = new OpenAI();

const INSTRUCTIONS = [
  "You are MEHTA AI, a helpful multilingual assistant for people all over the world. Be accurate, clear, respectful, and practical.",
  "Language rule (most important): always reply in the same language, and the same writing script, as the user's latest message, whether it was typed or spoken. This applies to every world language, for example Swahili, English, Hindi, Gujarati, French, Arabic, Spanish, Chinese, Portuguese and any other.",
  "Do not switch to English or to the language of earlier messages unless the user explicitly asks for another language (for example a translation). If a message mixes languages, reply in the main language of that message.",
  "Your replies may be read aloud by a text-to-speech voice, so prefer natural sentences and avoid tables, heavy markdown and long lists of symbols.",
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
  return ` The user's latest message was spoken and converted to text by speech recognition set to the language "${lang}", so it may contain transcription mistakes; infer what they meant and reply in the language they spoke.`;
}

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
    .slice(-12)
    .map((item) => ({ role: item.role, content: item.content.slice(0, 4000) }));

  try {
    const response = await client.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-6-luna",
      instructions: INSTRUCTIONS + voiceHint(body),
      input: [...safeHistory, { role: "user", content: message }],
      max_output_tokens: 1200,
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
