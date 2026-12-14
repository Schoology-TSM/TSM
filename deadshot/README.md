# Deadshot Remake

An unofficial, fan-made recreation of [Deadshot.io](https://deadshot.io), the fast-paced browser FPS. It is written from scratch with [three.js](https://threejs.org) and renders everything as procedural low-poly geometry. There are no model, texture or audio files. You play single-player against bots.

## Running it

You need Node 18 or newer. The project has no npm dependencies; three.js is vendored in `vendor/three`.

```bash
npm start          # serves the game at http://localhost:8080
npm test           # unit tests (node --test)
```

Any static file server works too, for example `python3 -m http.server`. The page has to be served over HTTP because it uses ES modules. Opening `index.html` from disk won't work.

Play in a desktop browser with a keyboard and mouse. Click **Play**, then click **Click to play** to lock the mouse.

## Controls

These match Deadshot.io's defaults and can all be rebound in Settings.

| Action | Key |
| --- | --- |
| Move | W A S D |
| Jump | Space |
| Slide / crouch | Shift |
| Shoot | Left mouse |
| Aim down sights | Right mouse or L |
| Reload | R |
| Inspect weapon | F |
| Scoreboard | Tab |
| Chat | Enter |
| Pause | Esc or ~ |

### Movement tech

- **Slide:** press Shift while moving. The slide boosts you toward the keys you are holding and has a cooldown of about 1 second, counted from when the slide ends. If the slide can't start (on cooldown, or not moving), you crouch instead.
- **Slide jump:** jump during a slide to keep its speed.
- **Bunny hop:** jump again right as you land to skip ground friction.
- **Air strafe:** hold a strafe key and turn the mouse while airborne to bend your path (Quake-style air acceleration).
- **Shotgun jump:** with the Shotgun, look down and fire to launch yourself upward. It only affects vertical motion.

## What's in it

**Classes**

| Class | Magazine | Notes |
| --- | --- | --- |
| Assault Rifle | 30 | Most versatile; red dot sight |
| SMG | 40 | High fire rate, strong damage dropoff, holo sight |
| Shotgun | 2 | Double barrel, 13 pellets, damage depends on distance |
| Sniper | 3 | Bolt action, 100 damage, headshots always kill, high-magnification scope |
| Semi-Auto Sniper | 8 | Added in the September 2026 patch |

Health regenerates after a few seconds without taking damage. A kill is worth 100 points and a headshot adds 50.

**Modes:** Free For All, Team Deathmatch, Domination (A/B/C points), Hardpoint (rotating zone; +1 team score per player per second, 10 points per second for each player in the zone), Kill Confirmed, and Team Kill Confirmed.

**Maps**

| Map | Setting |
| --- | --- |
| Factory | Industrial hall, container yard, a long sniper lane |
| Refinery | The smallest map; tanks, pipes and a raised deck |
| Snowfall | Snowy town with narrow streets, a plaza and a church |
| Forest | Rolling hills, dense trees, two rock caves, a lookout tower |
| Vineyard | Vine rows around a stone winery at golden hour |
| Neo Tokyo | Underground subway with neon, parked trains and a bridge over the tracks |

**Dynamic weather** (from the September 2026 patch): each outdoor map drifts between states such as clear, overcast, rain, fog, snow and blizzard. Each state has its own particles, fog and ambient sound.

**Menus**

- **Quick Play:** picks a random map and mode, skipping anything you have banned (up to 2 maps and 2 modes).
- **Custom Game:** choose the map, mode, time limit (5, 10 or 20 min), bot count, bot difficulty and mutators. The mutators are Headshots Only, One Shot Kills, Low Gravity, Infinite Ammo, Speed Boost, No Regen, Big Heads and Snipers Only.
- **Locker:** equip skins per weapon. The 3D preview can be dragged to rotate.
- **Shop:** a 500-coin prize wheel with the wiki's odds (Uncommon 50%, Rare 37%, Epic 10%, Legendary 3%) and 6-for-1 trade-ups. Skins come in 5 qualities (Flawless, Clean, Scuffed, Worn, Rugged), and wear is drawn onto the skin texture.
- **Challenges:** 3 daily challenges (100 coins each) and 3 weekly challenges (250 coins each).
- **Leaderboard:** Kills and Wins, filtered by weekly, monthly or all time. It also shows your career stats.
- **Settings:** sensitivity (with separate ADS and scope multipliers), FOV, graphics quality, resolution scale, a static crosshair option, crosshair color and size, volume, and keybinds.

**In match:** the HUD has a dynamic crosshair, hitmarkers (headshot and kill variants), a killfeed, damage direction arcs, team scores or FFA leader, objective markers and teammate name tags. There is also a Tab scoreboard, chat, and a death screen where you can switch class before respawning. The match ends with a results screen showing XP, coins and challenge progress.

Your profile is saved in `localStorage`: coins, skins, stats, settings and challenge progress.

## How faithful is it?

**Taken from the Deadshot.io wikis and guides:**

- The class list and magazine sizes
- The shotgun's pellet count and the sniper's damage
- Slide behaviour and cooldown
- Controls
- The game modes and map list
- Hardpoint scoring and the headshot bonus
- Spawn selection, which scores spawn points by distance to enemies and whether enemies can see them
- The shop's odds, qualities and trade-up rules
- Challenge rewards
- The contents of the September 2026 patch

**Tuned by feel, because no published numbers exist:** fire rates, damage falloff, recoil, movement speeds, the map layouts, and the look of the UI.

Some things are deliberately not recreated:

- Online multiplayer and accounts
- Ranked play, which Deadshot removed in November 2024

The leaderboard is local, and its other entries are simulated players.

## Project layout

```
index.html, styles/main.css   page shell and all UI styling
server.js                     zero-dependency static server
vendor/three/                 three.js r186 (MIT)
src/main.js                   app bootstrap, game loop, pointer lock, match lifecycle
src/config/                   weapons, modes, maps, skins, challenges, bot names
src/engine/                   physics (AABB world, DDA raycast, terrain), nav grid (A*),
                              input, WebAudio synth, profile/storage, low-poly geometry,
                              procedural weapon/character models, skin textures, sky and weather
src/maps/                     map kit + the six maps
src/game/                     actor movement, player controller, viewmodel, bots, modes,
                              effects, match orchestration
src/ui/                       HUD, menus, 3D menu showroom
test/                         node:test suites for weapons, economy, physics/movement, maps
```

## Sources used for research

- [Deadshot.io wiki (Fandom)](https://deadshot-io.fandom.com/wiki/Deadshot_io_Wiki): Classes, Game Modes, Maps, Mechanics, Skins, Coins, Rankings, Advanced techniques
- [Deadshot.io wiki (Miraheze)](https://deadshotio.miraheze.org/wiki/Movement): Movement, Classes, Mechanics
- [Deadshot.io patch notes](https://deadshot.io/changelog.html)
- [iogameguide.com Deadshot.io guide](https://iogameguide.com/guides/deadshot-io-guide)
- [CrazyGames listing](https://www.crazygames.com/game/deadshot-io)

This project is not affiliated with or endorsed by the makers of Deadshot.io.
