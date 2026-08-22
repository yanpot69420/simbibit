import { NextResponse } from "next/server";
import { wajibBisaTulis } from "@/lib/guard";
import { bangunTemplateMilestone } from "@/lib/excel/milestone-massal";

export async function GET() {
  await wajibBisaTulis();
  const buf = await bangunTemplateMilestone();
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "content-type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": 'attachment; filename="template-riwayat-milestone.xlsx"',
      "cache-control": "no-store",
    },
  });
}
