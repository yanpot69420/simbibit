import { permanentRedirect } from "next/navigation";

/** Alamat lama unduhan template; ikut pindah ke bawah `/blok`. */
export function GET() {
  permanentRedirect("/blok/import-milestone/template");
}
