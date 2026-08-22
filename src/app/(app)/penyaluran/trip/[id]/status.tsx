"use client";

import { Tombol } from "@/components/ui";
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
        <FormAksi action={ubahStatusTrip}>
          {(sedang) => (
            <>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="status" value={next.ke} />
              <Tombol varian="utama" type="submit" disabled={sedang}>
                {next.label}
              </Tombol>
            </>
          )}
        </FormAksi>
      )}
      {status !== "batal" && status !== "selesai" && (
        <FormAksi action={ubahStatusTrip} konfirmasi="Batalkan trip ini?">
          {(sedang) => (
            <>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="status" value="batal" />
              <Tombol
                varian="halus"
                type="submit"
                disabled={sedang}
                className="text-bahaya"
              >
                Batalkan trip
              </Tombol>
            </>
          )}
        </FormAksi>
      )}
    </div>
  );
}
