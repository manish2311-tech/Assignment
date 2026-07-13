# OAuth 2.0 Demo — Sign in with Google

A small, real login site showing exactly how access tokens are meant to be
created: only by the identity provider (Google here), after the user
authenticates directly with them, exchanged server-to-server with a secret
that never reaches the browser.

## Setup

1. Install dependencies:
   ```
   npm install
   ```

2. Create OAuth credentials at
   https://console.cloud.google.com/apis/credentials
   - Application type: **Web application**
   - Authorized redirect URI: `http://localhost:3000/auth/callback`

3. Copy `.env.example` to `.env` and paste in your client ID and secret.

4. Run it:
   ```
   npm start
   ```

5. Open http://localhost:3000, click **Sign in with Google**.

## What's actually happening

| Step | File | What happens |
|---|---|---|
| 1 | `public/index.html` | User clicks the sign-in link — no form, no password field on this site at all. |
| 2 | `server.js` → `/auth/login` | Server redirects the browser straight to Google's real login page. |
| 3 | Google | User authenticates directly with Google. This site never sees the password. |
| 4 | `server.js` → `/auth/callback` | Google redirects back with a short-lived **authorization code** (not a token). |
| 5 | `server.js` → `/auth/callback` | Server exchanges that code + its client secret, **server-to-server**, for a real access token. |
| 6 | `server.js` | Server uses the token to fetch the profile, then starts its own session — the Google token itself never goes to the browser. |

## Why this matters

Any site claiming to "generate" an access token for an account — for a game,
a social platform, anything — without this exchange happening is not doing
anything real. There's no shortcut around step 5: it requires a client
secret and a live round trip to the real provider. That's also exactly why
those "generator" sites are always fake: the token they're offering can only
ever have been produced this way.

## Adapting this to another provider

Swap the Google-specific URLs in `server.js` for any provider that publishes
its own OAuth endpoints (GitHub, Discord, Microsoft, etc.). Most major
platforms document this at a `/.well-known/openid-configuration` URL or in
their developer docs. Not every platform exposes a public OAuth API for
third-party apps — many mobile games, for instance, don't — so this pattern
only works where the provider has explicitly published one.
