# Bedroom: scene notes for the Blender artist (photo 1280x960)

## Coordinates (three.js: metres, Y up). Blender = (x, -z, y)
x=0: front face of the walnut headboard wall (left in photo), +x to the right. z=0: wardrobe glass plane (back), +z toward camera. y=0: floor.
Fitted from photo points (residuals mostly < 10 px):
- Camera position (2.37, 1.32, 3.58); Blender (2.37, -3.58, 1.32), rotation_euler = (90, 0, 40.6) deg.
- Lens 18.1 mm, sensor_width 36, sensor_fit HORIZONTAL, shift_x 0, shift_y -0.012 (verticals stay vertical, no pitch). Render 1280x960.
- Check pixels: (0,2.8,0)->(718,243); (1.94,2.8,0)->(1077,137); niche top-left (0,2.47,2.52)->(339,150).

## Inventory (positions are x,y,z; sizes in metres; "hand" = model by hand)
### Shell
- Ceiling y=2.8, matte white-grey. Room continues behind the camera to about z=4.8 (assumption).
- Floor: dark walnut herringbone everywhere.
- Black recessed magnetic track 1: 35 mm wide, x=0.41, runs along z from 0.45 to past 2.6; lit white LED segments (~0.35 long), black spot box near z=0.6. Track 2: x=2.5, z 0.8 to -1.34 (hallway), two small spot heads glowing. Hand.
### Left wall (x=0), walnut veneer, vertical grain, satin/glossy (roughness ~0.25)
- Open shelf niche z 2.98 .. 3.55 (runs out of frame), depth 0.28 (back at x=-0.28). Shelf tops y = 0.12, 0.47, 0.79, 1.13, 1.46, 1.83; board 25 mm thick, lighter edge banding on the front. Hand.
- Pilaster panel z 2.52 .. 2.97, floor to ceiling, face x=0. Thin shadow gaps between panels.
- Headboard niche: inner z 0.80 .. 2.51, top y=2.47; frame 0.18 wide at right (z 0.62..0.80) and lintel above; recessed 0.12 with a matte light-grey panel (x=-0.12).
- Wood panel z 0 .. 0.62 up to ceiling.
- Split AC, black gloss front with dark side cheeks and lower louvre: x 0..0.22, y 2.04..2.32, z 3.14..3.95; sits in a walnut recess. Hand (library ACs are white/branded).
- Double socket, white, two Schuko inserts, horizontal 0.17x0.085, centre (0.005, 0.72, 3.24). Hand.
- Small white socket right of the pillows: (0, 0.55, 0.29), 0.08x0.08. Hand.
- Shelf objects (x=-0.12):
  - Gold ginkgo ring: ring dia 0.17, tube 8 mm, two fan leaves on curved stems, small knob on top, black cylinder base dia 0.07 h 0.035; on y=1.46, z=3.25, total 0.24 h. Hand.
  - Glass cloche: prop bed-dome on y=1.13, z=3.07; add black base disc dia 0.12 h 0.02 (prop sits on it) and a tiny silver bird/flower sprig inside. Total 0.18-0.2 h.
  - Gold ginkgo fan sculpture: scalloped wavy leaf 0.21 w x 0.13 h, curled stem, black marble base 0.13x0.06x0.03; on y=0.79, z=3.23. Hand.
  - Thin gold twig tip cut by the left frame edge at about y=1.3, z=3.45. Hand.
