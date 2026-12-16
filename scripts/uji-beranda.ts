/**
 * Uji beranda & dashboard pemeriksa:
 *   1. Rumus murni: rencana garis lurus dan tenggat kontrak.
 *   2. Paritas basis data: antrian pemeliharaan = blok terlambat menurut
 *      jadwalPerBlok(); kelengkapan monitoring = hitungan langsung; Kurva S
 *      berakhir di angka tersalur corong().
 *
 * Jalankan pada basis data UJI, bukan basis data kerja.
 */
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { rencanaPada } from "@/lib/rencana-salur";
import { antrianKerja, hitungTenggat, kelengkapanData, kurvaSalur, tenggatKontrak } from "@/lib/beranda";
import { jadwalPerBlok, KEGIATAN_DINILAI } from "@/lib/ringkas-blok";
import { corong, realisasi } from "@/lib/kpi";
import { hariIni, tambahHari } from "@/lib/utils";

let gagal = 0;
function cek(nama: string, benar: boolean, rinci = "") {
  console.log(`${benar ? "  OK  " : "  GAGAL"} ${nama}${benar ? "" : ` — ${rinci}`}`);
  if (!benar) gagal++;
}

async function main() {
  /* 1. Rumus murni */
  cek("rencana 0 sebelum mulai", rencanaPada("2026-07-01", "2026-08-01", "2026-12-31", 2e6) === 0);
  cek("rencana penuh pada batas", rencanaPada("2026-12-31", "2026-08-01", "2026-12-31", 2e6) === 2e6);
  cek("rencana penuh sesudah batas", rencanaPada("2027-01-05", "2026-08-01", "2026-12-31", 2e6) === 2e6);
  const tengah = rencanaPada("2026-10-16", "2026-08-01", "2026-12-31", 2e6);
  // 1 Agu → 31 Des = 152 hari; 16 Okt = hari ke-76, tepat separuh.
  cek("rencana di tengah = separuh", tengah === 1_000_000, String(tengah));

  const t = hitungTenggat({
    hariIni: "2026-12-16", mulai: "2026-08-01", batas: "2026-12-31",
    target: 2_000_000, tersalur: 0, kapasitasTruk: 40_000, armadaAktif: 5, siklus: 1.5,
  });
  cek("sisa hari termasuk hari ini = 16", t.sisaHari === 16, String(t.sisaHari));
  cek("laju perlu = 125.000/hari", t.lajuPerlu === 125_000, String(t.lajuPerlu));
  cek("kapasitas = 26.667/hari", t.kapasitasHarian === 26_667, String(t.kapasitasHarian));
  cek("deviasi = −rencana", t.deviasi === -t.rencanaKini && t.rencanaKini > 0);

  const lewat = hitungTenggat({ ...t, hariIni: "2027-01-02", kapasitasTruk: 40_000 });
  cek("lewat batas: sisaHari 0, laju null", lewat.lewat && lewat.sisaHari === 0 && lewat.lajuPerlu === null);
  const tuntas = hitungTenggat({ ...t, tersalur: 2_100_000, kapasitasTruk: 40_000 });
  cek("target tercapai: sisa 0, laju null", tuntas.sisa === 0 && tuntas.lajuPerlu === null);
  const hariAkhir = hitungTenggat({ ...t, hariIni: "2026-12-31", kapasitasTruk: 40_000 });
  cek("hari terakhir: sisaHari 1", hariAkhir.sisaHari === 1 && hariAkhir.lajuPerlu === 2_000_000);

  /* 2. Paritas basis data */
  const hari = hariIni();
  const [c, real] = await Promise.all([corong(), realisasi()]);
  const tg = await tenggatKontrak(hari, { target: real.target, tersalur: c.tersalur });
  const antrian = await antrianKerja(hari, { stokSiapSalur: c.siapSalur, sisaTarget: tg.sisa, kontrakLewat: tg.lewat });
  const jadwal = await jadwalPerBlok(hari);
  const blok = (await db.execute(sql`select id, kode from blok`)) as unknown as { id: number; kode: string }[];
  const kodeDari = new Map(blok.map((b) => [b.id, b.kode]));

  for (const g of KEGIATAN_DINILAI) {
    const harap = [...jadwal.entries()]
      .filter(([, j]) => j.kegiatan[g].terlambat)
      .map(([id]) => kodeDari.get(id)!)
      .sort();
    const butir = antrian.find(
      (a) => a.kelompok === "pemeliharaan" && a.judul.toLowerCase().includes(g === "pupuk" ? "pupuk" : g),
    );
    const dapat = butir ? butir.ket.split(" · ")[0].split(", ").sort() : [];
    cek(`antrian ${g} = blok terlambat jadwalPerBlok (${harap.length})`, JSON.stringify(harap) === JSON.stringify(dapat), `${harap} vs ${dapat}`);
  }

  const lengkap = await kelengkapanData(hari, real.target);
  const [m] = (await db.execute(sql`
    select
      (select count(distinct bedeng_id)::int from catatan_tahap where tahap='sambung' and tanggal_aktivitas <= ${tambahHari(hari, -14)}) tempo,
      (select count(distinct bedeng_id)::int from catatan_tahap where tahap='monitoring') mon
  `)) as unknown as { tempo: number; mon: number }[];
  const mon = lengkap.find((k) => k.kunci === "monitoring")!;
  cek("kelengkapan monitoring sesuai hitungan langsung", mon.judul.includes(`${m.mon.toLocaleString("id-ID")} dari ${m.tempo.toLocaleString("id-ID")}`), mon.judul);

  const kurva = await kurvaSalur(tg);
  const akhir = kurva.realisasi.at(-1)?.[1] ?? 0;
  cek("Kurva S berakhir di tersalur corong()", akhir === c.tersalur, `${akhir} vs ${c.tersalur}`);
  cek("tenggat memakai target realisasi()", tg.target === real.target);

  console.log(gagal === 0 ? "\nSEMUA LULUS." : `\n${gagal} GAGAL.`);
  process.exit(gagal === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
