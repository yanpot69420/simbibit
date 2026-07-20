import Link from "next/link";
import { Kosong, Lencana } from "@/components/ui";
import type { Tunggakan } from "@/lib/tunggakan";

const LABEL: Record<Tunggakan["jenis"], string> = {
  monitoring: "Monitoring",
  selisih: "Selisih",
  trip: "Trip",
};

export function DaftarTunggakan({ butir }: { butir: Tunggakan[] }) {
  if (butir.length === 0) {
    return <Kosong>Tidak ada yang menunggu. Input harian sudah bersih.</Kosong>;
  }

  return (
    <ul className="divide-y divide-garis/70">
      {butir.map((b, i) => (
        <li key={`${b.jenis}-${i}`} className="py-2 first:pt-0 last:pb-0">
          <Link href={b.href} className="group flex items-start gap-3">
            <Lencana nada={b.mendesak ? "bahaya" : "netral"} className="mt-0.5">
              {LABEL[b.jenis]}
            </Lencana>
            <span className="min-w-0 flex-1">
              <span className="block text-sm group-hover:underline">
                {b.judul}
              </span>
              <span className="block text-xs text-redup">{b.keterangan}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
