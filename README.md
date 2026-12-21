# Desert Cut

A browser motorcycle game with a four-lap Desert Grand Prix and a separate
endless highway ride.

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
- R after a finish or crash: race or ride again.

## Desert Grand Prix

Pick one of eleven teams. You start as number 11 in the middle of a staggered
22-bike grid. Hold throttle during the three countdown tones to launch on
green. The clock starts at green. Crossing the grid line on launch does not
count as a lap.

Steering follows the 1.72 km circuit. Move left or right to pass and choose
your line. Brake when the speed cue appears. Carrying too much speed into a
corner pushes the bike wide and costs exit speed. Contact slows the trailing
rider without ending the race.

First across the line after four full laps wins. When you finish, remaining
riders are simulated to the flag for the full results table. Team selection
changes colors and team assignment. All bikes share one model and the same
player handling. Riders and liveries are fictional.

## Endless Highway

Amber arrows show which way a car is moving. Vehicles can drift across lane
dividers or switch lanes. Traffic gets tighter and lane changes become more
frequent as you ride. Hold brake to stop and use throttle to pull away.
Faster traffic passes from behind when you slow down. These passes earn no
points, and passing the same car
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

The circuit geometry is in `dist/circuit.js`, the simulation in `dist/race.js`,
the scene in `dist/race-view.js` and race UI in `dist/grand-prix.js`.
Physical phone performance has not been verified.

## Assets and dependencies

The game includes supplied third-party models and recordings. This repository
makes no claim of authorship or an open-source license for those assets.
Three.js retains its license in `dist/vendor/THREE-LICENSE.txt`.