### Bed (hand; headboard on the niche, centre z=1.68)
- Headboard: cream leather, x 0..0.14, z 0.82..2.56, top y=1.02, rounded roll top, vertical seam lines splitting it in 3 panels, side returns.
- Base/platform: cream leather, x 0.14..2.15, z 0.82..2.52, y 0.08..0.33, seam at mid-length, recessed dark plinth/legs (shadow gap underneath).
- Mattress with dark-grey fitted cover: x 0.14..2.14, y 0.30..0.50, z 0.85..2.50, soft rounded edges, slight wrinkles, visible hem seam.
- Pillows leaning on headboard (x~0.3): 2 dark-grey 0.60x0.42x0.14 with flange edge at z=2.25 and z=1.30; 2 off-white 0.42x0.42x0.13 in front at z=2.08 and z=0.98, tilted. Hand (cloth sim / subdivided puffed box).
- Rug: cream short plush, x 0.55..2.9, z 0.45..3.6, thickness 15 mm.
### Wardrobe (back, z=0; hand)
- Walnut surround: outer x 0..1.94, y 0..2.8, jambs/top 0.07 wide.
- 3 sliding doors of bronze-tinted glass (very reflective, alpha ~0.3), thin black aluminium frames (25 mm); dividers at x=0.66 and 1.25; outer x 0.06..1.87, y 0.05..2.72.
- Interior depth 0.6, walnut; shelves at y 1.48, 1.84, 2.18, 2.58, each with a warm (3000 K) LED strip on the underside, plus side vertical glow. Black hanging rail at y~1.4. Lower drawer block/shelf ~y 0.5. Mostly empty; dim cushions/linen low in the middle bay.
- Contents (matching bedroom, keep sparse): bed-shirts x1-2 on the rail, bed-hanger x3, bed-books-stack / bed-books-row on upper shelves, folded linen by hand.
### Right side / hallway
- Return wall: front face x 1.94..2.1 at z=0.05; side face x=2.1 going back to z=-1.64. Light grey-beige paint, white skirting 0.08.
- On side face: white light switch (2.1, 0.82, -0.05), socket (2.1, 0.34, -0.05); narrow white side door with casing at z -0.7..-1.55, nickel handle.
- Far wall z=-1.64: white panel door, leaf x 2.33..3.15, height 2.13, one raised-panel moulding, casing 0.08; brushed-nickel straight lever + square rose at (2.38, 0.95). Dropped bulkhead above y=2.39. Hand.
### Chandelier (hand; centre (1.39, ring y=2.25, 1.76))
- Gunmetal canopy cylinder dia 0.07 h 0.12 just under ceiling (on short rod), 3 thin black wires to the ring.
- Ring dia 0.47, flat black-chrome band 25x12 mm.
- 6 opal globes dia 0.15 (emissive warm-white, soft) on short brass stems 0.07 with brass end nuts: pointing out-left, out-right, up (right-rear), up/side rear-left, front, and one hanging below (lowest globe y~1.98). Match globe pixel centres: (662,152) (726,142) (837,81) (768,173) (885,169) (788,232).
### Not in photo (matching room behind camera)
- Sheer + mauve-brown curtains on the +z wall (seen reflected in the wardrobe glass); bed-plant in a corner; bed-succulent. TV: plain black slab 1.2x0.68x0.04 by hand on the opposite wall if wanted.

## Props: tools/.cache/props/<id>.glb (origin = base centre, front = +Z)
| id | size x,y,z (m) | use |
|---|---|---|
| bed-dome | 0.11 x 0.20 x 0.11 | glass cloche on shelf y=1.13 (glass only, add base) |
| bed-books-stack | 0.30 x 0.08 x 0.23 | two white books, wardrobe shelf |
| bed-books-row | 0.58 x 0.26 x 0.22 | brown leather books, wardrobe top shelf |
| bed-hanger | 0.44 x 0.24 x 0.01 | wooden hanger; hook top on the rail; rotate 90 deg for a rail along x |
| bed-shirts | 0.42 x 0.95 x 0.57 (x = along rail) | dark shirt with spare hangers, already turned for a rail along x (spare hangers overhang; scale x if tight) |
| bed-plant | 0.33 x 0.75 x 0.36 | terracotta potted plant, optional |
| bed-succulent | 0.14 x 0.22 x 0.15 | white pot succulent, optional |
Credits: public/models/credits.bedroom.json (CC BY / CC0).
Looked at and rejected: chandeliers, ginkgo, split ACs, door handles, sockets, pillows, bed, folded clothes, TV -> model by hand.

## Materials (MAT_CACHE=/tmp/claude-0/s/940370293219/scratchpad/mat2, <name>_{basecolor,normal,roughness}_1024.png)
Tint = multiply on basecolor in LINEAR space (starting values, compare with render).
| surface | material | m per tile | tint / colour |
|---|---|---|---|
| walnut walls, shelves, wardrobe | st_american_walnut_001 (grain vertical) | 1.2 | (0.60,0.33,0.26); roughness x0.5, clearcoat 0.3 |
| floor herringbone | th_herringbone_parquet | 3.5 | (0.40,0.34,0.45); roughness ~0.35 |
| duvet/fitted cover | acg_fabric_030 | 0.5 | (0.85,0.95,1.05) -> blue-grey sRGB ~(85,90,96) |
| dark-grey pillows | acg_fabric_030 | 0.4 | (0.45,0.45,0.47) |
| off-white pillows | acg_fabric_036 | 0.4 | (1.1,1.06,1.0) |
| bed leather | acg_leather_037 normal+roughness only | 0.6 | flat sRGB (200,194,181), roughness ~0.45 |
| rug | acg_carpet_012 normal+roughness only | 0.8 | flat sRGB (228,224,215), normal strength 1.5, slight noise |
| painted walls / grey niche panel | acg_plaster_003 normal only (strength 0.15) | 2.0 | flat sRGB (198,198,193) |
| ceiling | flat | - | sRGB (215,212,208) |
| doors, skirting | flat | - | sRGB (230,232,235), roughness 0.35 |
Metals: brass (0.83,0.62,0.30) metallic 1 rough 0.22; gold ornaments (0.85,0.66,0.28) rough 0.35; black chrome (0.05,0.045,0.04) rough 0.15; nickel (0.6,0.58,0.55) rough 0.3.
