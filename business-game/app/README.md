# Android app (Capacitor, landscape)

Needs Node 22, Android Studio (JDK 21) and a public HTTPS URL for the API.

1. `client/.env.production`:

       VITE_API_URL=https://YOUR-SERVER.onrender.com/api

2. Server environment on Render (keep your web origin in the list too):

       CLIENT_ORIGIN=https://YOUR-WEB-SITE,https://localhost

   `https://localhost` is the origin the Android app sends.
3. Build and open:

       cd client
       npm install
       cd ../app
       npm install
       npm run sync
       npm run open

4. In Android Studio press Run, or Build > Build APK(s).

The app lives in `app/`; its screens come from `client/`.
Run `npm run sync` (inside `app/`) again after every client change.
