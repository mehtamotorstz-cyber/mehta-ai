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

## Deploying
Deploy this folder to a Node.js host. In the host's private environment variables / Secrets, add:
- `OPENAI_API_KEY` = your private API key
- `OPENAI_MODEL` = a model name available to your API project (default in this starter is `gpt-6-luna`)

Do not paste the API key into chat, `public/app.js`, `public/index.html`, or any public repository. Do not share screenshots that reveal the key.

## Important first-release limitations
- No user accounts or saved chat history yet.
- No Gmail/email connection yet. Email integration must use OAuth and explicit user permission.
- No billing/subscription system yet.
- No app-store release yet.
- Add usage monitoring, rate limiting, user quotas, privacy policy, and abuse protections before opening to the public.
- API spend limits may not stop costs instantly; check usage regularly.

## Troubleshooting
- If the model name is unavailable, set `OPENAI_MODEL` to a model shown as available in your OpenAI API account.
- If the server says the API key is missing, add it to the host's private Secrets, then restart/redeploy.
