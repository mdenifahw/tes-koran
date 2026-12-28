# Tes Koran — Latihan Kraepelin & Pauli

Aplikasi web ringan dan tenang untuk latihan **Tes Koran** (**Kraepelin** dan **Pauli**) dengan tampilan menyerupai lembar kerja kertas asli, tiga opsi pengaturan waktu, serta transisi guliran fokus setiap soal terjawab.

## Fitur Utama

- **Tampilan Natural & Nyaman di Mata**: desain bersih bergaya kertas latihan dengan mode terang/gelap yang rendah silau.
- **Tiga Opsi Pengaturan Waktu**:
  - **Hitung per Menit**: pilih total durasi dalam menit (`1`, `2`, `3`, `5`, `10`, `15` mnt atau kustom) untuk berlatih kecepatan tiap 1 menit. Pada mode Pauli, penanda batas menit ditambahkan otomatis tanpa memutus aliran soal.
  - **Kombinasi Kolom (Simulasi Tes Asli)**: atur **Durasi per Kolom** (`15–60` detik / kustom) dan **Jumlah Kolom** (`5–50` kolom / kustom), lengkap dengan preset cepat tes asli (`15 dtk × 40 kolom`).
- **Guliran Fokus per Soal**: lembar angka bergulir halus secara vertikal setiap 1 soal dijawab — ke atas untuk **Kraepelin** dan ke bawah untuk **Pauli** — dengan pita fokus tetap di tengah layar.
- **Input Fleksibel**: keyboard angka `0`–`9`, `Backspace` untuk koreksi, `Esc` untuk jeda, serta papan angka di layar yang dapat ditampilkan atau disembunyikan.
- **Analisis Hasil**: kecepatan (Panker), ketelitian (Tianker), keajegan (Janker), ketahanan (Hanker), grafik kurva kerja, serta riwayat latihan lokal.

## Deploy ke Vercel

Situs statis murni tanpa proses build:
1. Impor repositori ini di [Vercel](https://vercel.com/new).
2. Biarkan **Framework Preset** pada `Other`, **Build Command** kosong, dan **Output Directory** kosong.
3. Klik **Deploy**.
