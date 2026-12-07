# Sloths Assemble

A responsive game homepage with a cartoon sloth, account creation, login, and persistent account storage.

## Play

Select **Play** on the homepage. Name a world and choose **Start Game**, or choose a world under **Continue Game**. You can have up to 12 separate worlds. Account saves are stored on the server. Guest saves stay in the current browser.

Use WASD to walk and the mouse or arrow keys to turn. Aim at a nearby sloth and click or press Space. After three hits, it joins your collection. Use **Save & return** to keep your current position and return to the world list.

## Run locally

1. Install Node.js 20 or newer.
2. Run `npm start`.
3. Open `http://localhost:3000` in your browser. Use this address so the sign-up form can reach the Node server.

No third-party packages are required.

## Upload to GitHub yourself

Unzip the download. Upload the extracted files and the `public` folder, keeping their names and layout. Your GitHub repository should show `package.json`, `server.js`, and `render.yaml` at its top level.

## Set up Render yourself

1. In Render, choose **New → Blueprint** and select your GitHub repository.
2. Review the paid service and disk before applying the included `render.yaml`.
3. When the deployment is live, open the service URL and use **Log in or sign up**.

For manual setup instead, create a **Web Service** with the Node runtime, build command `npm install`, start command `npm start`, and health check path `/api/health`. Attach a paid persistent disk mounted at `/var/data`, set `DATA_DIR=/var/data` and `NODE_ENV=production`, and create a private random value for `SESSION_SECRET`. Keep the account data and secret out of GitHub.

The blueprint creates a paid 0.5 CPU / 512 MB web service, a persistent disk at `/var/data`, and a generated session secret. User accounts are stored on that disk. Passwords are never stored directly; the server stores salted PBKDF2 hashes.

Render requires a paid web-service plan for persistent disks. This is what keeps accounts from disappearing after a redeploy or restart.
