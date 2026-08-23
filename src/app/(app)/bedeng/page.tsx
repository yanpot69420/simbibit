import { permanentRedirect } from "next/navigation";

/**
 * Alamat lama layar Blok.
 *
 * Layar ini pindah ke `/blok` supaya alamatnya sesuai dengan namanya di menu —
 * dulu menu "Blok" membuka `/bedeng`, dan itu menyulitkan siapa pun yang
 * mencoba menebak alamat atau membaca riwayat peramban. Pengalihan
 * dipertahankan PERMANEN: tautan yang sudah beredar dan penanda buku peramban
 * tidak boleh patah hanya karena strukturnya dirapikan.
 */
export default function BedengLama() {
  permanentRedirect("/blok");
}
