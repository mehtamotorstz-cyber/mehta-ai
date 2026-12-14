import express from "express";
import OpenAI from "openai";
import { clockContext } from "./lib/clock.mjs";
import { createWithWeather, WEATHER_INSTRUCTIONS } from "./lib/weather.mjs";
import { CREATIVE_INSTRUCTIONS, CREATIVE_MAX_OUTPUT_TOKENS, isCreativeRequest } from "./lib/creative.mjs";
import path from "path";
import { fileURLToPath } from "url";

const app = express();
const PORT = process.env.PORT || 3000;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    app: "MEHTA AI",
    aiConfigured: Boolean(process.env.OPENAI_API_KEY)
  });
});

app.post("/api/chat", async (req, res) => {
  try {
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    const history = Array.isArray(req.body?.history) ? req.body.history : [];

    if (!message) {
      return res.status(400).json({ error: "Andika ujumbe kwanza." });
    }
    if (message.length > 8000) {
      return res.status(413).json({ error: "Ujumbe ni mrefu sana. Tafadhali ufupishe." });
    }
    if (!process.env.OPENAI_API_KEY) {
      return res.status(503).json({
        error: "MEHTA AI bado haijaunganishwa na API key. Msimamizi anahitaji kuweka OPENAI_API_KEY kwenye Secrets za server."
      });
    }

    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const safeHistory = history
      .filter(item =>
        item &&
        (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string"
      )
      .slice(-24)
      .map(item => ({ role: item.role, content: item.content.slice(0, 4000) }));

    const model = process.env.OPENAI_MODEL || "gpt-6-luna";
    const response = await createWithWeather(client, {
      model,
      instructions:
        "You are MEHTA AI, a helpful multilingual assistant. Be accurate, clear, respectful, and practical. Reply in exactly the language and writing script of the user's latest message, whether typed or spoken; never decide it from earlier messages, and switch immediately when the user switches. Write the whole reply naturally in that one language without mixing in other languages or adding translations, except for names, code, quoted text or a translation the user asked for. Do not claim to have performed actions you have not performed. For high-impact topics, explain uncertainty and encourage appropriate professional help." +
        CREATIVE_INSTRUCTIONS +
        WEATHER_INSTRUCTIONS +
        clockContext(req.body?.clock),
      input: [
        ...safeHistory,
        { role: "user", content: message }
      ],
      max_output_tokens: isCreativeRequest(message) ? CREATIVE_MAX_OUTPUT_TOKENS : 900
    });

    res.json({ reply: response.output_text || "Samahani, sijapata jibu. Jaribu tena." });
  } catch (error) {
    console.error("MEHTA AI request failed:", error?.message || error);
    const status = error?.status && Number.isInteger(error.status) ? error.status : 500;
    res.status(status).json({
      error: status === 401
        ? "API key haijakubaliwa. Msimamizi akague Secrets za server."
        : status === 429
          ? "Matumizi au kiwango cha API kimefikia kikomo. Tafadhali jaribu baadaye."
          : "Kumetokea hitilafu wakati wa kupata jibu. Tafadhali jaribu tena."
    });
  }
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`MEHTA AI is running on port ${PORT}`);
});
