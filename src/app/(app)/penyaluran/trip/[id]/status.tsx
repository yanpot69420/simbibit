"use client";

import { ubahStatusTrip } from "../actions";
import { FormAksi } from "@/components/form-aksi";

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
        <FormAksi
          action={ubahStatusTrip}
          nilai={{ id, status: next.ke }}
          label={next.label}
          varian="utama"
        />
      )}
      {status !== "batal" && status !== "selesai" && (
        <FormAksi
          action={ubahStatusTrip}
          konfirmasi="Batalkan trip ini?"
          nilai={{ id, status: "batal" }}
          label="Batalkan trip"
          kelasTombol="text-bahaya"
        />
      )}
    </div>
  );
}
