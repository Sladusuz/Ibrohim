# Living room: inventory for modelling (reference: user's photo, 1024x680)

## Coordinates and camera (from vanishing-point estimate, about +-10%)
three.js axes, metres. Y up, floor Y=0. Room depth axis = -Z, +X = right (TV wall). Camera at X=0,Z=0.
Blender bpy: (x, -z, y).
- Camera position (0, 1.38, 0); yaw 31 deg to the RIGHT of -Z; pitch 0, roll 0 (verticals are vertical).
- Focal 17.2 mm on a 36 mm sensor (f = 490 px at 1024 wide, hfov 92.5 deg); render 1024x680.
- Horizon at image row 350 (not 340): Blender shift_y = +0.0098.
- Forward vector (three) = (0.515, 0, -0.857).
- Projection check: xc=(u-512)/490, yc=(350-v)/490; world ray=(xc*0.857+0.515, yc, -(0.857-xc*0.515)).
- Anchor pixels: far-right floor corner (512,464); doorway far jamb floor (757,532); TV stand near front floor (651,520);
  chandelier centre (497,185); TV top-left (532,306); ceiling/left wall (128,210).

## Shell
- Left wall X=-0.67. Right wall X=+3.55. Back (window) wall Z=-5.6. Front wall behind camera Z=+1.0 (unseen).
- Ceiling: perimeter drop ceiling underside Y=2.60 (matte white); recesses up to Y=2.72.
  - Outer recess: glossy grey stretch ceiling (mirror-like, roughness 0.08, dark-grey tint) showing reflections.
    Its visible outline at Y=2.6: about X -0.2..3.0, Z -5.0..-0.3.
  - Inside it a floating white rectangular frame/island: X 0.5..2.65, Z -4.5..-1.0 (Y 2.60).
  - In the island a second glossy recess: X 1.1..2.05, Z -3.6..-1.4 (Y 2.72); chandelier hangs here.
  - Square chrome recessed spots 9x9 cm, lit, at (X,Z): (-0.09,-2.49) (2.17,-1.23) (0.81,-4.01) (3.08,-2.71) (-0.13,-4.82),
    plus small ones along the far edge and behind camera.
- Left wall, upper: dark charcoal speckled wallpaper from Y=0.95 to ceiling, Z from front to about -5.1.
- Left ledge box: face at X=-0.47 (0.2 deep), Y 0..0.92, light grey wallpaper face; black gloss top slab 4 cm (top Y 0.95);
  runs Z -5.0..0 behind the sofa. Small dark rectangular recess/shelf visible near the camera end.
  Chrome socket/switch plate 8x8 cm on the face at Y 0.77, Z -3.3. Three small round black/white fittings stacked on the
  dark wall near the far corner (image x~143, y 230-350): 5 cm rings at Y about 1.2, 1.6, 2.0.
- Right wall: light grey-beige speckled wallpaper. White skirting is barely visible (5 cm, light).
  Double chrome socket 15x8 cm at Y 0.88, Z -2.5.

## Window wall
- Window itself hidden. Full-width curtains from ceiling niche (Y 2.55) to floor, plane Z -5.3..-5.45, deep vertical folds (~12 cm pitch).
  - Left heavy drape, dark grey-green with fine vertical stripes: X -0.65..0.45.
  - Sheer white voile (translucent, alpha ~0.75, lit from behind softly): X 0.45..2.6.
  - Right heavy drape: X 2.6..3.2.

## Sofa (model by hand): grey fabric modular L-shape
- Long run along the ledge: back X -0.45..-0.15, seat front X ~0.5; from Z +0.2 to -5.2. Module width ~0.9-1.0.
- Far run (return along window): front face Z=-4.22, back Z=-5.2, X from corner to 1.70.
  Right arm block X 1.40..1.70, top Y 0.62.
- Seat top Y 0.42; back cushions top Y 0.68; arm blocks top 0.60, 0.22-0.28 wide, boxy with 2-3 cm rounded edges, seams/piping.
- Near the camera a wide arm/armrest block at about (X 0.5, Z -1.8, top 0.6) separates modules; the nearest module
  (bottom-left of photo) has its own back and seat. A small black gloss side shelf sits between modules near Z -2.4.
- Low chrome/dark feet barely visible.

## Cushions (white with large grey flower/leaf print)
- About 8: on far run 3 (two 55 cm + one smaller 42 cm), along long run 4, one large near camera (bottom-left).
  Approx centres: (0.3,0.75,-4.6) (0.85,0.65,-4.5) (1.25,0.75,-4.95) (0.0,0.65,-4.0) (0.05,0.65,-3.5) (0.0,0.65,-2.9) (-0.05,0.65,-1.4).
