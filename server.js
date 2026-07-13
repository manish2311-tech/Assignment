// server.js
//
// A minimal, real implementation of the OAuth 2.0 "Authorization Code" flow
// using "Sign in with Google" as the identity provider.
//
// This is the legitimate way access tokens work: they are only ever issued
// by the provider (Google) after the user authenticates directly with the
// provider, and only exchanged server-to-server using a client secret that
// never touches the browser. There is no way to "generate" a token for an
// account you don't control — that gap is exactly what scam "token
// generator" sites pretend doesn't exist.
//
// Run:
//   1. npm install
//   2. Copy .env.example to .env and fill in your own Google OAuth credentials
//      (create them at https://console.cloud.google.com/apis/credentials)
//   3. npm start
//   4. Open http://localhost:3000

const express = require("express");
const session = require("express-session");
const crypto = require("crypto");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const REDIRECT_URI = process.env.REDIRECT_URI || `http://localhost:${PORT}/auth/callback`;

app.use(express.static("public"));
app.use(
  session({
    secret: process.env.SESSION_SECRET || "dev-only-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: "lax" },
  })
);

// Step 1: user clicks "Sign in with Google" -> we redirect them to Google.
// We never see their password. We only ever redirect them to Google's own
// login page and wait for Google to redirect back to us.
app.get("/auth/login", (req, res) => {
  if (!GOOGLE_CLIENT_ID) {
    return res
      .status(500)
      .send("Missing GOOGLE_CLIENT_ID. Set it in your .env file first.");
  }

  // CSRF protection: a random "state" value we can verify on callback.
  const state = crypto.randomBytes(16).toString("hex");
  req.session.oauthState = state;

  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    scope: "openid email profile",
    state,
    access_type: "online",
    prompt: "select_account",
  });

  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

// Step 2: Google redirects back here with a temporary authorization code
// (not an access token). We exchange that code, server-to-server, using
// our client secret, for a real access token + ID token.
app.get("/auth/callback", async (req, res) => {
  const { code, state } = req.query;

  if (!code) {
    return res.status(400).send("Missing authorization code from Google.");
  }
  if (!state || state !== req.session.oauthState) {
    return res.status(400).send("Invalid state parameter — possible CSRF attempt.");
  }
  delete req.session.oauthState;

  try {
    // This is the one and only place an access token is created: a direct,
    // server-to-server call to Google's token endpoint, authenticated with
    // our client secret. Nothing on the client side can shortcut this step.
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: REDIRECT_URI,
        grant_type: "authorization_code",
      }),
    });

    const tokens = await tokenResponse.json();

    if (!tokenResponse.ok) {
      console.error("Token exchange failed:", tokens);
      return res.status(400).send("Token exchange with Google failed.");
    }

    // Use the access token to fetch the user's basic profile.
    const profileResponse = await fetch(
      "https://www.googleapis.com/oauth2/v2/userinfo",
      { headers: { Authorization: `Bearer ${tokens.access_token}` } }
    );
    const profile = await profileResponse.json();

    // We issue our OWN session for the frontend. The Google access token
    // stays server-side and is never sent to the browser.
    req.session.user = {
      name: profile.name,
      email: profile.email,
      picture: profile.picture,
    };

    res.redirect("/dashboard.html");
  } catch (err) {
    console.error(err);
    res.status(500).send("Something went wrong during sign-in.");
  }
});

// A protected endpoint: only reachable if our own session says the user
// completed the real Google login above.
app.get("/api/me", (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({ error: "Not signed in." });
  }
  res.json(req.session.user);
});

app.post("/auth/logout", (req, res) => {
  req.session.destroy(() => res.redirect("/"));
});

app.listen(PORT, () => {
  console.log(`OAuth demo running at http://localhost:${PORT}`);
});
