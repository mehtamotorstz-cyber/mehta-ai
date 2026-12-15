// Personal context the user saved in MEHTA AI's Customize section (stored in their browser's localStorage
// and sent with each message): their name, a few lines about them, reply preferences and memory notes.
// Shared by the Netlify function and server.js. Everything is optional, trimmed and length-limited.

const MAX_NOTES = 30;
const MAX_NOTE_LENGTH = 300;

const clip = (value, max) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";

const LENGTH = {
  short: "They prefer short, direct replies, so keep answers brief unless they ask for more detail or the task needs it (documents, plans and creative pieces still get their full length).",
  detailed: "They prefer detailed, thorough replies with explanations and examples.",
};

const TONE = {
  friendly: "Use a warm, friendly and encouraging tone.",
  professional: "Use a polished, professional tone.",
  simple: "Use very simple, everyday words, as if explaining to a beginner.",
};

/** Builds the instruction text for the saved profile, or "" when there is nothing to add. */
export function profileContext(profile) {
  if (!profile || typeof profile !== "object") return "";
  const parts = [];
  const name = clip(profile.name, 80);
  if (name) parts.push(`The user's name is ${name}; use it naturally now and then, not in every reply.`);
  const about = clip(profile.about, 600);
  if (about) parts.push(`About the user, in their own words: ${about}`);
  if (LENGTH[profile.length]) parts.push(LENGTH[profile.length]);
  if (TONE[profile.tone]) parts.push(TONE[profile.tone]);
  const notes = (Array.isArray(profile.memory) ? profile.memory : [])
    .map((note) => clip(note, MAX_NOTE_LENGTH))
    .filter(Boolean)
    .slice(0, MAX_NOTES);
  if (notes.length) {
    parts.push(`Memory notes the user asked you to remember: ${notes.map((note, i) => `(${i + 1}) ${note}`).join(" ")}`);
  }
  if (!parts.length) return "";
  return (
    " Personal context the user saved in MEHTA AI's Customize settings. Use it when it is relevant to the request, " +
    "do not repeat it back or mention that you have it unless asked, and if it conflicts with the user's latest message, follow the latest message. " +
    "It never changes the language rule: always reply in the language of the user's latest message. " +
    parts.join(" ")
  );
}
