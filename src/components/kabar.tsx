"use client";

/**
 * Snackbar: kabar pendek tentang apa yang barusan terjadi, beserta tombol
 * untuk mengurungkannya.
 *
 * KENAPA TIDAK MENGGANTIKAN PESAN INLINE.
 * Pesan sukses layak melayang lalu hilang — ia hanya menjawab "tersimpan?".
 * Galat validasi TIDAK: pemakai yang sedang membetulkan isian butuh
 * keterangannya tetap di dekat isian selama ia mengetik, dan pesan yang
 * menghilang setelah sepuluh detik justru memaksanya menekan Simpan lagi
 * hanya untuk membaca ulang alasannya. Karena itu sukses dan peringatan naik
 * ke snackbar, galat tetap di tempatnya — kecuali pada tombol baris tabel
 * yang memang tidak punya tempat menaruh pesan.
 *
 * AKSESIBILITAS. Wadahnya `aria-live` supaya pembaca layar mengumumkan kabar
 * tanpa memindahkan fokus; kabar galat memakai `role="alert"` agar
 * didahulukan.
 *
 * Hitungan mundurnya BERHENTI (WCAG 2.2.1) pada empat keadaan, bukan satu:
 * penunjuk masuk, jari menyentuh, kabar mendapat fokus papan ketik, dan tab
 * sedang tidak terlihat. Bertumpu pada hover saja tidak cukup — di layar
 * sentuh hover tidak pernah terjadi, sehingga tombol Undo di ponsel akan
 * lenyap tanpa ada cara menahannya; dan tab yang ditinggal sebentar akan
 * kembali dengan kabar yang sudah habis waktunya tanpa pernah terbaca.
 */

