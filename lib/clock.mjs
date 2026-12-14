// Builds a "current date and time" note for the model from the clock info the browser sends
// with each /api/chat request: { now: ISO string, timeZone: IANA name, offsetMinutes: number }.

// If the device clock is off by more than this, the server's own clock is used instead
// (still shown in the user's timezone).
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

function validTimeZone(value) {
  if (typeof value !== "string" || !value || value.length > 64) return null;
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

function formatOffset(minutes) {
  const sign = minutes < 0 ? "-" : "+";
  const abs = Math.abs(minutes);
  return `UTC${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}

// The UTC offset (in minutes) of a timezone at a given instant.
function offsetOf(timeZone, date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(date).map((p) => [p.type, p.value])
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

function describe(date, timeZone) {
  const fmt = (options) => new Intl.DateTimeFormat("en-US", { timeZone, ...options }).format(date);
  const weekday = fmt({ weekday: "long" });
  const longDate = fmt({ year: "numeric", month: "long", day: "numeric" });
  const time24 = fmt({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const time12 = fmt({ hour: "numeric", minute: "2-digit", hour12: true });
  const isoDate = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  return { weekday, longDate, time24, time12, isoDate };
}

export function clockContext(clock, serverNow = new Date()) {
  const reported = typeof clock?.now === "string" ? new Date(clock.now) : null;
  const deviceOk = reported && !Number.isNaN(reported.getTime()) && Math.abs(reported - serverNow) <= MAX_CLOCK_SKEW_MS;
  const now = deviceOk ? reported : serverNow;

  const timeZone = validTimeZone(clock?.timeZone);
  const rawOffset = Number(clock?.offsetMinutes);
  const offsetValid = Number.isInteger(rawOffset) && Math.abs(rawOffset) <= 14 * 60;

  const utc = describe(now, "UTC");
  const utcLine = `The current UTC time is ${utc.weekday}, ${utc.longDate} (${utc.isoDate}), ${utc.time24}.`;

  let local;
  let zoneLabel;
  if (timeZone) {
    local = describe(now, timeZone);
    zoneLabel = `${timeZone} (${formatOffset(offsetOf(timeZone, now))})`;
  } else if (offsetValid) {
    local = describe(new Date(now.getTime() + rawOffset * 60000), "UTC");
    zoneLabel = formatOffset(rawOffset);
  }

  const rules =
    " Use this whenever the user asks about the current time, day, date, month or year, or about anything relative to now (for example 'tomorrow', 'next Monday', 'how many days until…', 'how old is someone born in…', greetings like good morning or good evening). Never guess the date from your training data or from earlier messages in the conversation: they may be from earlier days or times, and this information replaces them. For the time in another city or country, convert from the UTC time above, taking daylight saving time into account. Give times and dates naturally in the user's language and in the style usual for that language, and do not mention that this information was provided to you.";

  if (!local) {
    return ` Current date and time: the user's timezone is unknown. ${utcLine} If the user asks for their local time, give the UTC time and say you do not know their timezone.${rules}`;
  }
  return ` Current date and time for the user, from their device: it is ${local.weekday}, ${local.longDate} (${local.isoDate}), ${local.time24} (${local.time12}) in their timezone ${zoneLabel}. ${utcLine}${rules}`;
}
