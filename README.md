# Black Sea Rush

Black Sea Rush is an offline 3D arcade racer set on fictional roads along Romania’s Black Sea coast. Race through Constanța’s port, drift across Mamaia’s beach circuit, take the cliff-road shortcut in Tuzla, and dive into Mangalia’s lit underpass at night.

[Game website](https://blacksearush.naetech.ro/) · [Latest release](https://github.com/nmd-113/BlackSeaRush/releases/latest)

![Black Sea Rush main menu at sunset](captures/v0.9.3/main-menu.jpg)

## Play

- **Desktop browser.** Download `BlackSeaRush-v0.9.5.zip` from the release, extract it, and open `index.html` in a WebGL-enabled browser. The extracted game works offline and needs no installation.
- **Samsung TV.** Download `BlackSeaRush-v0.9.5.wgt`. With Apps2Samsung on your PC and its TV connection set up, select your TV and choose **Install → Install a file…**. Select the downloaded widget. Apps2Samsung signs the package for your TV during installation. Black Sea Rush targets the Samsung Q80C and Tizen 7.0. [Apps2Samsung FAQ](https://github.com/Apps2Samsung/Apps2Samsung/wiki/FAQ)

Start with **Campaign** to unlock the next event by earning at least one star. Qualifying in all four events opens the next chapter and unlocks its car. **Quick Race** gives immediate access to every track, event, and car and keeps its records separate. Progress, best times, paints, and settings are stored locally.

## Tracks and cars

| Chapter | Course | Highlights |
| --- | --- | --- |
| Constanța Waterfront | 8.50 km sprint | Waterfront, container port, dirt shortcuts, and a stunt ramp |
| Mamaia Sun & Sand Circuit | 3.50 km loop | Sand, gravel, beach-club chicanes, and boardwalk jumps |
| Tuzla Cliff Run | 4.80 km sprint | Rolling cliff road, lighthouse bend, and a service-road jump |
| Mangalia After Dark | 4.00 km loop | Hotel boulevard, marina promenade, and a lit underpass |

The 16 events include sprints, circuit races, time trials, elimination, and a points race. Civilian cars, buses, trucks, and motorcycles share the main roads, including in solo time trials. Weather varies by event from sun and sunset to heavy rain and night.

Choose from the **Tomis RS**, **Balkan Bullet**, **Harbour R**, and **Vesper R**. Each has its own handling and five selectable paints. The racing HUD includes a navigation-style minimap and a live rearview mirror.

## Controls

| Action | Samsung remote | Keyboard | Gamepad |
| --- | --- | --- | --- |
| Steer | Left / Right | Left / Right or A / D | Left stick or D-pad |
| Drift | Double-tap a direction and hold the second press | Same gesture with Left / Right or A / D | Double-tap the D-pad or flick the stick twice, then hold |
| Accelerate with auto-accelerate off | Hold Up | Hold Up or W | Hold RT or D-pad Up |
| Toggle nitro | OK | Enter or Space | A |
| Pause / back | Back | Escape or Backspace | B, or Start to pause |

Auto-accelerate starts enabled. Drift, draft close behind a rival, land jumps cleanly, and collect nitro bottles to build charge. Barrel rolls earn an extra jump reward. Toggle nitro on to spend the charge, or toggle it off to save the rest.

**Settings** includes render resolution, a 30 / 60 / 120 FPS cap, FXAA, motion blur, race effects, auto-accelerate, touch controls, sounds, and music. **Performance Mode** reduces scene detail and costly effects. Actual frame rate depends on your device.

With **Touch controls** enabled, tap or hold either half of the race screen to steer. For a drift, tap once and hold the second press on the same side. Swipe up to use nitro. Keep **Auto accelerate** on when driving with touch alone.

## Screenshots

| Constanța Waterfront | Mamaia Sun & Sand Circuit |
| --- | --- |
| ![Racing on the Constanța waterfront at sunset](captures/v0.9.3/constanta-waterfront.jpg) | ![Racing on Mamaia’s sand circuit in daylight](captures/v0.9.3/mamaia-sand-circuit.jpg) |

| Tuzla Cliff Run | Mangalia After Dark |
| --- | --- |
| ![Racing along the cliffs at Tuzla](captures/v0.9.3/tuzla-cliff-run.jpg) | ![Racing through Mangalia’s underpass at night](captures/v0.9.3/mangalia-underpass.jpg) |

![The garage with Vesper R selected](captures/v0.9.3/garage.jpg)

## Build from source

Run `node tools/build.cjs` from the repository root with Node.js 18 or later. Open `dist/tizen/BlackSeaRush/index.html` to play the build. On Windows, run `./tools/package-wgt.ps1` in PowerShell to build the versioned offline `.zip`, unsigned `.wgt`, and SHA-256 checksums in `dist/tizen`.

## Release notes

### v0.9.5

- Added invisible touchscreen steering, drift, and nitro gestures with a saved Settings switch.
- Refined rival pace in Constanța and Mamaia, improved nitro pickup detection during jumps, and corrected the approach to Tuzla’s left-side stunt ramp.
- Fixed flickering building windows, refined coastal terrain and vegetation, and animated rain during the countdown.
- Reduced first-use rendering work and fixed the race-start HUD hitch reproduced in desktop Chromium. Improved cleanup after graphics setup failures and short audio cues.

### v0.9.4

- Rebalanced car progression, campaign opponents, and traffic while keeping events challenging across car choices.
- Refined drift control and nitro rewards, and tuned car-aware nitro pickup placement.
- Added more expressive action camera, motion blur, and wind effects, with stronger effects under nitro.

[Development and TV signing guide](DEVELOPMENT.md) · [Technical audit](TECHNICAL-AUDIT.md) · [Asset and soundtrack credits](ASSET-CREDITS.md) · [Mamaia design notes](MAMAIA-CIRCUIT.md) · [Tuzla and Mangalia design notes](COAST-CHAPTERS.md)
