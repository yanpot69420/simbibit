import { wajibSesi } from "@/lib/guard";
import { keluar } from "../login/actions";
import { Nav } from "./nav";
import { Lencana, Tombol } from "@/components/ui";

const LABEL_PERAN: Record<string, string> = {
  admin: "Admin teknis",
  operator: "Operator",
  viewer: "Pemeriksa",
};

export default async function LayoutAplikasi({
  children,
}: {
  children: React.ReactNode;
}) {
  // Otorisasi sungguhan ada di sini, bukan di proxy.ts.
  const sesi = await wajibSesi();

  return (
    <div className="min-h-screen">
      <header className="tanpa-cetak border-b border-garis bg-kertas">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5">
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-semibold tracking-tight">
              SIMBIBIT
            </span>
            <span className="hidden text-xs text-redup sm:inline">
              Persemaian Kakao Sambung Pucuk
            </span>
          </div>

          <div className="order-3 w-full sm:order-none sm:w-auto sm:flex-1">
            <Nav peran={sesi.peran} />
          </div>

          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-xs text-redup md:inline">
              {sesi.nama}
            </span>
            <Lencana nada={sesi.peran === "viewer" ? "ingat" : "netral"}>
              {LABEL_PERAN[sesi.peran]}
              {sesi.instansi ? ` · ${sesi.instansi.toUpperCase()}` : ""}
            </Lencana>
            <form action={keluar}>
              <Tombol varian="halus" type="submit" className="text-xs">
                Keluar
              </Tombol>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] p-4">{children}</main>
    </div>
  );
}
