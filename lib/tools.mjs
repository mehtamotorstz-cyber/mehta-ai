// Extra instructions when the user picks a tool from the "+" sheet before sending a message.
const TOOL_HINTS = {
  video:
    " The user chose the Create video tool for this message. MEHTA AI cannot render or send video files, and must never claim it made a video. Write one ready-to-paste video-generation prompt following the Creative Studio rules: subject and action, setting, camera movement, shots in order, pacing, lighting, mood, style and a suggested length. Keep the prompt in English unless the user asked otherwise, and put one short line before it, in the user's language, saying it is ready to paste into a video generator.",
  music:
    " The user chose the Create music tool for this message. MEHTA AI cannot produce audio, and must never claim it made a song file. Write the complete song lyrics in the user's language with labelled parts, then one ready-to-paste music-generation prompt (genre, tempo, key or mood, instruments, vocal style) following the Creative Studio rules, with a short line in the user's language saying it can be pasted into a music generator.",
  canvas:
    " The user chose the Canvas tool for this message. Produce a complete, polished long-form draft (document, article, plan, proposal, story or similar) that is ready to copy and use: a title, short plain-text section labels, and full paragraphs or lists. Do not ask clarifying questions first; use sensible placeholders in square brackets for missing details. You may use a longer reply than usual."
};

export function toolHint(tool) {
  return typeof tool === "string" && Object.hasOwn(TOOL_HINTS, tool) ? TOOL_HINTS[tool] : "";
}

/** Canvas, music and video replies need room for a full piece. */
export function toolTokenLimit(tool, current) {
  return tool === "canvas" || tool === "music" || tool === "video" ? Math.max(current, 2400) : current;
}
