#!/usr/bin/env bash
#
# Pulihkan database SIMBIBIT dari backup offsite.
#
# Definisi Selesai §1.1 butir 4: "Backup yang belum pernah dipulihkan bukan
# backup." Skrip ini dipakai untuk UJI RESTORE RUTIN, bukan hanya saat panik.
#
# Secara bawaan restore diarahkan ke database UJI yang terpisah, sehingga
# menjalankannya tidak pernah bisa merusak produksi. Menimpa produksi harus
# diminta secara eksplisit dan diketik konfirmasinya.
#
#   ./scripts/restore.sh latest                 # uji restore ke DB uji (aman)
#   ./scripts/restore.sh simbibit-20260921-...dump
#   ./scripts/restore.sh /path/lokal.dump
#   ./scripts/restore.sh latest --ke-produksi   # DARURAT: menimpa produksi
#
# Lihat docs/Runbook.md §5.

set -euo pipefail

cd "$(dirname "$0")/.."

if [ -f .env ]; then
  set -a; . ./.env; set +a
fi

BACKUP_PREFIX="${BACKUP_PREFIX:-backup}"
DB_UJI="${DB_UJI:-simbibit_uji_restore}"
export AWS_ACCESS_KEY_ID="${S3_ACCESS_KEY_ID:-}"
export AWS_SECRET_ACCESS_KEY="${S3_SECRET_ACCESS_KEY:-}"
export AWS_DEFAULT_REGION="${S3_REGION:-auto}"

galat() { echo "GAGAL: $*" >&2; exit 1; }

SUMBER="${1:-latest}"
KE_PRODUKSI="no"
[ "${2:-}" = "--ke-produksi" ] && KE_PRODUKSI="yes"

command -v pg_restore >/dev/null || galat "pg_restore tidak terpasang (paket postgresql-client)."
command -v psql       >/dev/null || galat "psql tidak terpasang."
[ -n "${DATABASE_URL:-}" ] || galat "DATABASE_URL belum diisi."

# --- pecah DATABASE_URL jadi basis + nama database ----------------------
URL_TANPA_KUERI="${DATABASE_URL%%\?*}"
BASIS_URL="${URL_TANPA_KUERI%/*}"       # postgres://user:pass@host:port
DB_PRODUKSI="${URL_TANPA_KUERI##*/}"    # nama database produksi

if [ "$KE_PRODUKSI" = "yes" ]; then
  DB_TUJUAN="$DB_PRODUKSI"
else
  DB_TUJUAN="$DB_UJI"
fi
URL_TUJUAN="${BASIS_URL}/${DB_TUJUAN}"
URL_ADMIN="${BASIS_URL}/postgres"

# --- ambil berkas dump --------------------------------------------------
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

if [ -f "$SUMBER" ]; then
  BERKAS="$SUMBER"
  echo "[1/4] pakai berkas lokal: ${BERKAS}"
else
  command -v aws >/dev/null || galat "aws CLI tidak terpasang."
  [ -n "${S3_ENDPOINT:-}" ] || galat "S3_ENDPOINT belum diisi."
  [ -n "${S3_BUCKET:-}" ]   || galat "S3_BUCKET belum diisi."

  if [ "$SUMBER" = "latest" ]; then
    echo "[1/4] mencari backup terbaru di s3://${S3_BUCKET}/${BACKUP_PREFIX}/"
    SUMBER="$(aws s3api list-objects-v2 \
      --bucket "$S3_BUCKET" --prefix "${BACKUP_PREFIX}/" \
      --endpoint-url "$S3_ENDPOINT" \
      --query 'sort_by(Contents,&LastModified)[-1].Key' --output text)"
    [ -n "$SUMBER" ] && [ "$SUMBER" != "None" ] || galat "Tidak ada backup di bucket."
    SUMBER="${SUMBER#"${BACKUP_PREFIX}/"}"
  fi

  echo "      unduh ${SUMBER}"
  BERKAS="$TMP/$(basename "$SUMBER")"
  aws s3 cp "s3://${S3_BUCKET}/${BACKUP_PREFIX}/${SUMBER}" "$BERKAS" \
    --endpoint-url "$S3_ENDPOINT" --only-show-errors
fi

[ -s "$BERKAS" ] || galat "Berkas dump kosong atau tidak ada."

# --- konfirmasi bila menimpa produksi -----------------------------------
if [ "$KE_PRODUKSI" = "yes" ]; then
  cat <<PERINGATAN

  !!! PERINGATAN !!!
  Database PRODUKSI "${DB_PRODUKSI}" akan DIHAPUS dan ditimpa isi backup:
      ${BERKAS}
  Seluruh data yang masuk setelah backup itu diambil akan HILANG.

PERINGATAN
  printf 'Ketik persis: PULIHKAN PRODUKSI > '
  read -r jawab
  [ "$jawab" = "PULIHKAN PRODUKSI" ] || galat "Dibatalkan (konfirmasi tidak cocok)."
fi

# --- siapkan database tujuan -------------------------------------------
echo "[2/4] siapkan database kosong: ${DB_TUJUAN}"
# Putuskan koneksi yang menempel agar DROP DATABASE tidak tertahan.
psql "$URL_ADMIN" -v ON_ERROR_STOP=1 -q -c \
  "select pg_terminate_backend(pid) from pg_stat_activity where datname='${DB_TUJUAN}' and pid<>pg_backend_pid();" >/dev/null
psql "$URL_ADMIN" -v ON_ERROR_STOP=1 -q -c "drop database if exists \"${DB_TUJUAN}\";"
psql "$URL_ADMIN" -v ON_ERROR_STOP=1 -q -c "create database \"${DB_TUJUAN}\";"

# --- pulihkan -----------------------------------------------------------
echo "[3/4] pg_restore ke ${DB_TUJUAN}"
pg_restore --dbname "$URL_TUJUAN" --no-owner --no-privileges --jobs 2 "$BERKAS"

# --- verifikasi ---------------------------------------------------------
echo "[4/4] verifikasi isi"
psql "$URL_TUJUAN" -v ON_ERROR_STOP=1 -At -c "
  select 'bedeng        : '||count(*) from bedeng
  union all select 'batch         : '||count(*) from batch
  union all select 'catatan_tahap : '||count(*) from catatan_tahap
  union all select 'bast          : '||count(*) from bast
  union all select 'users         : '||count(*) from users
  union all select 'snapshot      : '||count(*) from laporan_snapshot;
"

echo
echo "SELESAI. Restore berhasil ke database \"${DB_TUJUAN}\"."
if [ "$KE_PRODUKSI" != "yes" ]; then
  echo "Ini database UJI -- produksi \"${DB_PRODUKSI}\" tidak disentuh."
  echo "Catat tanggal uji restore ini di docs/Runbook.md §5.3."
fi
