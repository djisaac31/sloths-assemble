# Sloths Assemble on Render

The free Node web service uses PostgreSQL for logins, saved worlds, lineups, journals, and monthly rankings. It needs no attached Render disk. Reuse the same database and schema for future updates.

1. Extract the ZIP and upload its contents to the root of your existing GitHub repository.
2. On your existing Render Node Web Service set the build command to `npm ci`, start command to `npm start`, and health check path to `/api/health`.
3. Under **Environment**, set `NODE_ENV` to `production` and set `DATABASE_URL` to the connection string of a durable PostgreSQL database. Use your provider's SSL settings. Keep the connection string in Render's environment settings.
4. Deploy the new commit. Open `/api/health` and confirm it reports `"storage":"postgres"`. Return to the homepage and click **Log in or sign up**.

If the homepage shows guest mode, open `/api/health`. If it reports `"storage":"guest-only"`, the running deployment lacks a database connection setting. In the existing service's **Environment** page, set `DATABASE_URL` to the connection string for the database that holds your accounts, remove any old `GUEST_ONLY` entry, and choose **Save and deploy**. A Blueprint file in GitHub does not set the secret on a manually configured service.

Free Render Postgres expires after 30 days. Choose a database without that deadline for long-term saves. The game creates its table automatically on first use. Guest worlds remain in the browser's guest profile. Existing accounts on a different database or disk require a separate migration. A server restart may require players to log in again.

For a free local copy of existing progress, sign in while the database is available, open **Continue Game**, and choose **Copy account worlds to this browser**. Sign out from **Home** to use those worlds. Existing browser copies are kept, and browser saves stay with this browser profile and site address.

Use Node 20 or later for local play. Run `npm ci` and `npm start`. Local mode uses the existing JSON save format unless `DATABASE_URL` is set.

## Browser saves and shared rankings

Continue Game offers **Export saves** and **Import saves into this browser**. Imports keep existing worlds and give conflicting copies new IDs. Browser worlds use the same storage key as earlier releases.

Set `LEADERBOARD_DATABASE_URL` for the shared leaderboard. It reads the same monthly ranking records as older versions if pointed at the existing database. Browser play works with that setting omitted or while rankings are offline. The free PostgreSQL expiry still applies to any rankings stored there.

Existing deployments using `DATABASE_URL` can temporarily keep it so players can export their account worlds or copy them to browser storage. Once players have their saves, remove `DATABASE_URL` and deploy again to stop using PostgreSQL for accounts. Keep the same web service address to retain browser saves. Ranked online matches still use server accounts for player identity. A server with a persistent `DATA_DIR` can keep those accounts on disk and store rankings in PostgreSQL only. A free Render web service without account storage supports browser play and can display existing shared rankings.
