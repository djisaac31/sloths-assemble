# Sloths Assemble

A responsive game homepage with a cartoon sloth, account creation, login, and persistent account storage.

## Play

The exploration minimap shows nearby terrain and marks camp in yellow. The camp compass gives a relative direction. Hold **Shift** or toggle **Sprint** to run while stamina lasts. The Sloth Dex can search by name and filter by rarity.

In battle, **Hold Position** clears the selected unit’s current movement or target. It will defend against nearby enemies without chasing and take 20% less incoming damage. The unit stays committed for at least 10 seconds, and **Move All** skips it until the timer ends.

The **Leaderboard** tracks wins and actual damage dealt in completed account-to-account PvP matches. Guest and AI practice activity is excluded. The rankings switch to a new season at 00:00 UTC on the first of each month.

On Render, keep using the same service and disk with `DATA_DIR` set to the disk's exact mount path (the included blueprint uses `/var/data`). Startup fails if the mount is missing, so a deploy cannot silently use temporary account storage. Accounts, worlds, and completed rankings are stored on that disk.

Each biome has a terrain challenge. Avoid Canopy Camp’s brambles, use dry lanes through Deep Moss, time the stepping stones in Moonlit Falls, and leave the exposed ridge when gusts hit Alfred’s Summit.

Open the **Sloth Dex** and select **Pin to Journal** to track a species or fusion. The journal shows habitats and which fusion parents you still need in the same world. Account pins sync to the server. Guest pins stay in the current browser.

In PvP, hold the central lookout uncontested for three seconds to capture it. Your units near a lookout you own deal 25% more basic attack damage.

Explorers start with 100 HP. Aggressive sloths attack at close range. Defensive sloths retaliate when struck. Rest at the starting spot to recover, or return there at full health after a knockout.

The PvP objective is the enemy treehouse. Select a unit and click the enemy treehouse to attack it. Each treehouse starts with 300 HP. If all your units are defeated while your treehouse is standing, your first lineup unit returns after 12 seconds.

### Sloth Squad PvP

Choose **AI Practice** for a private treehouse battle against Easy, Normal, or Hard AI. Easy gives you more setup time, Normal contests the lookout, and Hard uses abilities and responds to threats near its treehouse. Use **Practice Again** after the recap for a rematch at the same difficulty.

The Sloth Deck supports up to six named lineups per account. During battle, use the number keys to select units, **Move All** to issue a team move order, and **Full screen** to expand the arena. The timer stops at victory. The recap shows both treehouses, lookout control, and the units that dealt the most damage.

Both players need accounts and collected sloths in their signed-in worlds. The host chooses 1–10 battle slots per player and shares the five-character code. The other player enters it on **Join**. Each slot holds one solo sloth or one squad of 2–10 sloths. A squad moves and fights as one unit and can use all of its members’ abilities. Select sloths in the **Sloth Deck**, add them to your lineup, and press **Ready**. The match starts automatically once both players are ready.

Click your unit, then the ground or an enemy to give orders. Choose an ability from the selector and press **Use ability**. Fire Breath damages nearby enemies, Quick Dash speeds up movement, Guard reduces damage taken, Healing Mist restores HP to nearby allies, Vine Snare slows nearby enemies, and Rally boosts nearby allies’ attack damage.

Rooms and battles run on the server and expire after inactivity or a restart. Accounts, worlds, and sloth collections use the existing persistent storage.

Each species has its own ability, visible in its stats and the squad picker. Crownclasp uses **Crown Slam** to damage and briefly stun nearby enemies. Alfred uses **Alfred’s Blessing** to heal and protect nearby allies.

Select **Full screen** above the game view. Defeat four sloths in Canopy Camp to unlock Mossy Heights, five there to unlock Moonlit Falls, and six there to unlock Alfred’s Summit.

Open **Battle Shop** to choose a saved world, buy food and armour packs, and select a sloth to feed or equip. Each world has its own coins and inventory. PvP uses those upgrades when you press Ready with that sloth in your lineup. Selling a sloth returns its armour to the bag. The Sloth Dex keeps track of total defeats, including sloths you sold.
Use **Combine** to feed your sloths and save named squads of 2–10 owned sloths. In a PvP room, click a saved squad in the Sloth Deck to add it as one battle unit.

The Dex contains 60 sloth species. Each world has 85 resident sloths and up to 64 bonus encounters, plus seven fusion recipes. For example, fuse Slothcorn and Speedy Sloth into Unisloth. Fusion uses both wild parents, returns their armour to your bag, and adds a hybrid that can join your squads. Hybrids cannot be used as parents.

Ultra sits between Epic and Legendary. Elsa, Isabella, and Twinbloom share a rarity above Supreme King. Isaac, Giulio, Bob, George, and Rubix Cube share Isaac rarity. Alfred is the only Alfred-tier sloth. Existing worlds keep their original seeded bonus-roll tables and still get the expanded resident roster.

Use the **Biome Portal** to travel. New saves unlock portals by defeating the required number of sloths and finding the listed rarity. Older saves keep their original count-based unlock requirements. Select **Roll Wild Spawn** to summon a random encounter in the current biome’s starting clearing. Expand **Spawn chances for this biome** to see its odds. Defeat the current rolled encounter before rolling another.

Each food pack gives one randomly selected food. Open **Contents and odds** to see every rarity’s chance and possible drops. The Fettuccine Alfredo Pack has 16 foods across eight rarities. Armour packs show their guaranteed items and bonus chance. Rewards are saved when you buy the pack. Select **Open Pack** to see what you received.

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
