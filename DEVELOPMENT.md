# Building and developing Black Sea Rush

Run the commands below from the repository root. See the [README](README.md) for playing the game and installing the public release.

## Build on Windows

Run these commands in PowerShell with Node.js 18 or later. The build uses Node’s standard library and takes no dependency installation.

~~~powershell
node .\tools\build.cjs
Invoke-Item -LiteralPath '.\dist\tizen\BlackSeaRush\index.html'
~~~

The package-ready directory is `dist/tizen/BlackSeaRush`. The build refreshes the embedded textures for both the source and packaged entry points, so either can open directly in a WebGL-enabled Windows browser. The packaged entry point also works offline inside the widget. See the [asset credits](ASSET-CREDITS.md) for individual sources, licenses, and changes.

The startup screen stays visible while textures load and WebGL prepares the course and vehicles. The main menu opens with its preview already rendered.

On touch devices, tap or hold either half of the race view to steer. Tap once and hold the second press on the same side to drift in that direction. Swipe up to use nitro. **Touch controls** defaults on when the device reports touch support and saves the choice from Settings. Keep **Auto accelerate** on for touch-only driving.

The renderer uses WebGL 1 and targets Samsung’s 2023 Tizen 7.0 / Chromium 94 baseline. The HUD is drawn at the screen’s CSS resolution, independently of the 3D drawing buffer. [Samsung TV web engine specifications](https://developer.samsung.com/smarttv/develop/specifications/web-engine-specifications.html)

Open **Settings** from the main menu or Pause. Cycle **Render resolution** through 960×540, 1280×720, 1920×1080, 2560×1440, and 3840×2160 as supported by the device. **Frame rate** selects a 30, 60, or 120 FPS cap. All three use the same 60 Hz simulation. Actual rendering is limited by the browser's refresh cadence and the device's performance. **Edge smoothing** switches FXAA on or off. **Motion blur** softens the scenery toward the edges at speed and grows stronger under nitro. **Race effects → Reduced** uses fewer wind streaks, smoke details, and particles. Wind remains visible if the device needs to render without the optional effects buffer.

The TV defaults to 720p and 30 FPS with FXAA and motion blur enabled. Explicit display preferences are saved. Performance depends on the device and browser display refresh.

The renderer animates rain and water during the countdown while the race clock is stopped. Weather freezes when paused and restarts with each event. Grass, sand, dirt, asphalt, and gravel use local repeating patterns, with mipmaps to soften distant detail. The scenery material does not set the car's grip or speed.

Constanța’s open verges use dry grass and low detail broadleaf trees. Tuzla mixes sparse grass with exposed chalk. Mamaia keeps sand and reeds along the shoreline, while Mangalia’s marina remains paved. [Constanța municipal planting examples](https://primaria-constanta.ro/stire-pmc/incepe-campania-de-plantare-de-primavara-in-municipiul-constanta/)

### Performance Mode

**Performance Mode** is an independent On/Off switch. It shortens view distance, reduces distant scenery and vehicle detail, uses simpler lighting and reflections, and caps minimap updates at 30 Hz. FXAA and motion blur use fewer texture samples when enabled. The mode disables smoke, airborne dust, and tire spray while keeping rain streaks, skid marks, collision sparks, and nitro effects. The mirror uses 256×62 at up to 20 Hz with the switch on and 480×116 at up to 30 Hz with it off. Settings and the race performance display show the switch state and effective mirror settings.

Resolution, FPS, FXAA, motion blur, and race effects each save independently. The older Performance preset loads with Performance Mode on. The older Quality and Custom selections load with the switch off. Existing individual choices carry over.

#### Q80C A/B check

| Test configuration | Performance Mode | Resolution | FPS target | FXAA | Motion blur | Race effects |
|---|---|---|---:|---|---|---|
| 60 FPS reference | On | 1920×1080 | 60 | Off | Off | Reduced |
| 30 FPS reference | Off | 1920×1080 | 30 | On | On | Full |

Turn on **Performance display** and run **Quick Race → Reverse Storm Elimination** in the **Harbour R** with each configuration. Follow the same line and use drift and nitro at the same points. Use the results overlay to compare FPS, p95, and intervals over 50 ms. The Q80C targets are p95 at or below 16.7 ms for the 60 FPS reference and 33.3 ms for the 30 FPS reference.

In repeated 14.3-second scripted Windows Chrome storm runs on a Radeon RX 7800 XT, v0.7.11 lowered average GPU render time by 9% with full effects and 11% with reduced effects at 1080p compared with v0.7.10. Performance Mode was enabled in both builds. CPU render submission averaged 24% less time with full effects and 9% less with reduced effects. The fixed 60 FPS cap applied to all runs. The physical Q80C remains untested.

## Inspect opponent tuning

Open the browser console with the game loaded. This example compares the first and fourth cars on the same event:

~~~js
const event = BSR.events.find(event => event.id === 'harbour-race');
for (const model of [BSR.carsCatalog[0], BSR.carsCatalog[3]]) {
  const { rivalTuning } = new BSR.Race(event, { model });
  console.log(model.id, rivalTuning);
}
~~~

The snapshot shows the course correction, the selected car's contribution to pace, effective circuit grip, and the final rival profile. Use `tuzla-ridge` as a reference. These values are set when a race starts and stay fixed as the field spreads out.

## Install with Apps2Samsung

Open Apps2Samsung on the PC, select the Q80C, and choose **Install → Install a file… → BlackSeaRush-v0.9.5.wgt**. Apps2Samsung signs the local widget with a certificate for your TV during installation. If your PC already connects through the installed TV-Store relay, use the same TV entry. [Apps2Samsung FAQ](https://github.com/Apps2Samsung/Apps2Samsung/wiki/FAQ)

Run `.\tools\package-wgt.ps1` from the project directory to rebuild the offline ZIP, unsigned widget, and their SHA-256 checksums in `dist\tizen`. The filenames use the version in `app\config.xml`.

## Set up the Q80C for sideloading with Tizen Studio

1. Install Tizen Studio for Windows. This guide uses the SDK root **C:\tizen-studio**. In Package Manager, install **Web CLI** from the Tizen SDK tools, plus **TV Extensions** and **Samsung Certificate Extension** from Extension SDK. Use Samsung Certificate Extension 2.0.73 or newer for certificate issuance. [Samsung TV SDK setup](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/installing-tv-sdk.html)
2. Put the TV and PC on the same local network. Run `ipconfig` on the PC and find the LAN adapter’s IPv4 address. Open **Apps** on the TV. Enter **12345** in the Apps panel or its settings panel using the remote or on-screen number keypad. Turn **Developer mode** on, enter the **PC’s IPv4 address**, confirm, and restart the TV. After restart, Apps should show **Develop Mode**. Find the **TV’s IP address** in its network settings. [Samsung TV device setup](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/tv-device.html)
3. In Tizen Studio, open **Tools → Device Manager → Remote Device Manager → +**. Add the **TV’s IP address** using port **26101** and switch its connection on. You can also connect with `sdb connect <TV-IP>`. If Device Manager reports an app-install permission error, Samsung documents **Permit to install applications** in the connected device filesystem’s context menu. [Samsung TV device setup](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/tv-device.html), [Samsung Tizen Studio FAQ](https://developer.samsung.com/smarttv/develop/faq/tizen-studio.html)
4. Open **Tools → Certificate Manager**. Select a Samsung TV profile whose distributor certificate already includes this Q80C’s DUID, or use **+ → Samsung → TV** to create one. Choose a profile name such as **BlackSeaRushTV**, sign in to Samsung, create or select the author certificate, and create the **Public** distributor certificate. On the DUID page, add the connected Q80C using **+** by its name or enter its DUID manually. Keep the profile, certificates, and passwords in Tizen Studio or another private location outside the project. Reuse the same author certificate when updating the installed app. [Samsung TV certificate guide](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/creating-certificates.html)

## Sign, install, and launch

From the project directory, set the SDK path and certificate profile name you used above. The signing script builds a fresh staging directory, invokes Samsung’s packager, and checks for both signature files before copying the widget to `dist\tizen\BlackSeaRush.wgt`.

~~~powershell
$sdk = 'C:\tizen-studio'
$profile = 'BlackSeaRushTV'
$tizen = Join-Path $sdk 'tools\ide\bin\tizen.bat'
$sdb = Join-Path $sdk 'tools\sdb.exe'
$dist = Join-Path (Get-Location).Path 'dist\tizen'

.\tools\sign-tizen.ps1 -SdkRoot $sdk -Profile $profile
& $sdb devices
$serial = Read-Host 'Enter the TV serial shown by sdb devices, including the port'
& $tizen install -s $serial --name BlackSeaRush.wgt -- $dist
& $tizen run -s $serial -p BsrQ80C001.BlackSeaRush
~~~

The signed widget path will be `dist/tizen/BlackSeaRush.wgt`. The launch command uses the application ID from `config.xml`. If Tizen CLI cannot see your profile, use its `cli-config` command to point **default profiles path** at the profile file used by Certificate Manager. [Samsung TV CLI packaging, installation and launch](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/command-line-interface.html)

The application ID is the same as v0.1. Use the same author certificate when updating it. The 8.50 km course keeps its personal best separate from the 4.25 km course.

## Blender authoring

The [Blender scene](<authoring/Black Sea Rush.blend>) contains the shared course, banked deck, major collision footprints, the Harbour R race coupe, and prop masters. The production scripts export the race coupe, baked road lighting, lamp and truck models, and ramp markers. The gameplay and editor snapshots derive their road and collision dimensions from `app/js/track.js` and `app/js/course-layout.js`.

The regular Windows build uses the checked-in artwork export. The game builds the extension from the shared track and layout, and the snapshot command below exports the full route for Blender. To re-export artwork, download the lamp GLB linked in the credits to your own asset directory as `street-lamp.glb`. Run the following from the project directory with Blender 4.5.

~~~powershell
$blender = 'C:\path\to\blender.exe'
$art = 'C:\path\to\source-glbs'
$snapshot = Join-Path $art 'course.json'
node .\tools\asset-prep\course-snapshot.cjs $snapshot
& $blender -b --python-exit-code 1 --python .\tools\asset-prep\blender_course.py -- $snapshot $art '.\app\js\course-art.js' '.\authoring\Black Sea Rush.blend'
node .\tools\build.cjs
~~~

To re-export vehicle meshes, download the pinned models and levels listed in [the credits](ASSET-CREDITS.md). Name each download `slug-1.glb` or `slug-2.glb` as listed in `tools/asset-prep/traffic_models.py`, including `supercar-v2-1.glb` and `supercar-v2-2.glb`. Run Blender in background mode with `--python tools/asset-prep/traffic_models.py -- <download directory> app/js/vehicle-asset.js`, then build.

To re-export the gantry crane, run `python tools/asset-prep/mesh.py <crane.glb> app/js/crane-asset.js` with NumPy, Pillow, and fast-simplification installed.
