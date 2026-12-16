import { wajibBisaTulis } from "@/lib/guard";
import { bangunTemplatePemeliharaan } from "@/lib/excel/pemeliharaan";

export const runtime = "nodejs";

export async function GET() {
  await wajibBisaTulis();
  const buffer = await bangunTemplatePemeliharaan();
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="Template_Impor_Riwayat_Pemeliharaan.xlsx"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
