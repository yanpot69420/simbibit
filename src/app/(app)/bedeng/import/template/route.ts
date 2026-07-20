import { NextResponse } from "next/server";
import { wajibBisaTulis } from "@/lib/guard";
import { bangunTemplate } from "@/lib/excel/baseline";

export async function GET() {
  await wajibBisaTulis();
  const buf = await bangunTemplate();
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "content-type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": 'attachment; filename="template-baseline-bedeng.xlsx"',
      "cache-control": "no-store",
    },
  });
}
