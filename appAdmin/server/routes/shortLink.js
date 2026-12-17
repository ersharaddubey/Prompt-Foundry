import express from 'express';

const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.promptfoundry.app';
const router = express.Router();

// Short refer link: /api/r/<profileId> -> Play Store, keeping the install referrer.
router.get('/:code', (req, res) => {
  const code = /^[a-z0-9_.]{3,24}$/.test(req.params.code) ? req.params.code : '';
  res.redirect(302, code ? `${PLAY_URL}&referrer=${encodeURIComponent(`ref=${code}`)}` : PLAY_URL);
});

export default router;
