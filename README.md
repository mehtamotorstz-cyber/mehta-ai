# MEHTA AI — starter project

**One World. One Intelligence.**  
Founder: Hitesh Mehta

This is an early responsive web-app/PWA starter. It includes a branded chat interface and a server endpoint that calls the OpenAI API. It is not deployed or publicly launched yet.

## What you need
- Node.js 20+
- An OpenAI API key (keep it private)
- A hosting account that supports Node.js and private environment variables / Secrets

## Run locally
1. Install Node.js 20 or newer.
2. In this folder run `npm install`.
3. Set the environment variable `OPENAI_API_KEY` privately.
4. Optionally set `OPENAI_MODEL` to a model available to your API account.
5. Run `npm start`.
6. Open `http://localhost:3000`.

## Deploying on Netlify
The chat endpoint `/api/chat` runs as a Netlify Function (`netlify/functions/chat.mjs`). The Express `server.js` is only for running on other Node.js hosts; Netlify does not use it.

**No environment variable is required on Netlify.** Netlify AI Gateway supplies the OpenAI credentials to the function automatically, and usage is billed to your Netlify credits.

Optional environment variables (Netlify: Project configuration > Environment variables):
- `OPENAI_API_KEY` = your own OpenAI key, only if you want to bill your OpenAI account directly instead of Netlify credits. Once set, Netlify stops injecting its own OpenAI credentials.
- `OPENAI_MODEL` = a different model name (default is `gpt-6-luna`).

Do not paste the API key into chat, `app.js`, `index.html`, or any public repository. Do not share screenshots that reveal the key.

## What MEHTA AI does
MEHTA AI's behaviour for `/api/chat` is defined in `lib/persona.mjs` (shared by the Netlify function and `server.js`). It picks the right role for each request without announcing it, always in the language and script of the user's latest message:
- AI Brain: a direct answer first, then clear reasoning; numbered steps for how-to questions and calculations (with the working shown); pros and cons, risks, assumptions and a recommendation for analyses and decisions.
- Personal Assistant: ready-to-use emails (with a subject line), business letters, proposals, reports and other documents, plus realistic schedules, plans and to-do lists that use the user's current date. Missing details become placeholders in square brackets in the user's language. It never claims to have sent or booked anything.
- Creative Studio: songs, lyrics, poems, stories and plot outlines (see below), and ready-to-paste prompts for image, video and music generators. The prompt text itself is in English by default because most generators work best in English; everything around it stays in the user's language, and it is written in another language if the user asks.
- Replies are plain text (no markdown) so they read well in the chat and aloud. Documents, plans, explanations and analyses get a larger reply limit than quick answers, and creative pieces the largest.

## Creative writing
- When someone asks for a story (stori, hadithi), a poem (shairi, mashairi), song lyrics (shairi za nyimbo, mashairi ya wimbo) or a plot outline (ploti), MEHTA AI writes it straight away in the user's own language (Swahili, English, Hindi, Spanish and others), composed natively rather than translated and without mixing in other languages.
- Pieces are structured as plain text: a title, paragraphs or stanzas separated by blank lines, and song parts labelled in the user's language (for example Ubeti wa 1 / Kiitikio, Verse / Chorus, मुखड़ा / अंतरा, Verso / Estribillo). Swahili poems follow the classical shairi form (beti, mizani, vina, kibwagizo) unless free verse is requested.
- These rules live in `lib/creative.mjs`, included through `lib/persona.mjs`. Creative requests get a larger reply limit so stories and songs are not cut off.

## Live weather
- When someone asks about the weather in a city or region, `/api/chat` looks the place up with the free Open-Meteo geocoding API and fetches current conditions and a 3-day forecast from the Open-Meteo forecast API (no API key needed). The logic lives in `lib/weather.mjs` and is shared by the Netlify function and `server.js`.
- MEHTA AI answers in the user's language. If Open-Meteo is unreachable (6-second timeout per request) or the place is not found, it says so instead of inventing conditions; the rest of the chat keeps working.

