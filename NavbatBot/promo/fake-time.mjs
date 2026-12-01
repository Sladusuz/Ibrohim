// Demo uchun "hozir" ni ertangi kun 10:20 (Toshkent) ga suradi: server va seed bir xil vaqtda ishlaydi.
const RD = Date;
const target = RD.UTC(2026, 11, 2, 5, 20, 0); // 2026-12-02 10:20 Toshkent
const OFF = target - RD.now();
class FD extends RD {
  constructor(...a) { if (a.length === 0) super(RD.now() + OFF); else super(...a); }
  static now() { return RD.now() + OFF; }
}
globalThis.Date = FD;
