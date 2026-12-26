// Xonalardagi o'zaro ta'sir nuqtalari (xona koordinatasi, metr; room.glb geometriyasidan o'lchangan).

/** o'tirish joylari: hip - tos ostidagi nuqta, top - o'rindiq balandligi, yaw - qaysi tomonga qarab, stand - turiladigan bo'sh joy */
export const SEATS = {
  living: [
    { label: "Divanga o'tirish", hip: [.25, -1.1], top: .44, yaw: Math.PI, stand: [.25, -1.68] },
    { label: "Divanga o'tirish", hip: [1.17, -2.2], top: .44, yaw: -Math.PI / 2, stand: [.55, -2.2] },
    { label: "Pufikka o'tirish", hip: [-.07, -5.05], top: .42, yaw: 0, stand: [-.07, -4.45] },
  ],
  bedroom: [
    { label: "Karavotga o'tirish", hip: [.2, -3.0], top: .53, yaw: Math.PI / 2, stand: [.82, -3.0] },
    { label: "Kresloga o'tirish", hip: [.97, -.74], top: .48, yaw: -Math.PI * .75, stand: [.5, -1.38] },
  ],
  kitchen: [
    { label: "Divanga o'tirish", hip: [-2.72, -4.15], top: .42, yaw: Math.PI / 2, stand: [-2.12, -4.35] },
    { label: "Stulga o'tirish", hip: [-.6, -1.4], top: .49, yaw: Math.PI / 2, stand: [-1.16, -1.4] },
    { label: "Stulga o'tirish", hip: [.24, -1.88], top: .49, yaw: -.45, stand: [.2, -2.45] },
    { label: "Bar stuliga o'tirish", hip: [1.32, -2.43], top: .72, yaw: Math.PI / 2, stand: [.8, -2.43] },
  ],
  bath: [
    { label: 'Hojatxonadan foydalanish', hip: [-.35, -3.42], top: .43, yaw: 0, stand: [-.35, -2.82], toilet: true },
    { label: "Kursiga o'tirish", hip: [-1.8, -1.38], top: .48, yaw: Math.PI / 2, stand: [-1.28, -1.38] },
  ],
};

/** devordagi tugmalar: pos - devor yuzasi, n - devordan xonaga qarab, at - qo'l yetadigan joy */
export const SWITCHES = {
  living: [
    { type: 'lamp', pos: [-.42, 1.12, -6.6], n: [0, 1], at: [-.45, -6.0] },
    { type: 'curtain', pos: [-.32, 1.12, -6.6], n: [0, 1], at: [-.22, -5.95] },
    { type: 'tv', pos: [-2.105, .86, -1.0], n: [1, 0], at: [-1.38, -1.0] },
  ],
  bedroom: [
    { type: 'lamp', pos: [1.722, 1.12, -5.15], n: [-1, 0], at: [1.3, -5.2] },
    { type: 'curtain', pos: [1.722, 1.12, -5.02], n: [-1, 0], at: [1.3, -4.8] },
    { type: 'tv', pos: [1.722, .84, -2.18], n: [-1, 0], at: [1.04, -2.15] },
  ],
  kitchen: [
    { type: 'lamp', pos: [.72, 1.12, -8.1], n: [0, 1], at: [.66, -7.55] },
    { type: 'curtain', pos: [.83, 1.12, -8.1], n: [0, 1], at: [.85, -7.0] },
    { type: 'tv', pos: [1.128, 1.1, -5.86], n: [-1, 0], at: [.66, -5.95] },
  ],
  bath: [{ type: 'lamp', pos: [1.68, 1.12, -3.8], n: [0, 1], at: [1.6, -3.25] }],
};

/** suv: from - jo'mrak uchi, to - suv tushadigan balandlik, at - turiladigan joy, pos - tutqich (qo'l cho'ziladi) */
export const TAPS = {
  kitchen: [{ id: 'k', from: [2.403, 1.21, -.735], to: .9, at: [1.38, -.75], knob: [2.45, 1.05, -.6] }],
  bath: [
    { id: 's1', from: [1.945, 1.11, -2.46], to: .885, at: [1.38, -2.46], knob: [2.02, 1.0, -2.38] },
    { id: 's2', from: [1.945, 1.11, -1.46], to: .885, at: [1.38, -1.46], knob: [2.02, 1.0, -1.38] },
    { id: 'tub', from: [.02, .9, -.74], to: .14, at: [.45, -1.15], knob: [.18, .95, -.74], tub: { x: -.82, z: -.53, a: .72, b: .36, y0: .13, y1: .36 } },
    { id: 'sh', shower: true, from: [-1.7, 2.25, -3.2], to: .01, at: [-1.45, -2.72], knob: [-2.14, 1.05, -2.72] },
  ],
};

/** devorda o'zimiz qo'shadigan kirish eshigi (koridorga) */
export const ENTRANCE = { living: { pos: [1.9, 0, -5.46], n: [-1, 0], width: .88, height: 2.1, hinge: -1 } };
export const SLIDING = { living: ['bedroom'] }; // bu o'tishda eshik tabaqasi modelda yo'q: surma eshik qo'shiladi
/** meta to'siqlari orasida qolib ketgan tor yo'laklar [x0, z0, x1, z1]: oshxonada stol va bar stullari orasidan rakovinaga o'tiladi */
export const PASS = { kitchen: [[.86, -2.9, 1.16, -.55]] };
export const TOILET = { bath: { x: -.35, z: -3.8 } };

/** buyumlar va ularning boshlang'ich joyi: [xona, x, z, y_dan (shu balandlikdan pastdagi birinchi yuza), burilish] */
export const HOMES = {
  remote1: ['remote', 'living', -1.72, -.72, 1.0, 1.4],
  phone1: ['phone', 'living', -1.72, -1.35, 1.0, 1.7],
  cup1: ['cup', 'living', .42, -6.36, 1.1, .6],
  book1: ['book', 'living', -.07, -5.05, 1.0, .3],
  apple1: ['apple', 'kitchen', 1.8, -2.05, 1.4, 0],
  orange1: ['orange', 'kitchen', 1.8, -1.85, 1.4, 0],
  plate1: ['plate', 'kitchen', 1.86, -1.15, 1.4, 0],
  cup2: ['cup', 'kitchen', -.22, -1.12, 1.2, 2.4],
  bottle1: ['bottle', 'kitchen', .08, -1.5, 1.2, 0],
  remote2: ['remote', 'kitchen', -1.22, -3.5, .9, .5],
  book2: ['book', 'bedroom', 1.46, -2.7, 1.0, 1.5],
  phone2: ['phone', 'bedroom', 1.46, -2.3, 1.0, 1.3],
  cup3: ['cup', 'bedroom', .45, -.48, 1.0, 0],
  bottle2: ['bottle', 'bedroom', -1.45, -1.52, 1.5, 0],
  soap1: ['soap', 'bath', 1.82, -1.96, 1.2, 1.4],
  towel1: ['towel', 'bath', -1.82, -1.38, .9, 0],
  cup4: ['cup', 'bath', 1.82, -1.14, 1.2, 0],
};
