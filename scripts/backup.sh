#!/usr/bin/env bash
#
# Backup database SIMBIBIT ke object storage OFFSITE.
#
# PRD §14 mewajibkan backup di luar disk VPS: bila disk VPS hilang, backup
# yang ikut hilang bukan backup. Karena itu berkas dump TIDAK ditinggal di
# VPS -- diunggah lalu dihapus lokal.
#
# Dijalankan dari cron di VPS. Lihat docs/Runbook.md §4.
#
#   ./scripts/backup.sh
#
# Variabel lingkungan yang dibutuhkan (dari .env atau env Coolify):
#   DATABASE_URL, S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY
# Opsional:
#   S3_REGION       (default: auto)
#   RETENSI_HARI    (default: 30)
#   BACKUP_PREFIX   (default: backup)

set -euo pipefail

cd "$(dirname "$0")/.."

# Muat .env bila ada (di Coolify variabel sudah ada di environment).
if [ -f .env ]; then
  set -a; . ./.env; set +a
fi

RETENSI_HARI="${RETENSI_HARI:-30}"
BACKUP_PREFIX="${BACKUP_PREFIX:-backup}"
export AWS_ACCESS_KEY_ID="${S3_ACCESS_KEY_ID:-}"
export AWS_SECRET_ACCESS_KEY="${S3_SECRET_ACCESS_KEY:-}"
export AWS_DEFAULT_REGION="${S3_REGION:-auto}"

galat() { echo "GAGAL: $*" >&2; exit 1; }

# --- prasyarat ---------------------------------------------------------
command -v pg_dump >/dev/null || galat "pg_dump tidak terpasang (paket postgresql-client)."
command -v aws     >/dev/null || galat "aws CLI tidak terpasang. Lihat Runbook §4.1."

[ -n "${DATABASE_URL:-}" ]          || galat "DATABASE_URL belum diisi."
[ -n "${S3_ENDPOINT:-}" ]           || galat "S3_ENDPOINT belum diisi."
[ -n "${S3_BUCKET:-}" ]             || galat "S3_BUCKET belum diisi."
[ -n "${AWS_ACCESS_KEY_ID}" ]       || galat "S3_ACCESS_KEY_ID belum diisi."
[ -n "${AWS_SECRET_ACCESS_KEY}" ]   || galat "S3_SECRET_ACCESS_KEY belum diisi."

# --- ambil dump --------------------------------------------------------
STEMPEL="$(date -u +%Y%m%d-%H%M%S)"
NAMA="simbibit-${STEMPEL}.dump"
TMP="$(mktemp -d)"
# Bersihkan berkas sementara apa pun hasil akhirnya (dump berisi data asli;
# jangan ditinggal tergeletak di disk VPS).
trap 'rm -rf "$TMP"' EXIT

echo "[1/4] pg_dump -> ${NAMA}"
# Format custom (-Fc): terkompresi dan bisa di-restore selektif dengan pg_restore.
pg_dump "$DATABASE_URL" --format=custom --no-owner --no-privileges --file="$TMP/$NAMA"

UKURAN=$(wc -c < "$TMP/$NAMA")
# Dump sehat selalu jauh di atas 10 KB. Ini menangkap kasus dump kosong
# karena kredensial salah tetapi pg_dump tetap keluar dengan status 0.
[ "$UKURAN" -gt 10240 ] || galat "Dump hanya ${UKURAN} byte -- kemungkinan kosong. Backup dibatalkan."
echo "      ukuran: $(( UKURAN / 1024 )) KB"

# --- unggah offsite ----------------------------------------------------
TUJUAN="s3://${S3_BUCKET}/${BACKUP_PREFIX}/${NAMA}"
echo "[2/4] unggah -> ${TUJUAN}"
aws s3 cp "$TMP/$NAMA" "$TUJUAN" --endpoint-url "$S3_ENDPOINT" --only-show-errors

# --- verifikasi objek benar-benar ada ----------------------------------
echo "[3/4] verifikasi objek di storage"
aws s3api head-object --bucket "$S3_BUCKET" --key "${BACKUP_PREFIX}/${NAMA}" \
  --endpoint-url "$S3_ENDPOINT" >/dev/null \
  || galat "Objek tidak ditemukan setelah unggah. Backup TIDAK sah."

# --- retensi -----------------------------------------------------------
echo "[4/4] hapus backup lebih tua dari ${RETENSI_HARI} hari"
BATAS="$(date -u -d "${RETENSI_HARI} days ago" +%Y-%m-%dT%H:%M:%SZ 2>/dev/null \
  || date -u -v-"${RETENSI_HARI}"d +%Y-%m-%dT%H:%M:%SZ)"

LAMA="$(aws s3api list-objects-v2 \
  --bucket "$S3_BUCKET" --prefix "${BACKUP_PREFIX}/" \
  --endpoint-url "$S3_ENDPOINT" \
  --query "Contents[?LastModified<'${BATAS}'].Key" --output text 2>/dev/null || true)"

if [ -n "$LAMA" ] && [ "$LAMA" != "None" ]; then
  for kunci in $LAMA; do
    echo "      hapus ${kunci}"
    aws s3 rm "s3://${S3_BUCKET}/${kunci}" --endpoint-url "$S3_ENDPOINT" --only-show-errors
  done
else
  echo "      tidak ada yang kedaluwarsa"
fi

echo "SELESAI: ${TUJUAN}"
echo "Ingat: backup baru jadi backup setelah PERNAH dipulihkan."
echo "Uji restore bulanan: ./scripts/restore.sh latest"
