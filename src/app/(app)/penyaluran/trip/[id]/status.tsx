"use client";

import { Tombol } from "@/components/ui";
import { ubahStatusTrip } from "../actions";

/** Tombol transisi status trip: rencana → berangkat → selesai, atau batal. */
export function AksiStatus({ id, status }: { id: number; status: string }) {
  const lanjut: Record<string, { ke: string; label: string }> = {
    rencana: { ke: "berangkat", label: "Tandai berangkat" },
    berangkat: { ke: "selesai", label: "Tandai selesai" },
  };
  const next = lanjut[status];

  return (
    <div className="flex flex-wrap gap-2">
      {next && (
        <form action={ubahStatusTrip}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="status" value={next.ke} />
          <Tombol varian="utama" type="submit">{next.label}</Tombol>
        </form>
      )}
      {status !== "batal" && status !== "selesai" && (
        <form
          action={ubahStatusTrip}
          onSubmit={(e) => {
            if (!confirm("Batalkan trip ini?")) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="status" value="batal" />
          <Tombol varian="halus" type="submit" className="text-bahaya">Batalkan trip</Tombol>
        </form>
      )}
    </div>
  );
}
