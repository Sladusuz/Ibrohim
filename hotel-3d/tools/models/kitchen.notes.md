# kitchen: photo study for the artist
Photo: 1024x666. All coords are three.js metres (Y up), camera at x=0,z=0. Estimates from a perspective fit (about +-10 %).

## Camera
- position (0, 1.42, 0); level (no pitch/roll); yaw 39 deg to the LEFT of -Z (three.js rotation.y = +0.681 rad).
- focal 867 px at 1024 wide = 30.5 mm on 36 mm sensor (hfov 61 deg). Horizon at pixel row 305 -> Blender shift_y = -0.027.
- Blender: location (0,0,1.42), rotation (90, 0, 39) deg, lens 30.5, sensor_width 36, resolution 1024x666.
- Pixel check: depth d = 867*1.42/(v-305) for a floor point; lateral = (u-512)*d/867.

## Shell
- Ceiling height 2.6. White matte.
- TV wall: face at x=-4.18, from z~0 to its end at z=-2.85. Textured tan stucco, full height, set proud; warm LED cove along its top (strong glow top-left of photo). Light skirting.
- Kitchen zone: x < -4.25 (beyond the TV wall end, z < -2.85). Its floor is glossy taupe tile; boundary line at x=-4.26 running along Z.
- Living floor: x > -4.25, whitewashed planks running along Z.
- Window wall: z~-6.9, from x~-4.5 to -2.0. Sheer white striped curtains floor to ceiling (left panel x -4.45..-3.6, right panel about x -2.8..-2.0), an olive-grey roller blind/panel between them, window frames with a pale city view behind (needs an exterior: hazy high-rise facades, bright sky).
- Right wall: DIAGONAL, cream, runs from corner (-2.02,-6.7) through (-0.99,-6.0) and on. Flush cream door on it: base (-1.71,-6.46) to (-0.99,-6.0), 0.85 x 2.15, small chrome lever handle on its left side. A sliver of a beige cylinder/armchair edge at the far right frame edge (u 1010-1024, v 475-630).
- Mosaic strip column (small grey/beige glass mosaic, 2 cm tesserae): 0.17 wide, full height, at (-4.5,-5.9), separating kitchen from window wall.
- Ceiling: recessed strip/slot along the kitchen with ~6 small chrome downlights; a second lowered soffit at the kitchen back.

## Living side, left
- TV (LG, silver bezel, silver speaker bar along bottom with small logo): wall mounted, front x=-4.08, z -1.45..-2.73 (runs out of frame), y 1.15..1.96; black glossy screen.
- Two light-wood floating shelves, 0.22 deep, 0.05 thick, z -1.93..-2.70: upper y=0.87, lower y=0.54.
  - upper: black photo frame 0.17x0.22 with white mat, leaning, at z=-2.55; 3-4 small silver cubes/figurines (0.05-0.09) at z=-2.15.
  - lower: ~12 upright books (white, red, black, blue spines; 0.20-0.24 tall) z -2.0..-2.55.
- AV niche (dark, recessed in wall), z -1.15..-1.85, y 0.08..0.90, 3 shelves: silver DVD player (top), silver/white receiver with knob and display (middle), slim silver/black device (below). 0.43 wide each.
- Stainless cylinder bin/speaker 0.24 dia x 0.45 tall with a black ring logo, standing bottom-left in front of niche (about x=-3.95, z=-1.4).

## Kitchen
- Peninsula/island: x -5.95..-4.9, z -6.1..-4.35, top y~0.88. Dark grey high-gloss fronts (mirror-like) with vertical seams and steel plinth; grey stone top 0.05 thick overhanging the +X side as bar; raised narrow ledge at the right end.
- On top: black glass hob with red/dark placemats at left; knife block (pale, black handles) near (-5.1,-5.3); wine bottle + 2 red wine glasses near (-5.0,-5.6); small green herb/plant; 2 small steel canisters at back left; flat black items.
- 3 bar stools (2 clearly visible + 1 behind): round cream padded seat dia 0.36, thickness 0.07, seat top y 0.70, four thin dark splayed legs (foot spread 0.45), thin ring footrest at y 0.25. Centres (-4.45,-4.5), (-4.45,-5.25), third behind (-4.9,-4.9). MODEL BY HAND.
- Island chimney hood: centre about (-5.45,-4.75). Curved arched glass+steel canopy 1.15 wide x 0.55 deep at y 1.62, square stainless chimney 0.43 x 0.35 up to ceiling. MODEL BY HAND (library hoods have broken textures).
- Back of kitchen (x about -7.5): tall grey gloss cabinet column with steel bar handles, two horizontal-slat aluminium roller-shutter doors (0.6 wide, 1.4 tall), jars/appliances under them.
- Kitchen side wall by window: tan panel, small LCD TV 0.30 x 0.45 (slightly turned) centre y 1.85 at about (-5.1,-6.3); tall chrome spring tap (kit-tap) under it by a bright window with grey roman blind; sink.