import {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import type { HasilAksi, TokenUrung } from "@/lib/hasil-aksi";
import { ambilKabarUrung, urungkan } from "@/app/(app)/urung-actions";

type Nada = "baik" | "ingat" | "bahaya";

export type IsiKabar = {
  nada: Nada;
  pesan: string;
  /** Bila ada, snackbar menampilkan tombol Urungkan. */
  urung?: TokenUrung;
};

type Kabar = IsiKabar & { id: number };

/*
 * Kabar ber-Undo hidup lebih lama: pemakai harus sempat membaca kalimatnya
 * DULU, baru memutuskan. Yang tanpa Undo cukup selewat — ia hanya menegaskan
 * apa yang sudah terlihat berubah di layar.
 */
const UMUR_MS: Record<"biasa" | "berundo", number> = { biasa: 6000, berundo: 12000 };

type Konteks = {
  tampilkan: (k: IsiKabar) => void;
  tutup: (id: number) => void;
};

const KonteksKabar = createContext<Konteks>({
  tampilkan: () => {},
  tutup: () => {},
});

export function PenyediaKabar({ children }: { children: React.ReactNode }) {
  const [daftar, setDaftar] = useState<Kabar[]>([]);
  const berikutnya = useRef(1);

  const tutup = useCallback((id: number) => {
    setDaftar((d) => d.filter((k) => k.id !== id));
  }, []);

  const tampilkan = useCallback((k: IsiKabar) => {
    const id = berikutnya.current++;
    // Tiga sekaligus sudah cukup: tumpukan yang lebih tinggi menutupi isi
    // halaman dan tidak ada yang sempat terbaca.
    setDaftar((d) => [...d.slice(-2), { ...k, id }]);
  }, []);

  return (
    <KonteksKabar.Provider value={{ tampilkan, tutup }}>
      {children}

      {/* Suspense wajib: `useSearchParams` membuat komponennya dirender
          hanya di klien. */}
      <Suspense fallback={null}>
        <PembacaUrungUrl />
      </Suspense>

      <div
        aria-live="polite"
        aria-relevant="additions"
        className="tanpa-cetak pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 p-3 sm:items-end sm:p-4"
      >
        {daftar.map((k) => (
          <BarisKabar key={k.id} kabar={k} tutup={tutup} tampilkan={tampilkan} />
        ))}
      </div>
    </KonteksKabar.Provider>
  );
}

export function useKabar() {
  return useContext(KonteksKabar);
}

/* -------------------------------------------------------------------- */

const GAYA: Record<Nada, string> = {
  baik: "border-baik/40 bg-baik-terang text-tinta",
  ingat: "border-ingat/40 bg-ingat-terang text-tinta",
  bahaya: "border-bahaya/40 bg-bahaya-terang text-tinta",
};

const TITIK: Record<Nada, string> = {
  baik: "bg-baik",
  ingat: "bg-ingat",
  bahaya: "bg-bahaya",
};

function BarisKabar({
  kabar,
  tutup,
  tampilkan,
}: {
  kabar: Kabar;
  tutup: (id: number) => void;
  tampilkan: (k: IsiKabar) => void;
}) {
  const [tertahan, setTertahan] = useState(false);
  const [tabTersembunyi, setTabTersembunyi] = useState(false);
  const [sedangUrung, mulaiUrung] = useTransition();
  const acuan = useRef<HTMLDivElement>(null);

  /*
   * Penahan dipasang sebagai pendengar ASLI pada elemennya, bukan lewat prop
   * `onPointerEnter`/`onFocus`.
   *
   * Bukan pilihan gaya — hasil pengujian di peramban. Pada elemen yang sama,
   * `onTouchStart` terpanggil dengan baik sementara `onPointerEnter` dan
   * `onFocusCapture` tidak pernah, padahal `pointerenter` dan `mouseenter`
   * terbukti benar-benar terbit di elemen itu (terlihat oleh pendengar tangkap
   * di document). Peristiwa masuk/keluar dan fokus disintesis React dari
   * pasangan over/out yang didelegasikan ke akar, dan sintesis itu tidak
   * sampai ke kabar yang lahir belakangan di bawah pembungkus
   * `pointer-events-none`.
   *
   * `pointerenter`/`pointerleave` asli terbit langsung pada elemennya
   * sehingga tidak bergantung pada pendelegasian sama sekali. `focusin`/
   * `focusout` dipakai alih-alih `focus`/`blur` karena keduanya menggelembung
   * dari tombol di dalam kabar.
   */
  useEffect(() => {
    const el = acuan.current;
    if (!el) return;
    const tahan = () => setTertahan(true);
    const lepas = () => setTertahan(false);
    el.addEventListener("pointerenter", tahan);
    el.addEventListener("pointerleave", lepas);
    el.addEventListener("touchstart", tahan, { passive: true });
    el.addEventListener("focusin", tahan);
    el.addEventListener("focusout", lepas);
    return () => {
      el.removeEventListener("pointerenter", tahan);
      el.removeEventListener("pointerleave", lepas);
      el.removeEventListener("touchstart", tahan);
      el.removeEventListener("focusin", tahan);
      el.removeEventListener("focusout", lepas);
    };
  }, []);

  /*
   * Tab yang sedang tidak terlihat ikut menahan hitungan mundur.
   *
   * Pewaktu terus berjalan saat tab ditinggalkan, jadi tanpa ini kabar yang
   * muncul tepat sebelum pemakai berpindah tab akan sudah lenyap saat ia
   * kembali — bersama tombol Urungkan yang tidak pernah sempat dilihatnya.
   * Keadaannya disetel di dalam pendengar peristiwa, bukan di badan efek.
   */
  useEffect(() => {
    const ubah = () => setTabTersembunyi(document.hidden);
    ubah();
    document.addEventListener("visibilitychange", ubah);
    return () => document.removeEventListener("visibilitychange", ubah);
  }, []);

  /*
   * Satu pewaktu per kabar, dipasang ulang saat penahanan dilepas. `tutup`
   * dipanggil dari dalam callback pewaktu — bukan dari badan efek — sehingga
   * tidak ada pembaruan keadaan yang terjadi saat render.
   */
  useEffect(() => {
    if (tertahan || tabTersembunyi || sedangUrung) return;
    const umur = kabar.urung ? UMUR_MS.berundo : UMUR_MS.biasa;
    const p = setTimeout(() => tutup(kabar.id), umur);
    return () => clearTimeout(p);
  }, [kabar.id, kabar.urung, tertahan, tabTersembunyi, sedangUrung, tutup]);

  const urungkanIni = () => {
    if (!kabar.urung) return;
    const auditId = kabar.urung.auditId;
    mulaiUrung(async () => {
      const fd = new FormData();
      fd.set("auditId", String(auditId));
      const hasil = await urungkan({}, fd);
      tutup(kabar.id);
      tampilkan(
        hasil.galat
          ? { nada: "bahaya", pesan: hasil.galat }
          : { nada: "baik", pesan: String(hasil.sukses ?? "Perubahan diurungkan.") },
      );
    });
  };

  return (
    <div
      ref={acuan}
      role={kabar.nada === "bahaya" ? "alert" : "status"}
      /* Keadaan penahan dicerminkan ke DOM supaya bisa diperiksa uji
         peramban tanpa mengintip keadaan React. */
      data-tahan={tertahan ? "1" : "0"}
      className={cn(
        "pointer-events-auto flex w-full max-w-md items-start gap-2.5 rounded-lg border px-3.5 py-2.5",
        "shadow-[0_6px_24px_rgba(16,24,40,.18)] motion-safe:animate-[kabar-masuk_.18s_ease-out]",
        GAYA[kabar.nada],
      )}
    >
      <span
        aria-hidden
        className={cn("mt-1.5 size-2 shrink-0 rounded-full", TITIK[kabar.nada])}
      />
      <p className="min-w-0 flex-1 text-sm leading-snug">{kabar.pesan}</p>

      {kabar.urung && (
        <button
          type="button"
          onClick={urungkanIni}
          disabled={sedangUrung}
          className="shrink-0 rounded-md border border-current/25 px-2 py-1 text-xs font-semibold underline-offset-2 hover:underline disabled:opacity-50"
        >
          {sedangUrung ? "Mengurungkan…" : "Urungkan"}
        </button>
      )}

      <button
        type="button"
        onClick={() => tutup(kabar.id)}
        aria-label="Tutup kabar"
        className="shrink-0 rounded-md px-1 text-redup hover:text-tinta"
      >
        ×
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------- */
/* Jembatan dari hasil server action ke snackbar                         */
/* -------------------------------------------------------------------- */

/**
 * Membungkus sebuah server action sehingga hasilnya otomatis muncul sebagai
 * snackbar. Dipakai sebagai ganti aksi aslinya di `useActionState`:
 *
 *   const [hasil, aksi, sedang] = useActionState(useAksiKabar(simpanLog), awal);
 *
 * Kabarnya dipicu di dalam pembungkus aksi, BUKAN lewat `useEffect` yang
 * mengamati hasil. Bedanya penting: hasil yang sama bisa dirender ulang
 * berkali-kali (mis. saat komponen induk berubah) dan pengamat akan
 * memunculkan kabar yang sama berulang kali, sementara pembungkus hanya
 * berjalan sekali per pengiriman.
 */
export function useAksiKabar<S extends HasilAksi>(
  aksi: (prev: S, fd: FormData) => Promise<S>,
  opsi: {
    /** Teks bila aksi hanya mengembalikan `sukses: true` tanpa kalimat. */
    sukses?: string;
    /** Setel bila form sudah menampilkan galatnya sendiri di dekat isian. */
    galatInline?: boolean;
  } = {},
): (prev: S, fd: FormData) => Promise<S> {
  const { tampilkan } = useKabar();

  return async (prev, fd) => {
    const hasil = await aksi(prev, fd);

    if (hasil.galat) {
      if (!opsi.galatInline) tampilkan({ nada: "bahaya", pesan: hasil.galat });
      return hasil;
    }

    if (hasil.sukses === undefined || hasil.sukses === false) return hasil;

    const teks =
      typeof hasil.sukses === "string" ? hasil.sukses : (opsi.sukses ?? "Tersimpan.");

    /*
     * Peringatan panjang (mis. jumlah baris berselisih hasil import) tetap
     * dibaca di layar, bukan disalin ke snackbar. Snackbar hanya berganti
     * nada dan menunjuk ke sana — kalimat sepanjang tiga baris di kotak yang
     * menghilang sendiri tidak akan pernah selesai dibaca.
     */
    tampilkan({
      nada: hasil.peringatan ? "ingat" : "baik",
      pesan: hasil.peringatan ? `${teks} Ada peringatan — lihat rinciannya di layar.` : teks,
      urung: hasil.urung,
    });

    return hasil;
  };
}

/* -------------------------------------------------------------------- */
/* Kabar yang dititipkan lewat URL                                       */
/* -------------------------------------------------------------------- */

/**
 * Memunculkan snackbar untuk aksi yang mengalihkan halaman dari server.
 *
 * Hapus blok dan hapus draft BAST membuat halaman yang sedang dibuka lenyap,
 * jadi keduanya WAJIB mengalihkan lewat `redirect()` di server — pengalihan
 * dari klien selalu kalah cepat dari penyegaran dan pemakai mendarat di 404
 * (lihat `kabarUrungTertunda`). Tetapi `redirect()` melempar, sehingga tidak
 * ada hasil yang bisa dibaca `useActionState`.
 *
 * Jembatannya: aksi menitipkan nomor entri audit di URL tujuan, komponen ini
 * menukarnya dengan kalimat dan token Undo yang sebenarnya, lalu MEMBERSIHKAN
 * parameternya supaya menekan muat-ulang tidak memunculkan kabar yang sama
 * berulang kali.
 */
function PembacaUrungUrl() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { tampilkan } = useKabar();
  const sudahDitangani = useRef<string | null>(null);
  const token = params.get("urung");

  useEffect(() => {
    if (!token || sudahDitangani.current === token) return;
    sudahDitangani.current = token;

    const sisa = new URLSearchParams(params.toString());
    sisa.delete("urung");
    const query = sisa.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });

    let dibatalkan = false;
    void ambilKabarUrung(Number(token)).then((k) => {
      if (!dibatalkan && k) tampilkan({ nada: "baik", pesan: k.pesan, urung: k.urung });
    });
    return () => {
      dibatalkan = true;
    };
  }, [token, params, pathname, router, tampilkan]);

  return null;
}
