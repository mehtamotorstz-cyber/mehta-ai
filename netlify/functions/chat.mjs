import OpenAI from "openai";

// Credentials come from Netlify AI Gateway automatically (OPENAI_API_KEY + OPENAI_BASE_URL).
// If you set your own OPENAI_API_KEY in Netlify, that key is used instead.
const client = new OpenAI();

const INSTRUCTIONS =
  "You are MEHTA AI, a helpful multilingual assistant. Be accurate, clear, respectful, and practical. Reply in the language used by the user unless they request another language. Do not claim to have performed actions you have not performed. For high-impact topics, explain uncertainty and encourage appropriate professional help.";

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
      instructions: INSTRUCTIONS,
      input: [...safeHistory, { role: "user", content: message }],
      max_output_tokens: 900,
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
