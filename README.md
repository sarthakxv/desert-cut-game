# Desert Cut

A browser motorcycle game set on a desert highway. Dodge traffic, collect near
misses, and beat your best distance.

## Run

```sh
npm run dev
```

Open http://localhost:5173. Python 3 serves the game; Node.js runs the tests.
No build step or dependency installation is needed to play: Three.js is vendored
in `dist/vendor`, together with its MIT license.

## Controls

- A/D or Left/Right: steer.
- W or Up: throttle.
- S, Down, or Space: brake.
- P or Escape: pause or resume.
- F toggles fullscreen where supported. M toggles sound.
- Settings and pause include saved master, engine and effects volume controls.
- Touch steering and pedals appear on coarse-pointer devices.
- R after a crash: ride again.

## Traffic and scoring

Amber arrows show which way a car is moving. Vehicles can drift across lane
dividers or switch lanes. Traffic gets tighter and lane changes become more
frequent as you ride. Hold brake to stop and use throttle to pull away.
Faster traffic passes from behind
when you slow down. These passes earn no points, and passing the same car
again after braking cannot earn a second reward.

A close pass earns 100 points. Chain consecutive close passes to earn 200,
300, 400 and then 500 points per pass. A wide pass resets the multiplier.
The chain can keep growing past 5×. Best distance and longest chain are
saved in the browser after a crash, restart or return to the main menu.

## Development

The static game lives in `dist/`. Gameplay, controls, simulation, and sound are
separate JavaScript modules. Models and sound effects live in `dist/assets/`.

```sh
npm test
```

Optional geometry checks require the packages in `tools/requirements.txt`:

```sh
python3 tools/check_assets.py
python3 tools/check_road.py
```

The current prototype includes one route and motorcycle, traffic, collision and
near-miss detection, pause/resume, and speed-sensitive audio. Progression, more
routes and motorcycles, and multiplayer are future development. Physical phone
performance has not been verified.

## Assets and dependencies

The game includes supplied third-party models and recordings. This repository
makes no claim of authorship or an open-source license for those assets.
Three.js retains its license in `dist/vendor/THREE-LICENSE.txt`.
