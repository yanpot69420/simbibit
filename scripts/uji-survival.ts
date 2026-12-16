/**
 * Uji rumus survival bedeng dan skala warna peta survival (tanpa database).
 *
 *   node --import tsx scripts/uji-survival.ts
 */
import assert from "node:assert/strict";
import {
  TARGET_SURVIVAL_BAWAAN,
  bacaTargetSurvival,
  persenSurvival,
  skalaSurvival,
} from "../src/lib/survival";

let lulus = 0;
const uji = (nama: string, f: () => void) => {
  f();
  lulus++;
  console.log("LULUS", nama);
};

uji("survival = (disemai − mati) ÷ disemai", () => {
  assert.equal(persenSurvival(1000, 120), 88);
  assert.equal(persenSurvival(1000, 0), 100);
  assert.equal(persenSurvival(100, 150), 0, "kematian melebihi disemai dijepit di nol");
});

uji("survival tidak diketahui bila disemai null atau nol — bukan 0%", () => {
  assert.equal(persenSurvival(null, 10), null);
  assert.equal(persenSurvival(0, 0), null);
});

uji("target dari pengaturan, nilai rusak jatuh ke bawaan", () => {
  assert.equal(bacaTargetSurvival("90"), 90);
  assert.equal(bacaTargetSurvival("87.5"), 87.5);
  assert.equal(bacaTargetSurvival("87,5"), 87.5);
  for (const v of [undefined, null, "", "  ", "abc", "0", "-5", "150"]) {
    assert.equal(bacaTargetSurvival(v), TARGET_SURVIVAL_BAWAAN, String(v));
  }
});

uji("rentang rapat diperlebar ke 5 poin dan memuat target", () => {
  const s = skalaSurvival([85.3, 86.4, 89.2], 85);
  assert.deepEqual(s.batas, [85, 86, 87, 88, 89, 90]);
  assert.equal(s.kelas(85.3), 0);
  assert.equal(s.kelas(86.4), 1);
  assert.equal(s.kelas(89.2), 4);
  assert.equal(s.kelas(90), 4, "nilai tepat di batas atas masuk kelas tertinggi");
  assert.equal(s.kelas(70), 0, "di bawah rentang dijepit");
});

uji("rentang lebar dibagi lima kelas sama besar", () => {
  const s = skalaSurvival([60, 75, 95], 85);
  assert.deepEqual(s.batas, [60, 67, 74, 81, 88, 95]);
  assert.equal(s.kelas(60), 0);
  assert.equal(s.kelas(94.9), 4);
});

uji("dekat 100% tidak melewati 100 dan tetap memuat target", () => {
  const s = skalaSurvival([97.2, 99.1], 96);
  assert.equal(s.batas.at(-1), 100);
  assert.ok(s.batas[0] <= 96);
  assert.equal(s.batas[5] - s.batas[0], 5);
});

uji("tanpa data: skala tetap terdefinisi", () => {
  const s = skalaSurvival([], 85);
  assert.equal(s.batas.length, 6);
  assert.ok(s.batas[0] <= 85);
});

console.log(`${lulus} uji lulus`);
