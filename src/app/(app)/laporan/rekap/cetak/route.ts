import { wajibSesi } from '@/lib/guard';
import { layaniCetakRekap } from './handler';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const sesi = await wajibSesi();
  return layaniCetakRekap(request, sesi);
}
