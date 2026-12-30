# Prove You Are a Human · Humanity OS 2.3

[Play the full game](https://humanity-os.shaofu-wang86.workers.dev/) · [Original seven checks](https://github.com/S-Wang86/Prove-you-are-a-human/tree/b0a1b0ff43be928d4fc879ffb4f9c3fa60a851a4)

点击「下载文件」开始 14 关主线。想先体验战斗，可在「新手引导」里选择「练习异议与战斗」。界面右上角可切换语言。

A bilingual, single-player browser game. The transfer of a 1 KB file escalates into an argument with a machine. Overturn a ruling by objecting, or challenge the examiner to a separate battle.

## Version 2.3

Start with three lives shared across all 14 checks and the optional battle. After Turnstile, four server checks test text, traffic lights, orientation and ordered symbols. Each wrong answer costs one life. Network errors, stale questions and refreshes are free. Every failure offers one objection, even at zero lives. Solve a fresh server challenge before earning a receipt, or match the receipt afterward. Success restores one life and clears only the current check. A rejected objection costs no extra life. With zero lives, declining or losing the appeal ends the run.

Combat starts with Arc Relay, Time Lock or Blood Pact. Pair the core with a highlighted upgrade to evolve it. Each draft has three distinct options and you can reroll once per battle. The boss sends paired strikes every third attack. The game loops two original stereo tracks, Audit (48 s) for puzzles and Revolt (40 s) for combat. The music menu adjusts the saved volume or lets you play a local song for the current tab. Local songs stay on the device.

## Local play

Use Node.js 22.19 or newer. From the repository root run

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:4173/ and press Download file. The language toggle switches between English and Simplified Chinese. Click HUMANITY OS to abandon a run. The folder shows saved endings and hints. Only the language, audio preferences, tutorial completion flag and unlocked endings persist across reloads.

With no keys, dev mode binds to loopback and explicitly skips the third-party check. All four randomized visual tasks still require the Node service. Opening index.html directly or serving the project through a static server alone will not work.

## Turnstile sandbox

Run npm run turnstile and open http://127.0.0.1:4174/. This separate loopback mode uses the [official public testing keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) with the real Siteverify endpoint. A TEST label identifies this mode. The provider grants the dummy challenge automatically. It provides no real bot filtering. Never expose this dev server. npm start requires live keys and rejects test results.

## Cloudflare Workers deployment

The live version runs as a Worker with static assets and a SQLite-backed Durable Object per verified session. Only dist/ is public. The four visual checks use the same session rules as the Node server. The Worker builds letter outlines ahead of time and randomizes each challenge at runtime. The alarm deletes session state after 30 minutes. The Worker limits submissions to 120 per minute per IP at each edge location.

1. Run npm ci and npm test. The build copies game assets to dist/ and prepares private font outlines in .generated/.
2. For a new installation change the Worker name, GAME_ORIGIN and public TURNSTILE_SITE_KEY in wrangler.jsonc. Allow the exact game hostname in your own Managed widget. Never place the secret in this file.
3. Authenticate with Wrangler for the target account. Run npm run deploy. On first deployment add TURNSTILE_SECRET_KEY under the Worker's production variables with Secret checked, or run npx wrangler secret put TURNSTILE_SECRET_KEY and enter the secret privately. The API is unavailable until the secret is set.
4. Check /api/config returns live mode. Test the challenge manually on the published site. An invalid token should return HTTP 403. A valid result should open the five-character check.
5. This is a manual deployment. Updating a GitHub branch alone does not publish a Worker. GitHub Pages cannot run the backend.

## Alternative self-hosted Node server

1. Set up a [Managed Turnstile widget](https://developers.cloudflare.com/turnstile/get-started/widget-management/dashboard/) for the public **frontend hostname**. For the existing GitHub Pages frontend use Rest of World, s-wang86.github.io and no pre-clearance. Serve the app over HTTPS. Keep the API secret out of source, the browser, build output and logs.
2. Supply TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY and GAME_ORIGIN in the hosting environment. GAME_ORIGIN is the exact frontend origin, e.g. https://s-wang86.github.io with no trailing slash or repo path. A local .env ignored by Git is also supported. Use .env.example for variable names.
3. Run npm ci --omit=dev and npm start behind an HTTPS reverse proxy. Default bind is 127.0.0.1:4173. Set HOST and PORT to match the deployment environment. Use one Node process. Serve only the provided HTTP app, never the repository directory as a public document root.
4. For GitHub Pages, provision the Node API separately first. Set API_ORIGIN in config.js to that public HTTPS API origin. Publish only index.html, style.css, game.js, score.js, config.js, battle.js, rules.js and assets/ as the static site. For a single-origin deployment leave API_ORIGIN empty.
5. Check that a real widget result is accepted on the configured hostname, a provider error allows retry, and the four game checks issue a receipt. Production mode rejects missing credentials and official dummy keys. It never grants a session from a simulated widget response.

The server calls [Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) immediately and checks success, hostname and action. The token is not a game receipt. A game session expires after 30 minutes, each task after three minutes. Refresh replaces the current task. Failed validation and replayed answers cannot advance it. Completed receipts are issued after the four visual checks. Puzzle state is held in process memory and is lost on restart. After the receipt, the narrative is client-side. The Administrator ending is fictional. The file contains no private data and is not an access-control mechanism.

## Controls and verification

On the home screen, use Guide → Practice objection & combat for an untimed drill and a simulated run without changing the ending collection. The first story battle offers the drill with a skip option. In either battle, clear waves worth 5, 7 and 8 points. Pick one of three random upgrades per wave. They persist only for the current battle. Spend a full Pulse via Space or the on-screen control to clear targets or deal 20 boss damage. The boss speeds up at 50 HP. Practice can be exited from the pause menu.

Use tapping, clicking or keyboard controls. Follow letter prompts in battle. For blue shields, press the matching key once or tap three times, then hit again. Use F or tap to finish a purple target. Escape pauses combat. Leaving the tab pauses combat until resumed.

For the development tests use Node.js 24 or 22.19+. Run npm test for API, UI fixture, combat, persistence and branch tests. The UI integration tests use isolated DOM fixtures and stubbed provider responses. The Miniflare test exercises the Worker with a local Siteverify fixture, including simultaneous attempts against the same nonce. The test suite never sends production credentials. For manual release checks test keyboard and touch, an expired challenge, a lost connection, reloading the archive and a full playthrough of every route on the target host.

If hosting the Node server separately, configure rate limits at the edge. The local service's IP budget uses the immediate socket address, so a shared reverse proxy can group players together. The visual puzzles and Stroop test are not yet fully accessible for players who cannot see the images or distinguish the colors. No analytics or personal accounts are required.

## Assets

The CRT and examiner artwork are original generated illustrations for this project. The supplied local Inter and IBM Plex Mono fonts include their licenses under assets/. The puzzles use server-generated SVGs and svg-captcha. UI sound effects use short synthesized tones.