## Dining (table centre about (-2.95,-5.75))
- Round clear glass table dia 0.9, top y 0.72, chrome cylinder legs; on it a gold/brass tray with long objects (0.35).
- 4 tall-back chairs, height 1.18, seat y 0.47, seat 0.45x0.45. Back is one flat glossy black slab running from floor to top (rear legs included), tapering, slightly curved; cream leather front/seat; black front legs. Feet: (-3.44,-4.94), (-3.49,-5.83) (black back seen), (-2.44,-5.57) (black back to camera), (-2.55,-6.27). Each faces the table. MODEL BY HAND.

## Coffee table and rug
- Round shaggy light-grey rug, radius 1.15, centre (-1.55,-3.45), pile 3 cm (real tufts/particles or displaced).
- Glass drum coffee table centre (-1.57,-3.4): round clear top dia 1.02 at y 0.49, ~10 thin bowed glass/chrome ribs bulging outward, round clear/mirror base dia 0.75.
- On it: stack of 2 blue-cover magazines/books (0.30x0.22x0.05) at its left; hexagonal silver tray 0.25 with metal ornaments in centre; two whisky tumblers with amber drink (dia 0.08, h 0.09). Model tumblers/tray by hand with transmission glass.

## Lamps (both MODEL BY HAND; no convincing crystal model found)
- A cascading: ceiling disc dia 0.66 (chrome rim, dark) at (-1.66,-3.53); 3 tiers of long clear crystal leaves/drops, instanced, hanging to y 2.05 (total drop 0.55), bottom narrower. Lit warm-white.
- B sphere: chrome ceiling disc dia 0.45 at (-3.3,-6.2), ~5 thin wires, ball of glass leaf petals dia 0.55 centred y 1.83.

## Materials (MAT_CACHE=/tmp/claude-0/s/940370293219/scratchpad/mat2, 1024 basecolor+normal+roughness downloaded)
| name | use | m per tile | tint / note |
|---|---|---|---|
| cgbc_light_wooden_parquet_flooring_001 | living floor | 2.0 | x(0.92,0.91,0.89); stripes are along texture U, rotate to run along Z; semi-gloss |
| acg_plaster_003 | TV wall (and very faint on cream walls) | 1.2 | TV wall multiply (0.68,0.59,0.45), strong normal; cream walls (0.82,0.75,0.62) |
| acg_carpet_012 | rug | 0.6 | it is navy: desaturate or use normal only with colour (0.62,0.61,0.58) |
| acg_marble_016 | counter top | 1.0 | lift to mid grey, rough 0.1 |
| acg_wood_049 | shelves | 0.8 | brighten ~1.5x to pale ash (0.70,0.63,0.50) |
| acg_fabric_036 | curtains | 0.4 | white, translucent, add vertical stripe variation |
| acg_metal_009 | hood, bin, shutters | 0.5 | metallic 1, rough 0.3 |
| acg_leather_026 | chair backs / cream seats | 0.4 | black gloss (0.015); cream (0.75,0.70,0.58) normal only |
Plain (no texture): kitchen floor taupe (0.30,0.24,0.17) rough 0.12; island fronts (0.07,0.07,0.075) rough 0.06; ceiling (0.85); door cream; glass.

## Props (tools/.cache/props/<id>.glb, front = +Z, base at origin)
| id | size x,y,z (m) | usage |
|---|---|---|
| kit-bottle-red | 0.09x0.32x0.09 | on the counter (main dark bottle) |
| kit-bottle-green | 0.08x0.31x0.08 | second bottle / kitchen back |
| kit-tap | 0.13x0.58x0.33 | spring tap, spout toward +Z |
| kit-player | 0.43x0.10x0.38 | black player, lowest AV shelf (rotate +90 about Y on TV wall); hand-model the two silver devices |
| kit-books | 0.23x0.11x0.15 | 7-book stack with real spines: roll 90 deg in Blender to get upright shelf books (x2), mix with plain coloured books |
| kit-shakers | 0.14x0.12x0.07 | steel-capped jars on counter / kitchen back |

Model by hand: chandeliers, stools, chairs, hood, TVs, silver AV, bin, frame, glasses, knife block, ornaments/tray, coffee table, dining table, all cabinetry.
