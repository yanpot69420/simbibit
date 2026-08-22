"use client";

import { useActionState, useState } from "react";
import { simpanMilestone, type HasilMilestone } from "./actions";
import { AreaTeks, Bidang, Isian, Pesan, Pilihan, Tombol } from "@/components/ui";
import { useAksiKabar } from "@/components/kabar";
import { IsianFoto } from "@/components/isian-foto";
import { MAKS_FOTO } from "@/lib/foto-batas";
import { usePenandaPerubahan } from "@/components/penjaga-navigasi";
import { hariIni } from "@/lib/utils";

type Varietas = { id: number; nama: string };
type Personel = { id: number; nama: string };
type Tahap = "semai" | "kesiapan_batang_bawah" | "sambung" | "monitoring" | "seleksi";

const OPSI_TAHAP: { nilai: Tahap; label: string }[] = [
  { nilai: "semai", label: "1 · Penyemaian" },
  { nilai: "kesiapan_batang_bawah", label: "2 · Kesiapan batang bawah" },
  { nilai: "sambung", label: "3 · Sambung pucuk" },
  { nilai: "monitoring", label: "4 · Monitoring keberhasilan" },
  { nilai: "seleksi", label: "5 · Seleksi bibit" },
];

const awal: HasilMilestone = {};

