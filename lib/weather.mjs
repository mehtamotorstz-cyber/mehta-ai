// Live weather lookup for MEHTA AI using the free Open-Meteo APIs (no API key needed):
//   geocoding: https://geocoding-api.open-meteo.com/v1/search
//   forecast:  https://api.open-meteo.com/v1/forecast
// The model gets a `get_weather` function tool. When it calls it, the server looks the place up,
// fetches current conditions plus a short daily forecast, and hands the result back to the model,
// which then answers in the user's own language. Every network problem is turned into a small
// error object instead of an exception, so chat keeps working when Open-Meteo is unreachable.

const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const REQUEST_TIMEOUT_MS = 6000;
const MAX_TOOL_ROUNDS = 3;

export const WEATHER_TOOL = {
  type: "function",
  name: "get_weather",
  description:
    "Get live current weather conditions and a 3-day forecast for a city, town or region anywhere in the world. " +
    "Call it whenever the user asks about the weather, temperature, rain, wind, humidity or similar for a place, " +
    "including the user's own city if they named it earlier in the conversation. Call it once per place.",
  strict: true,
  parameters: {
    type: "object",
    properties: {
      place: {
        type: "string",
        description:
          "Only the name of the city, town or region, without the country, ideally in English or its common local " +
          "Latin-script form (for example \"Dar es Salaam\", \"Mumbai\", \"Kilimanjaro\", \"New York\"). Translate names " +
          "the user wrote in another script (for example \"मुंबई\" becomes \"Mumbai\").",
      },
      country_code: {
        type: ["string", "null"],
        description: "ISO 3166-1 alpha-2 country code to disambiguate (for example \"TZ\", \"IN\", \"US\"), or null if unknown.",
      },
      region: {
        type: ["string", "null"],
        description: "State, province or region name to disambiguate (for example \"Gujarat\", \"Texas\"), or null.",
      },
    },
    required: ["place", "country_code", "region"],
    additionalProperties: false,
  },
};

export const WEATHER_INSTRUCTIONS =
  " Live weather: you have a get_weather tool that returns real current conditions from Open-Meteo. Whenever the user asks about the weather or temperature, rain, wind or similar for a city or region, call it instead of guessing; never invent weather numbers. " +
  "If the user asks about the weather without naming a place and no place is clear from the conversation, ask which city or region they mean. " +
  "Reply naturally and briefly in the user's language: the place, the current condition, the temperature (and feels-like if notably different), and anything useful such as rain chance, wind or today's high and low; mention later days only if asked. Translate the condition into the user's language and use °C and km/h unless the user prefers other units. " +
  "If the tool returns an error such as place_not_found, say you could not find that place and ask them to check the name or add the country. If it returns weather_service_unavailable, say that live weather cannot be fetched right now and suggest trying again later; do not give made-up conditions. Do not mention Open-Meteo, tools or APIs unless asked.";

// WMO weather interpretation codes used by Open-Meteo.
const WMO = {
  0: "clear sky", 1: "mainly clear", 2: "partly cloudy", 3: "overcast",
  45: "fog", 48: "freezing fog",
  51: "light drizzle", 53: "moderate drizzle", 55: "dense drizzle",
  56: "light freezing drizzle", 57: "dense freezing drizzle",
  61: "light rain", 63: "moderate rain", 65: "heavy rain",
  66: "light freezing rain", 67: "heavy freezing rain",
  71: "light snow", 73: "moderate snow", 75: "heavy snow", 77: "snow grains",
  80: "light rain showers", 81: "moderate rain showers", 82: "violent rain showers",
  85: "light snow showers", 86: "heavy snow showers",
  95: "thunderstorm", 96: "thunderstorm with light hail", 99: "thunderstorm with heavy hail",
};
const describeCode = (code) => WMO[code] ?? "unknown";

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const compass = (deg) => (Number.isFinite(deg) ? COMPASS[Math.round(deg / 45) % 8] : null);

const cleanText = (value, max) =>
  typeof value === "string" ? value.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "";

