# RC League

A fast arcade hybrid of RC racing and soccer — think Rocket League, but your rig is a
radio-controlled truck or buggy. Built with plain Three.js (no build step, no bundler),
runs entirely in the browser, and deploys automatically to GitHub Pages.

Live at **https://rcleague.litdecals.com** (once the DNS step below is done).

## Playing

- **W / ↑** throttle, **S / ↓** reverse/brake, **A/D / ← →** steer
- **Shift** boost, **Space** jump (press twice in the air for a flip), **Ctrl** drift
- **C** toggle chase-cam / ball-cam, **Esc** pause

Pick your car in the Garage: 7 flagship-style models each from Arrma, Losi, Kyosho and
Traxxas (28 total), each with its own speed/acceleration/handling/boost/armor stats and a
body shape matching its real-world class (monster truck, buggy, truggy, short course,
stadium truck, rock crawler, drag, van). This is an unofficial fan project — it is not
affiliated with or endorsed by any of those brands; model names are used as flavor only.

Match rules: score more goals than the AI before the clock runs out. Boost pads refill
your meter (big corner pads = full, small pads = partial). Hit the opposing car at high
speed while boosting to demolish it and send it back to its own net.

## Project layout

```
index.html              Single-page app shell (menu, garage, HUD, leaderboard, etc.)
css/style.css           All styling
js/
  cars.js               The 28-car roster + stats
  carModel.js           Procedural 3D car builder (no external model files)
  arena.js               Pitch, goals, boost pads, stadium lighting
  physics.js             Arcade car + ball physics (self-contained, no physics engine)
  ai.js                  Opponent AI driver
  game.js                 Match engine: scene, camera, HUD data, match flow
  particles.js           Boost trails / goal confetti
  garage.js, ui wiring in main.js
  leaderboard.js         Global leaderboard (kvdb.io) with a local-storage fallback
assets/vendor/           Vendored three.js (no runtime CDN dependency)
.github/workflows/deploy.yml   Auto-deploys to GitHub Pages on every push to main
CNAME                    Custom domain for GitHub Pages
```

## Leaderboard

The leaderboard is global out of the box — no account, API key, or setup step required.
Scores are stored in a small public JSON bucket on [kvdb.io](https://kvdb.io), a free,
keyless key-value store; every player's browser reads and writes the same bucket
(`js/leaderboard.js`), so everyone sees the same ranked list. Players type their name on
the setup screen (or on the match-end screen before submitting), with an optional profile
photo.

If the remote store can't be reached for any reason, the game falls back automatically to
a per-browser local leaderboard so submitting a score never fails outright.

## Hosting & custom domain

This repo deploys itself: every push to `main` runs
`.github/workflows/deploy.yml`, which publishes the whole site to GitHub Pages. No build
step, no npm install — it's static files served as-is.

**One-time step required from a repo owner:** GitHub does not allow a repository's own
Actions workflow to create a *brand-new* Pages site (it can update an existing one, but
not create the first one — that needs the Settings UI or an admin-level token the
workflow isn't given). So the very first time, go to **Settings → Pages** on the repo and
set **Source** to **GitHub Actions**. After that one click, every future push to `main`
deploys automatically — no further manual steps, ever.

To make **rcleague.litdecals.com** point here, add this DNS record at your domain
registrar/DNS provider for `litdecals.com`:

| Type  | Name      | Value                          |
|-------|-----------|---------------------------------|
| CNAME | `rcleague`| `beyonditconsulting-glitc.github.io` |

(If your DNS provider doesn't allow a CNAME on a subdomain alongside other records, an
`ALIAS`/`ANAME` record with the same value works too.) GitHub Pages is already configured
for this custom domain on the repo side (see the `CNAME` file) — once DNS resolves,
GitHub issues an HTTPS certificate for it automatically (can take up to ~an hour).

## Adding more cars

Add an entry to `CARS` in `js/cars.js` (id, brand, model, chassisType, color, scale,
stats) — the garage list, preview, and in-match model all pick it up automatically.
`chassisType` must be one of the classes defined in `js/carModel.js`'s `CLASS_CONFIG`.
