import express from "express";
import OpenAI from "openai";
import { clockContext } from "./lib/clock.mjs";
import { createWithWeather, WEATHER_INSTRUCTIONS } from "./lib/weather.mjs";
import { CORE_INSTRUCTIONS, replyTokenLimit } from "./lib/persona.mjs";
import { profileContext } from "./lib/profile.mjs";
import { toolHint, toolTokenLimit } from "./lib/tools.mjs";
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
      instructions: CORE_INSTRUCTIONS + WEATHER_INSTRUCTIONS + clockContext(req.body?.clock) + profileContext(req.body?.profile) + toolHint(req.body?.tool),
      input: [
        ...safeHistory,
        { role: "user", content: message }
      ],
      max_output_tokens: toolTokenLimit(req.body?.tool, replyTokenLimit(message, 900))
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

// Photo editing keeps pictures in Netlify Blobs, so it only runs on Netlify (netlify/functions/image.mjs).
app.post("/api/image", (_req, res) => {
  res.status(503).json({
    code: "image_api_missing",
    error: "Photo editing isn't connected on this server: it needs the Netlify deployment, where the image-editing API is provided by Netlify AI Gateway. Your photo was not changed."
  });
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`MEHTA AI is running on port ${PORT}`);
});