- Use liv-cushion instances (scale 0.75-1.1, varied tilt) and assign your own floral texture (paint with PIL:
  off-white #d6d3cf base, grey #9a9895 flowers ~15-20 cm) on its UVs.

## Teddy
- liv-teddy at (0.82, 0.42, -4.1), sitting on far seat, facing +Z, leaning on cushions.

## Chandelier (model by hand; no good 5-arm model on Objaverse)
- Centre (1.55, -, -2.6); overall diameter 0.75; canopy at Y 2.72; lowest crystal Y 2.17.
- 5 chrome/white S-curved arms (bevelled Bezier, r 8 mm) from a central glass/chrome baluster stem, a few crystal drops
  and bead chains; each arm ends with a candle holder + small pleated shade (dia 0.16, h 0.13, bottom Y ~2.40) with warm bulb.
- Reuse the pleated shade from liv-sconce (material slots "shade","shade_trim"; separate by material, scale 0.68).

## Wall sconces (x2)
- liv-sconce. Local frame: origin bottom centre, wall side is local z=-0.21, shade centre z=+0.09, shade y 0.30..0.50, dia 0.235.
- Against dark wall (X=-0.67), rotate Y +90 deg (front -> +X): position X=-0.46, base Y=1.68; Z=-2.45 and Z=-4.7.
- Photo arm is a broader white/chrome scroll: optionally add a thin curled tube behind it. Add warm point light in shade.

## TV wall (right)
- TV (by hand): thin glossy black, 1.34 w x 0.77 h x 0.05, screen face X=3.48, Z -5.30..-3.96, Y 1.16..1.93.
- Wall cabinet (by hand): front face X=3.20 (0.35 deep), Z -3.50..-2.47, Y 1.15..2.15. Glossy light-grey doors:
  2 upper + 1 wide lower flap (split at Y ~1.65); dark wenge side/top panel on the near end.
- Low stand (by hand): front X=3.03, depth 0.52, Z -5.07..-2.50; dark wenge top slab (top Y 0.57) and sides;
  grey gloss drawer fronts left and right; centre open niche with 2 black AV devices (0.43x0.30x0.07, small blue/white LEDs);
  near end: black-wenge floor plinth Z -2.85..-2.30, top Y 0.08, where the vase stands.
- Oranges: ~12 liv-orange on the stand top (Y 0.57), X 3.2, irregular groups Z -4.7..-3.0.
- Vase (by hand): clear glass cylinder dia 0.14, h 0.38, at (3.22, 0.08, -2.62), 4 liv-orange stacked inside.
- Speakers (by hand): slim black towers 0.18x0.22x1.20: right at (3.1, 0, -5.2); left at (-0.25, 0, -5.1) behind sofa.
- liv-ac: black split unit 0.95 x 0.24(h) x 0.35; back on right wall: rotate Y -90 deg, position X=3.37, base Y=2.28, Z=-4.95.

## Doorway and sliding door (right, near end)
- Opening in right wall: dark wenge casing, outer far edge Z=-2.38, top Y 2.17; inner jamb Z=-2.17, inner head Y 2.04;
  reveal ~0.2 deep. Top track/header dark wood continues toward camera to Z ~ -0.3.
- Sliding door (room side, X~3.50): dark wenge frame 7 cm, frosted grey-green glass, Y 0..2.12, Z -1.40..-0.45.
  A narrow dark/smoked glass strip at its leading (far) edge. No visible large handle (slim recessed pull).
- Hallway beyond (X 3.75..6.1, lit warm): wall at X 4.8 with yellow textured plaster and a vertical stone/brick veneer
  column (0.3-0.5 wide, staggered thin stones, beige-brown; model stones as separate boxes) near Z -2.6..-2.9 with a
  small vent/panel at the top; a dark wenge door with casing further right at X ~6.0, Z -2.66; one white/brass switch;
  dark skirting; same floor continues.

## Materials (all downloaded to MAT_CACHE=/tmp/claude-0/s/940370293219/scratchpad/mat2, 1024 basecolor/normal/roughness)
| use | name | m per tile | tint / treatment (sRGB target as seen in photo) |
|---|---|---|---|
| floor | th_laminate_floor_002 | 1.5 | planks run along Z (rotate UV 90); desaturate ~60% and lift to mean #c6b4aa; rough 0.35 |
| right wall | acg_wallpaper_002_b | 0.6 | multiply to ~#cbc5bd, keep flecks subtle; rough 0.85 |
| dark left wall | acg_wallpaper_002_b | 0.5 | remap to charcoal #2f3335 with flecks #50555a |
| ledge face | acg_wallpaper_002_b | 0.6 | #b4b5b2 |
| hallway wall | acg_plaster_003 | 1.0 | tint #e3c88f |
| sofa | acg_fabric_030 | 0.5 | tint mean to #777d82; rough 0.95, normal 1.0 |
| dark drapes | acg_fabric_036 | 0.6 | tint #4c5550; add vertical stripes if possible |
| cushions alt / stripe | acg_fabric_066 | 0.4 | only as normal map under floral print |
| wenge (stand, casing, door) | acg_wood_067 | 1.0 | darken to ~#35231a; gloss rough 0.25 |
Plain colours: ceiling white #e8e8e6; stretch ceiling #9a9c9a gloss; gloss cabinet fronts #a9ada9 rough 0.12;
black gloss #0b0b0c; chrome metallic rough 0.12.

## Lighting impression
Bright, neutral-cool, soft flash-like fill from camera; chandelier and sconces on (warm), spots on, hallway warm.

## Props (tools/.cache/props/*.glb; origin = base centre, front +Z)
| id | size W x H x D (m) | use |
|---|---|---|
| liv-teddy | 0.28 x 0.30 x 0.16 | orange teddy on far sofa |
| liv-sconce | 0.24 x 0.50 x 0.42 | 2 wall sconces; shade donor for chandelier |
| liv-cushion | 0.55 x 0.44 x 0.25 | scatter cushions, plain fabric with UVs (add floral print) |
| liv-ac | 0.95 x 0.24 x 0.35 | black AC high on right wall |
| liv-orange | 0.08 | ~12 on stand + 4 in vase |

Model by hand (no convincing download): sofa, chandelier, TV, speakers, AV devices, cabinet, stand, vase, door, handle,
sockets/switches, spots, curtains. No plant is visible in the photo.
