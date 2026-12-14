import express from 'express';

const router = express.Router();

// Public landing page behind "Invite Friends". Change APP_DOWNLOAD_URL (APK or Play Store link)
// on the server at any time; links already shared keep working.
router.get('/:profileId', (req, res) => {
  const id = /^[a-z0-9_.]{3,24}$/.test(req.params.profileId) ? req.params.profileId : '';
  const url = String(process.env.APP_DOWNLOAD_URL || '').trim();
  const download = /^https:\/\/[^"'<>\s]+$/.test(url)
    ? `<a href="${url}">Download app</a>`
    : '<p>The download link is not available yet.</p>';
  res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Join me on Prompt Foundry</title>
<style>body{font-family:system-ui,sans-serif;text-align:center;padding:48px 20px;color:#111;background:#f7f7f7}
a{display:inline-block;background:#111;color:#fff;padding:14px 28px;border-radius:12px;text-decoration:none}</style></head>
<body><h1>Prompt Foundry</h1><p>Create and explore AI images.</p>
${id ? `<p>After installing, add me as a friend: <b>@${id}</b></p>` : ''}${download}</body></html>`);
});

export default router;
