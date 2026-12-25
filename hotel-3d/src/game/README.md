# O'yin qismi (src/game)

`O'ynash` tugmasi (shahar ko'rinishi) -> `main.js: play()` -> `core.js: createGame(host)`. Rejimlar:
`city` (main.js dagi orbit, o'yindan tashqarida), `street`, `drive`, `lobby`, `lift`, `room`.
Barcha ekrandagi matn o'zbekcha (lotin, ASCII apostrof: `o'`, `g'`). Brend: `BRAND.name` (config.js) - qo'lda yozmang.

## Fayl egalari (parallel ish: faqat o'z faylingizni o'zgartiring)

| Quruvchi | Fayllar |
|---|---|
| Ko'cha | `street.js`, `street.css`, `public/models/credits.street.json` |
| Mashina | `car.js`, `car.css`, `public/models/credits.car.json` |
| Qabulxona / foye | `reception.js`, `reception.css`, `public/models/credits.reception.json` |
| Lift / koridor / xonalar | `lift.js`, `rooms.js`, `lift.css`, `public/models/credits.lift.json` |
| Personaj (alohida) | `character.js`, `public/models/char-*.glb`, `credits.characters.json` |
| Poydevor (o'zgartirilmaydi) | `core.js`, `input.js`, `ui.js`, `audio.js`, `physics.js`, `world.js`, `game.css`, `placeholder.js`, `main.js`, `src/exterior/*`, `room.js` |

Yangi CSS: o'z modulingizdan `import './car.css'`. Yordamchi modul kerak bo'lsa o'z prefiksingiz bilan
(`car-hud.js`, `lift-build.js`). Poydevorda o'zgarish kerak bo'lsa - hisobotda yozing, o'zingiz tahrirlamang.
`credits.<nom>.json` avtomatik "Mualliflar" oynasiga tushadi: `[{id,title,author,license:"CC0"|"CC BY 4.0",url}]`.
Model/tovush faqat CC0 yoki CC BY; haqiqiy odamga o'xshatish mumkin emas; runtime tarmoq so'rovi yo'q.

## Zona (area) interfeysi

Har bir zona fayli `export default function create(game) -> area` beradi. Obyekt o'yin davomida bir marta yaratiladi,
`enter/exit` ko'p marta chaqiriladi.

```js
{
  async enter(params),  // params.from = oldingi rejim + go() ga berilganlar. Shu yerda yuklang/quring va o'yinchini joylang
  exit(next),           // o'zingiz qo'shgan hamma narsani olib tashlang va dispose qiling (next = keyingi rejim)
  dispose(),            // ixtiyoriy: o'yin to'xtaganda (shahar ko'rinishiga qaytish), exit dan keyin
  update(dt, t),        // har kadr (core o'yinchini yurgizgandan keyin)
  actions(),            // [{id, label, x, z, radius=1.6, run()}]  x/z bo'lmasa - doim ko'rinadi (eng past ustuvorlik)
  // enter tugaganda tayyor bo'lishi shart:
  scene,                // THREE.Scene - o'yinchi shunga qo'shiladi
  world,                // physics.js World (yoki null - to'qnashuvsiz)
  // ixtiyoriy:
  ground(x, z),         // pol balandligi (y)
  speed: {walk, run},   // m/s
  step,                 // qadam tovushi: 'stone'|'tile'|'wood'|'carpet'|'grass' yoki (x,z)=>nom
  camera: {dist, pivot, shoulder, pitch, ceiling: y|(x,z)=>y, box:{minX,maxX,minZ,maxZ}, eye, hideBelow},
  env, envIntensity,    // qahramon yorug'ligi: env = tekstura yoki ()=>tekstura (standart: ko'cha env)
  view(),               // {near, inside: 0|1, room?, scene?}. scene berilsa FAQAT o'sha chiziladi (shahar chizilmaydi)
  fov(aspect),
  ownsPlayer: false,    // true: core o'yinchi va kamerani boshqarmaydi (mashina)
}
```

Harakatlar: radius ichidagilar masofa bo'yicha saralanadi; birinchisi katta `E` tugmasi (va yorliq), jami 4 tagacha ko'rinadi.

## `game` (core.js)

- `go(mode, params)` - qorayish, `exit`, `enter`. `params.seamless: true` - qorayishsiz. `go('city')` - o'yindan chiqish. Band bo'lsa `false`.
- `state` `{floor, hasKey, checkedIn, objective, held:{id,label}|null, firstPerson, muted, flags:{}}`; `setState(patch)` saqlaydi va HUD ni yangilaydi (localStorage `samo.game.v1`). O'z bayroqlaringiz: `state.flags.x`, keyin `save()`.
- `setObjective(kalit | matn)` - kalitlar: `checkin, lift, room, explore` (`{floor}` almashtiriladi).
- `registerItem(id, {label, make: () => Object3D, dropped?(game)})`, `hold(id)` (o'ng qo'lga), `release()`. `keycard` tayyor. `make` har safar yangi geometriya/material bersin (dispose qilinadi). "Qo'yish" tugmasi `release()` ni chaqiradi.
- `player`: `position` (oyoq), `yaw` (0 = +z), `speed`, `character`, `visible`, `anim` (nom berilsa core o'rniga shu klip, masalan 'sit'; keyin `null`), `place(x,y,z,yaw)`, `face(x,z)`.
- `rig`: `yaw, pitch, zoom, first`, `follow(dt, targetVec3, {dist,pivot,eye,world,ground,ceiling,box,shoulder})` (ownsPlayer uchun).
- `input`: `axis() -> {x,y}` (joystik + WASD/strelka), `held('Space')`, `run`. E, V, M, Esc core niki.
- `ui`: `dialogue({name, text: string|string[], choices?:[{label,value}]}) -> Promise<value|true|null>` (null - yopildi), `choose(title, [{label,value,disabled}], {grid}) -> Promise` (lift tugmalari), `toast(matn)`, `fade(bool)`, `button(cls, parent, text, aria, onClick)`, `el(tag, cls, parent, text)`, `root` (o'z tugmalaringizni `exit` da olib tashlang; `pointer-events:auto` bering).
- `sound`: `play('click'|'ding'|'door'|'pickup'|'error'|'talk'|'horn'|'bump')`, `step(surface)`, `engine(0..1 | null)`.
- `busy` (dialog/o'tish payti - o'z triggerlaringizni to'xtating), `makeCharacter('player'|'receptionist'|'guest')`, `env()`, `streetWorld()`, `host`.
- `host`: `renderer, camera, ext, int, city, hotel, floor(), rooms.{list(), load(id,floor), current, show(bool), release()}`.
- `?debug` yoki `?test` bilan `window.__game` ochiladi.

Personaj (`character.js`): `createCharacter({renderer, role}) -> {group (oyoq 0 da, yuzi +z), play('idle'|'walk'|'run'|'sit'|'talk'), update(dt, speed), handBone, setLighting(env, k), dispose()}`.
O'zingiz yaratgan NPC uchun: `update` ni chaqiring, `exit` da `dispose()`.

## Modullar orasidagi ilgaklar

- `car.js` -> `export const streetHooks = {enter(game), exit(game,next), update(game,dt,t), actions(game), dispose(game)}` (`street.js` chaqiradi) va `default` = 'drive' zonasi.
- `lift.js` -> `export const lobbyHooks = {enter(game), exit(game,next), update(game,dt,t), actions(game)}` (`reception.js` chaqiradi): foyedagi lift eshigi; `default` = 'lift' zonasi.
- `lift` -> `room`: `go('room', {room?})`; `room` -> `lift`: `go('lift')` (from='room'); `lift` -> `lobby`: `go('lobby')` (from='lift').

## Dunyo koordinatalari (metr, y tepaga, mehmonxona markazi (0,0), old tomoni +z)

- Yer y=0. Kirish platformasi |x|<=17, z 41.6..47.2: y=.3; zinapoya z 47.2..47.9: .15; foye poli .31 (`world.js: streetGround`).
- Mehmonxona podiumi: taxminan |x|<=56, |z|<=44 (superellips, `hotel.js: podiumPath`), balandligi 11; minora 46x32, 22 qavat x 3.6, `roomY(f)=11+(f-1)*3.6+.35`.
- Kirish: aylanma eshik markazi (0,43.75) r=1.75; shisha fasad z=43.45 (|x|<13); yon eshiklar x=±5.4; tosh portallar x=±14.3; eshik og'alari (±2.75,45.6).
- Soyabon |x|<13.5, z 44.75..56.2, pasti y=5.45; ustunlar (±12.4,55.3). Qizil gilam x=0, z 47.8..56.4, arqon to'siqlar x=±1.85.
- Old maydoncha (granit) |x|<22, z 45.25..57.75; ustunchalar qatori z=57.85 va z=68.15.
- **Yo'llar**: mehmonxona halqasi `layout.hr` (superellips, old qismida markaz z~62.9, asfalt z~58.3..67.5, piyodalar o'tish joyi x=-4); uning halqa harakati o'q chiziqdan ±2.25 m.
  Shahar halqasi: markaz (0,50), r=245, bo'laklar ±2.3 va ±6.0 m. Radial yo'l x ~76..238, z~6, bo'laklar ±2.2. Aniq nuqtalar: `city.parts.layout.{hr,ring,rad1}` (`Track.at(s, off)`).
- Ko'l markazi (-6,160), 64x36 (`inLake`). O'yin chegarasi: markazdan (0,50) 238 m.
- **To'xtab turgan mashinalar**: `city.parts.cars.cars` ichida `tr` yo'qlari `{k,x,z,ry,col}` (`layout.parked`: halqa yo'l tashqarisidagi cho'ntaklar). `c.hidden = true` - chizilmaydi (qaytarishda `false`);
  to'sig'i: `game.streetWorld().named.parked.get(c)` -> `world.remove(shape)`. Harakatdagilar: `c.tr` bor, `x,z,ry` har kadr yangilanadi.
- **Kirishdagi 3 ta mashina** (`world.js: HERO_CARS`, `city.parts.cars.hero[id]` - Group, `named.hero[id]` - to'siq):
  `suv-a-hi` (-11,52.2) yuzi +x; `sedan-a-hi` (9.6,52.6) yuzi -x (stub haydaydigani); `sport-hi` (-19.5,53.2).
- **Mashina GLB ni qayta ishlatish**: `city.parts.cars.makeCar(id, {color:[r,g,b]|null, driver})` -> `{group, size, radius, setRoll(rad), setOn(bool), dispose()}` - yuzi +z, g'ildiraklar aylanadi (burilmaydi: GLB da alohida tugun yo'q).
  `driver: 'sedan-a'` - salon + haydovchi silueti (`setOn(true)` da ko'rinadi). id: `sedan-a..d, suv-a, suv-b, hatch-a, hatch-b, sport, van, taxi, bus` va `-hi` (suv-a, sedan-a, sport). Yuklab qo'yilgan, yangi fayl kerak emas.
- Skameykalar: `city.parts.props.benches [{x,z,ry}]`. Fon odamlari: `city.parts.people.list` (`p.hidden = true` bilan yashiriladi).
- Kamera: `SPAWN` (0,56.5) yaw=PI (binoga qaragan), `DOORSTEP` (0,46.6).
- **Foye** (`world.js: LOBBY`, tashqi sahnadagi haqiqiy geometriya): x ±13.5, z 33..43.2, shift 6.2. Qabulxona yoyi markazi (0,32.3) r=3.8 (old qirrasi z~36.1, usti y=1.41); xodim (0,34.9); gaplashish nuqtasi (0,36.7);
  lift eshigi (10.5,33.1) orqa devorda; divanlar (±7.4,38.2), ustunlar (±8.6,40.2), qandil (0,39) y 4.1..5.
- **Koridor** (`lift.js` o'z sahnasi, lokal): x ±1.3, z -12..0; lift z=0, xona eshigi (1.28,-9). Stub - qayta qurish mumkin.
- **Xonalar**: `host.rooms.load(id)` -> `room` (`room.group.position` = dunyo boshlanishi; `meta.walk`, `solids`, `doors`, `meta.hotspots`, `spots`, `ok(x,z)`, `act('tv'|'curtain'|'lamp')`, `pressed()`).

## Telefon

Asosan iPhone Safari: barmoq bilan ishlashi shart, xotira tor (`src/mobile.js: PHONE`). Og'ir narsani zonaga kirganda yuklang,
chiqqanda `dispose()` qiling; umumiy (keshdagi) geometriya/teksturani dispose qilmang. Kichik ekran: 390x667 va yotiq holat.

## Added requirement from the user (owner: rooms.js builder; integrator must verify)
Daily routines like in real life, always tasteful and non-explicit:
- Toilet (Hammom, see the "Unitaz" spot in room.json): action "Hojatxonadan foydalanish" - bathroom door closes, the character sits down, a soft privacy blur/mosaic covers it from the waist down (The Sims style; NEVER model or show nudity, genitals or waste), short wait, stands up, flush button with water sound, then a prompt to wash hands at the basin (tap runs, hands move).
- Shower: the character steps behind the glass which fogs up completely (no visible body), water and steam, sound, steps out.
- Sleep on the bed (lie down, fade, time passes, wake up), sit and watch TV, drink and eat what is held.

## Brand
The user renamed the hotel: the brand is now "Ibrohim" (never write "Samo" in any text; read BRAND.name from config.js).
