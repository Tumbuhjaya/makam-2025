# Diskusi: Pool Pemohon & Jenazah (BELUM FINAL)

Status: diskusi berjalan, belum ada desain yang disetujui. Belum ada kode yang ditulis.
Tanggal: 2026-12-09

## Permintaan
- Login pemohon pakai NIK (UI sudah ada di commit f16a882, `dashboard_pemohon.ejs` masih data dummy).
- CRUD pemohon, CRUD jenazah.
- Pool pemohon & jenazah, pool terhubung ke makam / makam_tambahan.
- Normalisasi pemohon yang sama jadi 1.

## Kondisi sekarang (dicek dari DB)
- Tabel `permohonan` sebenarnya berisi data pemohon (nama_ahli_waris, nik, hp, email, alamat).
  Sejarah: awalnya 1 permohonan banyak jenazah, lalu diubah jadi 1 jenazah banyak pemohon.
- Jalur: jenazah -> permohonan -> dokument -> perpanjangan.
  - `permohonan.jenazah_id`; `perpanjangan.permohonan_id` (51.449 dari 51.451 terisi).
- 47.071 permohonan aktif, 43.338 jenazah berbeda:
  - 39.745 jenazah punya 1 pemohon, 3.467 punya 2, 126 punya 3+.
- Kualitas NIK: hanya 12.720 (27%) yang valid 16 digit; 34.007 kosong; ada NIK dummy
  (mis. `1234567890123456` dipakai 15 nama).
- 858 nama muncul dengan lebih dari satu NIK berbeda (sebagian kemungkinan orang lain).
- `jenazah.pemohon_id` sudah ada tapi isinya 0 semua.
- `jenazah.makam_id` + `kategori_tpu` sekarang menghubungkan jenazah ke makam / makam_tambahan.

## Model yang dimaksud user
```
pemohon ──┐
          ├──> POOL ──> makam / makam_tambahan
jenazah ──┘
```
- pemohon & jenazah tidak terhubung langsung; bertemu di pool.
- Kasus: makam tumpang (banyak jenazah satu pool), ahli waris >1 (banyak pemohon satu pool),
  pesan tempat makam (pool tanpa jenazah), login NIK -> pemohon -> pool -> makam & jenazah.

## Pertanyaan terbuka
1. Apakah 1 makam / 1 makam_tambahan = 1 pool? (usul Claude: ya, kecuali ada kasus satu liang
   dipegang dua pihak terpisah). Menentukan cara bentuk pool dari data lama, dan apakah
   perpanjangan/retribusi pindah menempel ke pool.
2. Aturan "pemohon yang sama" untuk normalisasi:
   - (a) NIK valid saja + gabung manual oleh admin (usul Claude),
   - (b) NIK, atau nama + kelurahan/alamat bila NIK kosong,
   - (c) nama saja (risiko salah gabung -> orang lain bisa lihat izin orang lain lewat login).
3. Nasib tabel `permohonan`, `dokument`, `perpanjangan`: tetap sebagai penghubung atau dipindah ke pool.

## Langkah berikut
Jawab pertanyaan terbuka -> pilih pendekatan -> tulis desain -> disetujui -> rencana implementasi.