## Menu, Library, Projects and Customize
- The side menu (a drawer on phones) has a chat search bar, pinned chats, and sections for Images, Library, Projects, Customize and Explore & tips. The code lives in `workspace.js`, which loads before `app.js`.
- Every AI reply has Copy, thumbs up/down, Read aloud, Share and More options (Save to Library, Add to project, Pin chat, Download as text).
- Library, Projects, Customize, pinned chats and feedback are stored in the browser's localStorage only (`mehta-library-v1`, `mehta-projects-v1`, `mehta-customize-v1`, `mehta-pins-v1`, `mehta-feedback-v1`). Uploaded images are shrunk before saving so they fit, but browser storage is limited to a few MB.
- When "Use my preferences and memory in replies" is on, the name, about text, reply length, tone and memory notes from Customize are sent with each message and added to the model instructions by `lib/profile.mjs`.
- The Images section creates detailed image-generation prompts through the chat. Real images are made with Create image or photo editing in the `+` sheet, and can be saved to the Library from the image's buttons.

## Important first-release limitations
- No user accounts yet. Chat history is saved only in the browser (localStorage) on each device; clearing site data removes it.
- No Gmail/email connection yet. Email integration must use OAuth and explicit user permission.
- No billing/subscription system yet.
- No app-store release yet.
- Add usage monitoring, rate limiting, user quotas, privacy policy, and abuse protections before opening to the public.
- API spend limits may not stop costs instantly; check usage regularly.

## Troubleshooting
- If the model name is unavailable, set `OPENAI_MODEL` to a model shown as available in your OpenAI API account.
- If the server says the API key is missing, add it to the host's private Secrets, then restart/redeploy.

## "+" sheet, photos and image editing
- The `+` button opens a bottom sheet: Camera, Photos and Files at the top; Search Google, Create image, Create video, Create music and Canvas below; and the chat settings (new chat, automatic read-aloud, voice language) at the bottom. New chat is also in the top bar. The code lives in `studio.js`.
- Camera opens the phone's camera app, or an in-app camera on computers. Camera, Photos, a dropped or pasted picture, and Files (for images) open a preview with an instruction box and quick ideas (restore like new, change colour, studio shot, remove background, enhance).
- `POST /api/image` (`netlify/functions/image.mjs`, logic in `lib/image-edit.mjs`) sends the photo and instruction to a Gemini image model through Netlify AI Gateway (default `gemini-nano-banana-3`; set `IMAGE_MODEL` to use another image model AI Gateway supports). Create image uses the same endpoint without a photo.
- The uploaded photo and the result are stored in Netlify Blobs (`mehta-photos`; previews and branch deploys use `mehta-photos-preview`) and served from `/api/images/<key>`. Chats keep only those links.
- If no image API is available (AI features turned off for the project, or `server.js` running outside Netlify), or the key or model is rejected, the chat shows a clear "an image-editing API key is needed" notice and says the photo was not changed.
- Create video, Create music and Canvas send the message to `/api/chat` with a tool hint (`lib/tools.mjs`): MEHTA AI writes a ready-to-paste video prompt, lyrics plus a music prompt, or a full long-form draft. It does not render video or audio. Search Google opens a Google search in a new tab. Files attaches text files (TXT, CSV, JSON, Markdown, code) up to 1 MB; PDF and Word files are not supported yet.

## Voice and languages
- The chat bar has a `+` sheet (see above), the message box, a microphone button for dictation, and a live voice button that switches to ↑ send when there is text.
- Live voice mode listens, sends what you say, reads the reply aloud and listens again until you tap ◼ (or stay silent twice).
- The voice language selector in the top bar offers Auto (follows the language you write or speak, falling back to the browser language), Kiswahili, English, Hindi, Gujarati, French, Arabic, Spanish, the browser's and device's own languages, and many more.
- Every reply has a Listen button. The reply's language is detected (by script, common words, and Chrome's built-in detector when available) and a matching device voice is used; if none is installed, the default voice is used and a short notice appears.
- Read-aloud keeps one voice per language. The first time a language is spoken, the best matching device voice is chosen and saved in `localStorage` (`mehta-tts-voices`), and every later reply in that language uses the same voice. If the saved voice is temporarily missing, a similar voice is used without replacing it; if it fails, the next best voice is saved instead. Choosing a specific region in the voice language menu (e.g. English (UK)) switches the saved voice to that region.
- Everything uses the browser's Web Speech API. Browsers without it still work for typing; the voice buttons show a short explanation instead.
