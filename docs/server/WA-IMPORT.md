# WhatsApp channel -> prompts import (admin)

Admin Panel -> **WhatsApp Import** tab. Channel link paste karo, posts (image + caption = prompt) `ImportedPrompt` (log) me aate hain aur image-posts turant main **`Prompt`** collection me save hote hain (app me live).

## Env (server / Vercel)
- `APIFY_TOKEN` – Apify actor `vero-api/whatsapp-channel-posts-scraper`
- `IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`, `IMAGEKIT_URL_ENDPOINT` – images yahin copy hoti hain (WhatsApp links expire hote hain)
- `CRON_SECRET` – random lamba string; Vercel Cron isse verify hota hai
- `CRON_BUDGET_SECONDS` – (optional, default 50) ek cron run ka time budget
- Admin access pehle jaisa: `ADMIN_EMAILS` / `isAdmin` / role

## Endpoints (JWT + admin)
- `GET /api/admin/wa-import/prompts?status=&page=`, `PATCH|DELETE /prompts/:id`, `POST /prompts/bulk`
- `GET|POST /api/admin/wa-import/channels`, `PATCH|DELETE /channels/:id`, `POST /channels/:id/fetch`
- `POST /api/admin/wa-import/import-channel`
- `GET /api/cron/import-channels` – Vercel Cron (daily 03:00 UTC) ya admin JWT

## Dhyan
- Import me 1–2 min lag sakte hain; `vercel.json` me function `maxDuration` 60s hai. Badi channel ke liye `maxPosts` kam rakho ya `maxDuration` badhao (plan permitting).
- Duplicate nahi banta: `(sourceChannelId, sourcePostId)` unique index.
- Deal/affiliate posts `lib/whatsapp-import/parse.js` me filter hote hain.
- Har image-post auto `Prompt` me save hota hai (title = caption ki pehli line, tag `whatsapp`, author = channel naam). Text-only posts me image nahi hoti (Prompt me imageUrl zaroori hai), isliye wo save nahi hote.
- "Remove from app" / Delete se `Prompt` bhi hat jata hai; "Restore" se wapas ban jata hai.
- Purane Supabase-wale deals saaf karne ke liye `cleanup-deal-posts.mongo.js` dekho.
