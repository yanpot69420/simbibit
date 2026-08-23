import { permanentRedirect } from "next/navigation";

/** Alamat lama; layar import ikut pindah ke bawah `/blok`. */
export default function ImportLama() {
  permanentRedirect("/blok/import-milestone");
}
