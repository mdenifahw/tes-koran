# Tes Koran — Latihan Kraepelin & Pauli

Aplikasi web ringan dan tenang untuk latihan **Tes Koran** (**Kraepelin** dan **Pauli**) dengan soal tepat di tengah layar, pilihan alur gulir terus-menerus atau transisi antar kolom seperti tes asli, tiga opsi pengaturan waktu, serta pilihan layout papan angka sesuai kenyamanan pengguna.

## Fitur Utama

- **Tampilan Soal Tepat di Tengah & Bersih**: angka soal berada tepat di poros tengah tanpa kotak input di sampingnya, dipadukan pita fokus tetap dan tema terang/gelap rendah silau.
- **Dua Pilihan Alur Lembar Soal**:
  - **Transisi antar kolom (Tes asli)**: lembar bergeser secara horizontal ke kolom baru tiap interval waktu selesai, dilengkapi indikator progres kolom.
  - **Gulir terus-menerus**: soal mengalir dalam satu jalur vertikal panjang tanpa putus dengan garis batas waktu otomatis.
- **Tiga Opsi Pengaturan Waktu**:
  - **Hitung per Menit**: pilih durasi menit (`1–15` mnt atau kustom) untuk mengukur kecepatan tiap 1 menit.
  - **Kombinasi Kolom (Tes Asli)**: atur **Durasi per Kolom** (`15–60` detik / kustom) dan **Jumlah Kolom** (`5–50` kolom / kustom), plus preset cepat `15 dtk × 40 kol`.
- **Pilihan Layout Papan Angka (Keyboard)**:
  - **Telepon** (`1-2-3` di atas), **Kalkulator / PC** (`7-8-9` di atas), **Baris Angka** (`1–5 / 6–0`), atau **Sembunyikan** (khusus keyboard fisik). Bisa diganti di halaman awal maupun langsung saat tes berjalan.
- **Analisis Hasil**: kecepatan (Panker), ketelitian (Tianker), keajegan (Janker), ketahanan (Hanker), grafik kurva kerja, serta riwayat latihan lokal.

## Deploy ke Vercel

Situs statis murni tanpa proses build:
1. Impor repositori ini di [Vercel](https://vercel.com/new).
2. Biarkan **Framework Preset** pada `Other`, **Build Command** kosong, dan **Output Directory** kosong.
3. Klik **Deploy**.
