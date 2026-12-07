# Sloths Assemble

A responsive game homepage with a cartoon sloth, account creation, login, and persistent account storage.

## Play

### Sloth Squad PvP

Both players need accounts and collected sloths in their signed-in worlds. The host chooses 1–10 battle slots per player and shares the five-character code. The other player enters it on **Join**. Each slot holds one solo sloth or one squad of 2–10 sloths. A squad moves and fights as one unit and can use all of its members’ abilities. Select sloths in the **Sloth Deck**, add them to your lineup, and press **Ready**. The match starts automatically once both players are ready.

Click your unit, then the ground or an enemy to give orders. Choose an ability from the selector and press **Use ability**. Fire Breath damages nearby enemies, Quick Dash speeds up movement, Guard reduces damage taken, Healing Mist restores HP to nearby allies, Vine Snare slows nearby enemies, and Rally boosts nearby allies’ attack damage.

Rooms and battles run on the server and expire after inactivity or a restart. Accounts, worlds, and sloth collections use the existing persistent storage.

Each species has its own ability, visible in its stats and the squad picker. Crownclasp uses **Crown Slam** to damage and briefly stun nearby enemies. Alfred uses **Alfred’s Blessing** to heal and protect nearby allies.

Defeat six sloths in Moonlit Falls to unlock Alfred’s Summit. The Armour Shop sells three packs for coins. Select an owned sloth to equip a piece, see its updated stats, or return the armour to your bag. Selling a sloth returns its armour to the bag.

Select **Full screen** above the game view. Defeat four sloths in Canopy Camp to unlock Mossy Heights, then five there to unlock Moonlit Falls. Each world has its own coins, sloths, and food. Select a sloth in the game's collection to see its stats, feed it, or sell it. The separate Sloth Collection page lists owned sloths and tracks total defeats, including sloths you sold.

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
