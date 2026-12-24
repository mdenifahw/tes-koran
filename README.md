# Tes Koran — Latihan Kraepelin & Pauli

Aplikasi web sederhana dan responsif untuk latihan **Tes Koran** (**Kraepelin** dan **Pauli**) dengan antarmuka bersih, dukungan tema terang/gelap, serta analisis hasil psikotes 4 pilar.

## Fitur

- **Dua Mode Tes**:
  - **Kraepelin (↑)**: penjumlahan dua angka berdekatan dari bawah ke atas per kolom.
  - **Pauli (↓)**: penjumlahan dua angka berdekatan dari atas ke bawah.
- **Pengaturan Fleksibel**: pilihan durasi per kolom (`15`, `30`, `60` detik), jumlah kolom (`5`, `10`, `15`, `20`), **Mode Latihan** (umpan balik benar/salah langsung), serta isyarat suara lembut saat pindah kolom.
- **Input Nyaman**: mendukung keyboard angka `0`–`9`, `Backspace` untuk koreksi cepat, `Esc` untuk jeda, dan papan angka (*numpad*) di layar untuk perangkat sentuh.
- **Analisis Hasil & Grafik**:
  - **Kecepatan (Panker)**, **Ketelitian (Tianker)**, **Keajegan (Janker)**, dan **Ketahanan (Hanker)**.
  - **Grafik Kurva Kerja per Kolom** berbasis HTML5 Canvas.
  - **Riwayat Latihan** tersimpan otomatis di `localStorage` browser.

## Struktur Proyek

```text
.
├── index.html   # Struktur halaman utama
├── styles.css   # Desain sistem & tema terang/gelap (Vanilla CSS)
└── app.js       # Logika tes Kraepelin/Pauli, audio cue, analitik, & grafik
```

## Deploy ke Vercel

Proyek ini berupa situs statis murni tanpa proses build:
1. Impor repositori ini di [Vercel](https://vercel.com/new).
2. Biarkan **Framework Preset** pada `Other` dan **Output Directory** kosong/default (`.`).
3. Klik **Deploy**.
