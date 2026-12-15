# Mamaia Sun & Sand Circuit

The 3.50 km loop starts northbound beside the Black Sea, crosses through a beach club chicane, returns south along Lake Siutghiol, and turns around a banked dune. The setting uses the real resort's two waterfronts, hotel skyline, and beach promenade as references. The course is fictional. [Mamaia–Constanța tourism office](https://omdmamaiaconstanta.ro/en/obiective-si-atractii-turistice-mamaia/) · [EUROSION Mamaia case study](https://eucc-d.projects.eucc-d.de/files/000151_EUROSION_Mamaia.pdf#page=2)

![Top-down course map with four sectors, jump lips and nitro bottles](captures/v0.8.0/course-map.png)

## Spline and sectors

[mamaia-track.js](app/js/mamaia-track.js) defines the periodic Catmull–Rom control points in metres, with positive X east and positive Z north. It rescales by cumulative arc length and samples every 2 m. The resulting horizontal centerline measures 3,499.985 m. The spline wraps position, banking, heading, and curvature at the lap line. Race station continues across laps for standings and scoring. Opponent proximity uses signed distance around the loop. [mamaia-scene.js](app/js/mamaia-scene.js) builds the road ribbon, banks, shoreline, and ramps using the same geometry queries that the race uses.

| Sector | Station | Layout |
|---|---:|---|
| Surf Straight | 0–930 m | Packed wet sand toward the sea and loose sand inland. Three optional timber jumps at 190, 416, and 662 m, with two water-side bottles. [Sunny view](captures/v0.8.0/01-surf-straight-sunny.jpg) |
| Beach Club Chicane | 930–1,740 m | Loose-sand S-curves, alternating curbs, hotels, and terraces. Sunbeds and umbrellas sit beyond the race barriers. [Sunset view](captures/v0.8.0/02-beach-club-sunset.jpg) |
| Lake Siutghiol Dirt Bank | 1,740–2,790 m | A 120 m gravel entry leads onto dirt, beside reeds and a timber pier. The optional right-side dock jump launches at 2,174 m and can reward a clean barrel roll. [Overcast view](captures/v0.8.0/03-siutghiol-dock-overcast.jpg) |
| Dune Hairpin | 2,790–3,500 m | A wider sand return with up to 10° of camber. Reflective markers lead back to the start/finish line. [Night view](captures/v0.8.0/04-dune-hairpin-night.jpg) |

The centerline's minimum sampled radius is about 44 m. The half-width runs from roughly 8.1 m on the lake return to 14.3 m in the dunes, with wider shoulders along the jump lines. Six authored bottle locations per lap provide candidates for the selected car's pickup layout.

## Surface handling

These are dimensionless game multipliers relative to dry asphalt. The same coefficients feed player and AI handling. Grip scales lateral response, traction scales forward acceleration, and speed loss reduces unboosted target speed. The player and AI anticipate tight curves using spline curvature.

| Surface | Grip | Traction | Speed loss |
|---|---:|---:|---:|
| Wet sand | 0.96 | 0.96 | 2.5 m/s |
| Loose sand | 0.87 | 0.88 | 6.5 m/s |
| Gravel | 0.91 | 0.93 | 4.5 m/s |
| Dirt/mud | 0.90 | 0.92 | 5.8 m/s |
| Timber deck | 0.97 | 0.99 | 1.0 m/s |

## Events

| Event | Format | Weather |
|---|---|---|
| Surf Circuit | Two laps, eight cars, finishing order | Sunny |
| Sunset Time Attack | Two laps, solo, star targets at 2:25, 2:04 and 1:52.50 | Sunset |
| Beach Club Points Race | Two laps, eight cars. Each of the eight gates pays 8 points for first down to 1 for eighth. Finish order breaks ties. Scoring closes when the field finishes or 24 seconds after the player finishes. | Overcast and windy |
| Siutghiol After Dark | Eight cars. Last place drops every 20 seconds, starting at 0:20. The final cut is at 2:20 if all previous cuts occur. | Night |

## Opponent tuning

Surf Circuit sets the baseline for the Mamaia pack. Beach Club Points Race gives its rivals slightly quicker acceleration, earlier passing decisions, and more pace through turns. Siutghiol After Dark has the strongest cornering profile and its rivals take more passing opportunities when a cut is near. All three profiles respect the surface grip and curvature speed limits. Time Attack is solo.

## Asset mapping and Tizen draw calls

| Constanța source | Mamaia treatment |
|---|---|
| Water shader and indexed water geometry | Reuse for the Black Sea and lake, with a greener lake tint and blended shore edges. |
| Hotel and pavilion mesh builders | Reuse with altered footprint, palette, and layout. Simplify the distant skyline. |
| Streetlight mesh, baked light tint and emissive material | Reuse for route-side lamps and gate lights. |
| Boundary walls, bollard shapes and curb materials | Reskin into low beach dividers, cones, reflective dune markers, and chicane curbs. |
| Stunt ramp physics and placement interface | Reuse the launch, deck, landing, and reward logic. Build timber ramps and a supported lakeside spur from existing geometry primitives and palette. |
| Trees, rocks, terrain textures and shared atlas | Reuse shrubs and rocks. Combine vertex colors with the terrain texture for sand and with gravel detail for dirt. Build reeds, umbrellas, loungers, kiosks, and deck planks as low-poly geometry using the existing atlas. |

- Batch static road, barriers, and scenery into approximately 80 m indexed meshes. Use the same frustum and distance culling for the main camera and mirror. Store each course's chunks separately so the renderer submits only the active track.
- Keep windows and small scenery details in the existing distance-controlled index range. Check beach furniture footprints against nearby road segments, including the other arm of a bend.
- Reuse the existing WebGL 1 shader programs, atlases, and local textures. Keep road and scenery buffers inside the 16-bit index limit. Both laps use the same uploaded geometry.
- In four representative 720p Chrome captures with FXAA and blur enabled, traffic, effects and mirror included, Standard Mode used 26–42 total calls per frame and Performance Mode used 21–31. Actual Q80C frame time and memory use need on-device verification.