export function MilestoneForm({
  bedengId,
  entresList,
  petugasList,
  tahapDefault,
  klonBedengId,
  fotoAktif,
}: {
  bedengId: number;
  entresList: Varietas[];
  petugasList: Personel[];
  tahapDefault: Tahap;
  /**
   * Klon entres bedeng ini, bila sudah ditetapkan. Dipilih otomatis karena
   * server kini MENOLAK catatan sambung berklon lain (invariant PRD §7.1);
   * membiarkan dropdown kosong berarti mengundang penolakan atas kekeliruan
   * yang bisa dicegah sejak awal.
   */
  klonBedengId: number | null;
  /** false bila variabel S3_* belum diisi — isian foto disembunyikan. */
  fotoAktif: boolean;
}) {
  const [hasil, aksi, kirim] = useActionState(
    useAksiKabar(simpanMilestone, { galatInline: true }),
    awal,
  );
  const [tahap, setTahap] = useState<Tahap>(tahapDefault);

  /*
   * Penanda "ada isian belum tersimpan".
   *
   * Form ini belasan isian dan diisi puluhan kali sehari; satu klik keliru ke
   * menu samping dulu menghapus semuanya tanpa sepatah kata pun. Penanda
   * dinyalakan pada perubahan pertama dan dimatikan begitu penyimpanan
   * berhasil — bukan saat tombol ditekan, karena penyimpanan bisa saja ditolak
   * dan isiannya masih berharga.
   */
  const [tersentuh, setTersentuh] = useState(false);
  const belumTersimpan = tersentuh && !hasil.sukses;
  usePenandaPerubahan(belumTersimpan);

  return (
    <form
      action={aksi}
      className="space-y-3"
      onChange={() => setTersentuh(true)}
      onSubmit={() => setTersentuh(false)}
    >
      <input type="hidden" name="bedengId" value={bedengId} />

      <div className="grid gap-3 sm:grid-cols-2">
        <Bidang label="Tahap" wajib>
          <Pilihan name="tahap" value={tahap} onChange={(e) => setTahap(e.target.value as Tahap)}>
            {OPSI_TAHAP.map((o) => (
              <option key={o.nilai} value={o.nilai}>{o.label}</option>
            ))}
          </Pilihan>
        </Bidang>
        <Bidang label="Tanggal aktivitas" wajib hint="Tanggal kejadian di lapangan, bukan tanggal input">
          <Isian name="tanggalAktivitas" type="date" required defaultValue={hariIni()} />
        </Bidang>
      </div>

      {tahap === "semai" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Bidang label="Jumlah disemai (butir)" wajib>
            <Isian name="jumlahMasuk" type="number" min={0} required />
          </Bidang>
          <Bidang label="Media tanam">
            <Isian name="mediaTanam" className="font-sans" />
          </Bidang>
        </div>
      )}

      {tahap === "kesiapan_batang_bawah" && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Bidang label="Tinggi rata-rata (cm)">
              <Isian name="tinggiRataRata" type="number" step="0.1" min={0} />
            </Bidang>
            <Bidang label="Diameter (mm)">
              <Isian name="diameterRataRata" type="number" step="0.1" min={0} />
            </Bidang>
            <div />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Bidang label="Jumlah siap sambung" wajib>
              <Isian name="jumlahSiap" type="number" min={0} required />
            </Bidang>
            <Bidang label="Jumlah belum siap">
              <Isian name="jumlahBelumSiap" type="number" min={0} />
            </Bidang>
          </div>
        </>
      )}

      {tahap === "sambung" && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Bidang label="Tanggal mulai (opsional)" hint="Kosongkan bila selesai dalam sehari">
              <Isian name="tanggalMulaiSambung" type="date" />
            </Bidang>
            <Bidang label="Klon entres" wajib>
              <Pilihan
                name="klonEntresId"
                required
                defaultValue={klonBedengId ? String(klonBedengId) : ""}
              >
                <option value="" disabled>— pilih klon —</option>
                {entresList.map((v) => (
                  <option key={v.id} value={v.id}>{v.nama}</option>
                ))}
              </Pilihan>
              {klonBedengId !== null && (
                <p className="mt-1 text-[11px] leading-tight text-samar">
                  Terisi dari klon bedeng ini. Satu bedeng hanya boleh satu klon —
                  bila keliru, ubah lewat &quot;Ganti klon entres&quot; pada kartu Rekap
                  klon entres.
                </p>
              )}
            </Bidang>
            <Bidang label="Jumlah siap sambung" wajib hint="Total batang bawah yang siap">
              <Isian name="jumlahMasuk" type="number" min={0} required />
            </Bidang>
            <Bidang label="Jumlah disambung" wajib>
              <Isian name="jumlahDisambung" type="number" min={0} required />
            </Bidang>
            <Bidang label="Sisa tidak disambung" hint="Wajib agar jumlah balance">
              <Isian name="sisaTidakDisambung" type="number" min={0} defaultValue={0} />
            </Bidang>
            <Bidang label="Alasan sisa">
              <Isian name="alasanSisa" className="font-sans" />
            </Bidang>
            <Bidang label="Petugas penyambung">
              <Pilihan name="petugasId" defaultValue="">
                <option value="">—</option>
                {petugasList.map((p) => (
                  <option key={p.id} value={p.id}>{p.nama}</option>
                ))}
              </Pilihan>
            </Bidang>
            <Bidang label="Metode">
              <Isian name="metode" className="font-sans" defaultValue="Sambung pucuk" />
            </Bidang>
            <Bidang label="Asal entres">
              <Isian name="asalEntres" className="font-sans" />
            </Bidang>
            <Bidang label="No. sertifikat entres">
              <Isian name="nomorSertifikatEntres" className="font-sans" />
            </Bidang>
          </div>
        </>
      )}

      {tahap === "monitoring" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Bidang label="Jumlah disambung (acuan)" hint="Populasi yang dinilai">
            <Isian name="jumlahMasuk" type="number" min={0} />
          </Bidang>
          <div />
          <Bidang label="Jumlah berhasil" wajib>
            <Isian name="jumlahBerhasil" type="number" min={0} required />
          </Bidang>
          <Bidang label="Jumlah gagal">
            <Isian name="jumlahGagal" type="number" min={0} />
          </Bidang>
          <Bidang label="Penyebab kegagalan" className="sm:col-span-2">
            <Isian name="penyebabKegagalan" className="font-sans" />
          </Bidang>
        </div>
      )}

      {tahap === "seleksi" && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Bidang label="Jumlah layak salur" wajib>
              <Isian name="jumlahLayak" type="number" min={0} required />
            </Bidang>
            <Bidang label="Perlu perawatan">
              <Isian name="jumlahPerluPerawatan" type="number" min={0} />
            </Bidang>
            <Bidang label="Reject">
              <Isian name="jumlahReject" type="number" min={0} />
            </Bidang>
          </div>
          <Bidang label="Alasan reject">
            <Isian name="alasanReject" className="font-sans" />
          </Bidang>
          <fieldset className="rounded border border-garis p-3">
            <legend className="px-1 text-xs font-medium text-redup">Pemeriksaan BPSB (opsional)</legend>
            <div className="grid gap-3 sm:grid-cols-4">
              <Bidang label="Tanggal">
                <Isian name="bpsbTanggal" type="date" />
              </Bidang>
              <Bidang label="Petugas/instansi">
                <Isian name="bpsbPetugas" className="font-sans" />
              </Bidang>
              <Bidang label="No. label">
                <Isian name="bpsbNomorLabel" className="font-sans" />
              </Bidang>
              <Bidang label="Jumlah lolos">
                <Isian name="bpsbJumlahLolos" type="number" min={0} />
              </Bidang>
            </div>
          </fieldset>
        </>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Bidang label="Nomor form (F-A)" hint="Salin dari kartu fisik">
          <Isian name="nomorForm" className="font-sans" />
        </Bidang>
      </div>
      <Bidang label="Catatan">
        <AreaTeks name="catatan" rows={2} className="font-sans" />
      </Bidang>

      {fotoAktif && (
        <Bidang
          label="Foto dokumentasi (opsional)"
          hint={`Berbasis sampel, maks ${MAKS_FOTO} foto — dipadatkan otomatis sebelum terkirim`}
        >
          <IsianFoto />
        </Bidang>
      )}

      {hasil.galat && <Pesan nada="bahaya">{hasil.galat}</Pesan>}
      {/* Kabar "tersimpan" naik ke snackbar bersama tombol Urungkan. Yang
          tinggal di sini hanya rincian selisihnya: kalimatnya panjang, perlu
          dicocokkan dengan angka di layar, dan tidak boleh menghilang sendiri
          setelah beberapa detik. */}
      {hasil.sukses && hasil.peringatan && (
        <Pesan nada="ingat">
          <b>Selisih tercatat (tidak diblokir):</b> {hasil.peringatan} Muncul di
          daftar tunggakan sampai dijelaskan.
        </Pesan>
      )}

      <Tombol varian="utama" type="submit" disabled={kirim}>
        {kirim ? "Menyimpan…" : "Simpan milestone"}
      </Tombol>
    </form>
  );
}
