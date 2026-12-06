# Tuzla Cliff Run and Mangalia After Dark

## Eight new events

| Chapter | Event | Route and field |
|---|---|---|
| 3 · Tuzla | Ridge Run | 4.80 km forward sprint, clear, eight cars |
| 3 · Tuzla | Last Light | 4.80 km forward solo run, sunset. Star targets are 1:18.00, 1:10.00, and 1:04.50 |
| 3 · Tuzla | Climb Back | 4.80 km reverse sprint, overcast, eight cars. Service jump closed |
| 3 · Tuzla | Cliffside Showdown | 4.80 km forward sprint, rain, eight cars. Strongest Tuzla rivals |
| 4 · Mangalia | Boulevard Brawl | Two 4.00 km laps, dusk, eight cars |
| 4 · Mangalia | Underpass Attack | Two 4.00 km solo laps at night. Star targets are 2:07.00, 1:53.00, and 1:43.00 |
| 4 · Mangalia | Marina Reverse | Two 4.00 km reverse laps in rain at night, eight cars. Underpass closed |
| 4 · Mangalia | Last Car Under the Lights | Night elimination, eleven cars. First cut at 0:32, then every 18 seconds to 3:14 |

Earn at least one star in all four Mamaia events to open Tuzla. Qualify in all four Tuzla events to open Mangalia. The four existing car unlocks and event IDs carry over from earlier saves. Quick Race opens all events and keeps its records separate.

## Routes

- Tuzla climbs the Coastal Ridge, passes the linked bends of the White Cliffs, splits at Lighthouse Cut, and drops through the Cove Descent. The service lane takes the inside of the bend. Its ramp clears a 12 m recessed channel. The reverse route has a signed concrete closure and a guardrail at the main road’s collision edge. In the scripted segment from 2,775 m to 3,470 m at equal starting speed, the clean jump took 10.28 seconds to the main road’s 10.38.
- Mangalia runs from the Hotel Boulevard through the Marina Promenade and Seafront Split to the Quayside Finish. A concrete divider keeps the branches physically separate. They use the same increasing race station and checkpoints, with actual travel distance accounting for the corner offset. The controlled test through the split and merge took about 12.63 seconds on either branch with empty boost input. Starting with charge and using boost on the boulevard cut its time to 10.32 seconds. Rivals pick a route for each lap and can abandon a blocked tunnel entry before the divider. The reverse route uses the signed and guarded boulevard merge.

## Assets and rendering

| Reused | Added for these chapters |
|---|---|
| WebGL 1 water and asphalt shaders, concrete, facade, metal, and sky textures | Procedural chalk layers, retaining walls, lighthouse, drainage cut, and lower service road |
| Hotel module, trees, rocks, streetlight vertex lighting, shared sign atlas | Shopfront glazing, moored boat hulls, quay lights, tunnel portals and interior, new sign lettering |
| Shared vehicle meshes, night headlight pass, weather, collision and ramp systems | Two menu photos and gameplay clips rendered from the game |

The new geometry and lettering are original to Black Sea Rush. The existing texture credits and licenses are listed in [ASSET-CREDITS.md](ASSET-CREDITS.md). The new signs fit into unused areas of the existing atlas. Mesh chunks use 16-bit indices. Performance mode culls near frontage and boat details earlier, while retaining the main road, cliffs, portals, and silhouette. The renderer keeps one of the two new courses uploaded and releases its buffers when loading the other.

## Desktop checks

- The measured centerlines were 4,799.99 m and 3,999.99 m in both directions. The desktop menu run launched all eight new events and reloaded a save from before their addition.
- Scripted complete runs won all eight events with the Vesper R, which is already available by Chapter 3. Focused runs covered Tuzla’s clean jump and reverse finish, both Mangalia branches, the reverse closure, and night elimination ending at 3:14. The Mangalia lap heading stays continuous in both directions.
- The 2,272-frame desktop WebGL sweep across all sixteen events and both graphics modes reported no errors. Repeated switching between the two new tracks returned to the same buffer count for each track.

At 1280×720 with FXAA and motion blur on, desktop render telemetry measured the following median draw calls and triangles, including the rearview pass.

| Scene | Standard | Performance |
|---|---:|---:|
| Tuzla ridge reveal | 44 draws / 148,589 triangles | 35 draws / 112,789 triangles |
| Mangalia crowded merge | 53 draws / 205,396 triangles | 42 draws / 114,518 triangles |

These are submission counts, with Q80C frame rate and display checks pending. The clips show scripted driving through the normal race renderer at race speed.

- [Tuzla cliff reveal](captures/v0.9.0/tuzla-cliff-reveal.mp4)
- [Mangalia night split](captures/v0.9.0/mangalia-night-split.mp4)
