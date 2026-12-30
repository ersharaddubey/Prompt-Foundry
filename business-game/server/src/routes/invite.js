import express from "express";

// Invite link: opens the app if installed, otherwise the Play Store.
const PKG = "com.promptfoundry.app";
const PLAY_URL = `https://play.google.com/store/apps/details?id=${PKG}`;
const router = express.Router();

router.get("/:code", (req, res) => {
  const code = /^[A-F0-9]{6}$/i.test(req.params.code) ? req.params.code.toUpperCase() : "";
  if (!code) return res.redirect(302, PLAY_URL);
  if (!/android/i.test(req.get("user-agent") || "")) return res.redirect(302, `/?room=${code}`);
  const open = `intent://business-game?room=${code}#Intent;scheme=somyalaya;package=${PKG};S.browser_fallback_url=${encodeURIComponent(PLAY_URL)};end`;
  res.set("Content-Security-Policy", "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'");
  res.type("html").send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Prompt Foundry invite</title>
<body style="font-family:sans-serif;text-align:center;padding:40px 20px">
<h2>Room ${code}</h2>
<p><a href="${open}" style="display:inline-block;padding:14px 24px;background:#111;color:#fff;border-radius:10px;text-decoration:none">Game kholo</a></p>
<p>If you don’t have the app, the Play Store will open. After installing, open this link again.</p>
<script>location.href=${JSON.stringify(open)}</script>`);
});

export default router;
