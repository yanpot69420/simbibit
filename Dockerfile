# Image produksi untuk Coolify. Satu container: Next.js + Chromium untuk cetak PDF.

FROM node:24-alpine AS base
# Chromium dipasang dari paket sistem; unduhan bawaan Puppeteer dilewati
# agar image tidak memuat dua salinan browser.
ENV PUPPETEER_SKIP_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser

# ---------- dependencies ----------
FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---------- build ----------
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Build Next.js pada 2 vCPU memakan 3-6 menit. Naikkan heap bila build kehabisan memori.
ENV NEXT_TELEMETRY_DISABLED=1 \
    NODE_OPTIONS=--max-old-space-size=2048
RUN npm run build

# ---------- runtime ----------
FROM base AS runner
WORKDIR /app
# HOSTNAME wajib 0.0.0.0: Docker menyetel env HOSTNAME ke id container, dan
# server standalone Next memakainya sebagai alamat bind — akibatnya
# localhost:3000 (yang diperiksa healthcheck Coolify) menolak koneksi.
#
# TZ wajib WITA. Container Alpine berjalan UTC, sedangkan seluruh tanggal di
# aplikasi ini adalah tanggal LAPANGAN di Konawe Selatan (UTC+8). Tanpa ini,
# antara 00:00 dan 08:00 WITA server masih menganggap hari kemarin: tanggal
# hari ini ditolak sebagai "di masa depan" saat input, periode laporan
# mingguan meleset satu hari, dan catatan baseline distempel tanggal keliru.
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    TZ=Asia/Makassar

# Chromium + font. Font wajib ada, tanpanya PDF tercetak berupa kotak-kotak.
# tzdata menyediakan berkas zona untuk TZ di atas; tanpa paket ini Alpine
# mengabaikan TZ dan diam-diam kembali ke UTC.
RUN apk add --no-cache \
      chromium \
      nss freetype harfbuzz ca-certificates \
      ttf-freefont font-noto \
      tzdata \
  && addgroup -g 1001 -S nodejs \
  && adduser -S nextjs -u 1001

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
# Migrasi disertakan agar bisa dijalankan dari dalam container saat rilis.
COPY --from=builder --chown=nextjs:nodejs /app/drizzle ./drizzle
# Skrip operasional (migrasi & seed). Sengaja .mjs polos yang hanya memakai
# dependency PRODUKSI: drizzle-kit dan tsx adalah devDependency dan tidak ikut
# ke image, sehingga `drizzle-kit migrate` / `tsx seed.ts` pasti gagal di sini.
COPY --from=builder --chown=nextjs:nodejs /app/scripts ./scripts
# Timpa dengan paket UTUH: tracer standalone hanya menyalin berkas yang
# di-import aplikasi, sehingga drizzle-orm/postgres-js/migrator (dipakai
# scripts/migrate.mjs, bukan aplikasi) tidak ikut. Keduanya tanpa dependency
# transitif, jadi dua COPY ini cukup.
COPY --from=deps --chown=nextjs:nodejs /app/node_modules/drizzle-orm ./node_modules/drizzle-orm
COPY --from=deps --chown=nextjs:nodejs /app/node_modules/postgres ./node_modules/postgres
COPY --from=deps --chown=nextjs:nodejs /app/node_modules/bcryptjs ./node_modules/bcryptjs

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
