import { wajibSesi } from "@/lib/guard";
import { Sidebar } from "./nav";

export default async function LayoutAplikasi({
  children,
}: {
  children: React.ReactNode;
}) {
  // Otorisasi sungguhan ada di sini, bukan di proxy.ts.
  const sesi = await wajibSesi();

  return (
    <div className="min-h-screen lg:flex">
      <Sidebar peran={sesi.peran} nama={sesi.nama} instansi={sesi.instansi} />

      {/* min-w-0 wajib: tanpa itu tabel lebar memaksa flex item melar
          dan seluruh halaman ikut menggeser horizontal. */}
      <div className="min-w-0 flex-1">
        <main className="mx-auto max-w-[1400px] p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