async function getJson(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    const error = new Error(`HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

async function geocode(name, countryCode) {
  const url = new URL(GEOCODING_URL);
  url.searchParams.set("name", name);
  url.searchParams.set("count", "10");
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");
  if (countryCode) url.searchParams.set("countryCode", countryCode);
  const data = await getJson(url);
  return Array.isArray(data?.results) ? data.results : [];
}

const norm = (s) => (typeof s === "string" ? s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase() : "");

// Prefers a result in the requested region, then the most populated match.
function pickPlace(results, region) {
  if (!results.length) return null;
  const wanted = norm(region);
  if (wanted) {
    const inRegion = results.find((r) =>
      [r.admin1, r.admin2, r.admin3, r.country].some((a) => a && (norm(a).includes(wanted) || wanted.includes(norm(a))))
    );
    if (inRegion) return inRegion;
  }
  return results[0];
}

async function findPlace(place, countryCode, region) {
  // The geocoder matches place names only, so "Arusha, Tanzania" must become "Arusha".
  const candidates = [place, place.split(",")[0]]
    .map((s) => s.trim())
    .filter((s, i, all) => s.length >= 2 && all.indexOf(s) === i);
  for (const name of candidates) {
    let results = await geocode(name, countryCode);
    if (!results.length && countryCode) results = await geocode(name, null);
    const picked = pickPlace(results, region);
    if (picked) return picked;
  }
  return null;
}

async function fetchForecast(lat, lon) {
  const url = new URL(FORECAST_URL);
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set(
    "current",
    "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day"
  );
  url.searchParams.set(
    "daily",
    "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,uv_index_max,sunrise,sunset"
  );
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("forecast_days", "3");
  return getJson(url);
}

// Runs one get_weather call. Always resolves; failures become { error, message }.
export async function getWeather(args) {
  const place = cleanText(args?.place, 100);
  const countryCode = /^[a-z]{2}$/i.test(args?.country_code ?? "") ? args.country_code.toUpperCase() : null;
  const region = cleanText(args?.region, 100) || null;
  if (!place) return { error: "missing_place", message: "No place name was given." };

  let location;
  try {
    location = await findPlace(place, countryCode, region);
  } catch (error) {
    console.error("Weather geocoding failed:", error?.name, error?.message);
    return { error: "weather_service_unavailable", message: "The weather service could not be reached." };
  }
  if (!location) {
    return { error: "place_not_found", message: `No place called "${place}" was found.` };
  }

  let data;
  try {
    data = await fetchForecast(location.latitude, location.longitude);
  } catch (error) {
    console.error("Weather forecast failed:", error?.name, error?.message);
    return { error: "weather_service_unavailable", message: "The weather service could not be reached." };
  }

  const c = data?.current;
  if (!c || !Number.isFinite(c.temperature_2m)) {
    return { error: "weather_service_unavailable", message: "The weather service returned no data." };
  }
  const u = data.current_units || {};
  const d = data.daily || {};
  const daily = Array.isArray(d.time)
    ? d.time.map((date, i) => ({
        date,
        condition: describeCode(d.weather_code?.[i]),
        high: d.temperature_2m_max?.[i],
        low: d.temperature_2m_min?.[i],
        precipitation_chance_percent: d.precipitation_probability_max?.[i] ?? null,
        precipitation_mm: d.precipitation_sum?.[i] ?? null,
        uv_index_max: d.uv_index_max?.[i] ?? null,
        sunrise: d.sunrise?.[i]?.slice(11) ?? null,
        sunset: d.sunset?.[i]?.slice(11) ?? null,
      }))
    : [];

  return {
    location: {
      name: location.name,
      region: location.admin1 || null,
      country: location.country || null,
      latitude: location.latitude,
      longitude: location.longitude,
      timezone: data.timezone || location.timezone || null,
    },
    observed_at_local_time: c.time || null,
    current: {
      condition: describeCode(c.weather_code),
      is_day: c.is_day === 1,
      temperature: c.temperature_2m,
      feels_like: c.apparent_temperature ?? null,
      humidity_percent: c.relative_humidity_2m ?? null,
      cloud_cover_percent: c.cloud_cover ?? null,
      precipitation_mm: c.precipitation ?? null,
      wind_speed: c.wind_speed_10m ?? null,
      wind_gusts: c.wind_gusts_10m ?? null,
      wind_from: compass(c.wind_direction_10m),
    },
    units: {
      temperature: u.temperature_2m || "°C",
      wind_speed: u.wind_speed_10m || "km/h",
      precipitation: u.precipitation || "mm",
    },
    daily_forecast: daily,
  };
}

async function runToolCall(call) {
  if (call.name !== WEATHER_TOOL.name) {
    return { error: "unknown_tool", message: `Tool ${call.name} is not available.` };
  }
  let args;
  try {
    args = JSON.parse(call.arguments || "{}");
  } catch {
    return { error: "invalid_arguments", message: "The tool arguments were not valid JSON." };
  }
  return getWeather(args);
}

// Calls the Responses API with the weather tool and resolves any get_weather calls the model makes.
// Returns the final response. `params` are the usual responses.create params (model, instructions, input, ...).
export async function createWithWeather(client, params) {
  const input = [...params.input];
  const request = { ...params, tools: [...(params.tools || []), WEATHER_TOOL] };

  let response;
  try {
    response = await client.responses.create({ ...request, input });
  } catch (error) {
    // If the tool itself is rejected, answer without live weather rather than failing the chat.
    if (error?.status !== 400) throw error;
    console.error("Chat with weather tool rejected, retrying without it:", error?.message);
    return client.responses.create(params);
  }
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const calls = (response.output || []).filter((item) => item.type === "function_call");
    if (!calls.length) return response;

    const results = await Promise.all(calls.map(runToolCall));
    input.push(...response.output);
    calls.forEach((call, i) => {
      input.push({ type: "function_call_output", call_id: call.call_id, output: JSON.stringify(results[i]) });
    });

    // On the last round, stop offering the tool so the model has to answer with what it has.
    const last = round === MAX_TOOL_ROUNDS - 1;
    response = await client.responses.create({ ...request, input, ...(last ? { tool_choice: "none" } : {}) });
  }
  return response;
}
