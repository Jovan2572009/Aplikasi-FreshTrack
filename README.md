# FreshTrack

**Sistem Manajemen Inventaris dan Kedaluwarsa Buah & Sayur**

FreshTrack adalah aplikasi web berbasis **Python (Flask)** dan **Microsoft SQL Server (T-SQL)** yang dirancang untuk membantu operasional toko buah dan sayur dalam mengelola stok berbasis *batch*, menerapkan penjualan dengan metode **FEFO (*First Expired, First Out*)**, memantau masa kedaluwarsa, mengelola diskon per *batch* (*anti-overlap*), merakit produk parcel/kupas, serta mencatat pemusnahan stok.

---

## Fitur Utama

* **Autentikasi & Hak Akses Berbasis Role (`ADMIN`, `GUDANG`, `KASIR`)**
  * Pengalihan otomatis setelah login sesuai peran pengguna.
  * Password di-hash menggunakan `werkzeug.security` (dengan migrasi otomatis dari hash demo pada saat login pertama).
* **Dashboard Operasional**
  * 6 kartu ringkasan KPI (total produk, batch aktif, mendekati ED $\le 3$ hari, batch kedaluwarsa, omzet hari ini, dan pembelian terbaru).
  * Tabel pemantauan *batch* stok dengan urutan FEFO dan label peringatan (`AMAN`, `WASPADA`, `KRITIS`, `LEWAT ED`).
  * Tombol sinkronisasi status kedaluwarsa & batch habis (`sp_sinkronkan_status_kedaluwarsa`).
* **Manajemen Data Master**
  * CRUD lengkap (khusus `ADMIN`) untuk Kategori Produk (`BUAH`/`SAYUR`), Produk (`SEGAR`/`KUPAS`/`PARCEL`), Supplier, Pelanggan, dan Pengguna.
* **Operasional Gudang**
  * **Transaksi Pembelian:** Input pembelian multi-item dari supplier yang otomatis membentuk *batch* stok baru (`sp_input_pembelian`).
  * **Riwayat Pembelian:** Bersifat permanen (*immutable*) dan dilengkapi modal rincian item.
  * **Daftar Stok Batch & Pemantauan Kedaluwarsa:** Filter status, pencarian cepat, serta tombol tindakan cepat untuk diskon atau pemusnahan.
  * **Perakitan Parcel / Produk Kupas:** Memotong stok bahan baku dan membentuk *batch* hasil dengan HPP `NULL` dan ED hasil $\le$ ED bahan terawal (`sp_rakit_parcel_kupas`).
  * **Aturan Diskon Per Batch:** Pengaturan persentase diskon dengan validasi *anti-overlap* (*no stacking*).
  * **Pemusnahan Stok:** Pencatatan barang rusak/kedaluwarsa (`sp_musnahkan_stok`).
* **Kasir & Transaksi Penjualan (POS)**
  * Deteksi otomatis harga **ECERAN** atau **GROSIR** dan diskon per batch melalui `fn_hitung_harga_efektif`.
  * *Preview* alokasi **FEFO** multi-batch secara otomatis (`fn_preview_alokasi_fefo`).
  * Mendukung pembayaran `TUNAI` (hitung kembalian otomatis), `QRIS`, `TRANSFER`, dan `DEBIT`.
  * Checkout wajib lunas melalui `sp_checkout_penjualan` dan riwayat penjualan bersifat *immutable*.
* **Pusat Laporan & Cetak PDF**
  * Laporan Stok & Kedaluwarsa, Pembelian, Penjualan, dan Pemusnahan.
  * Mendukung filter tanggal/kategori/supplier/metode bayar dan cetak langsung format **A4 *landscape***.

---

## Teknologi yang Digunakan

* **Backend:** Python 3, Flask, `pyodbc`, `python-dotenv`, `werkzeug`, `tzdata`
* **Database:** Microsoft SQL Server (T-SQL) — Tabel, Indeks, Function, View, TVP, Stored Procedure, dan Trigger
* **Frontend:** HTML5, CSS3, Vanilla JavaScript (`fetch` API)

---

## Struktur File Proyek

```text
freshtrack/
├── app.py                        # Backend Flask & endpoint REST API
├── db.py                         # Koneksi SQL Server (pyodbc) & konverter DECIMAL
├── app.js                        # Helper frontend (API, session, format Rupiah/Qty)
├── style.css                     # Stylesheet utama aplikasi
├── requirements.txt              # Daftar dependensi Python
├── db_inventaris_buah_sayur.sql  # Skrip lengkap DDL, Function, View, SP, Trigger & Seed
├── .env.example                  # Template konfigurasi environment
├── .gitignore                    # Daftar file yang diabaikan Git (.env, venv/, __pycache__/)
├── login.html                    # Halaman autentikasi pengguna
├── dashboard.html                # Halaman dashboard KPI & alert FEFO
├── data-master.html              # Halaman CRUD 5 tabel master
├── operasional-gudang.html       # Halaman 7 modul operasional gudang
├── kasir-penjualan.html          # Halaman POS kasir & riwayat penjualan
└── laporan.html                  # Halaman pusat laporan & cetak A4 landscape
```

> **Catatan:** File `.env`, folder `venv/` / `.venv/`, serta `__pycache__/` sudah diabaikan di `.gitignore` agar kredensial lokal dan environment virtual tidak ikut ter-upload ke GitHub.

---

## Prasyarat

* **Python** 3.10 atau lebih baru
* **Microsoft SQL Server** (Express/Developer/Standard) + **SQL Server Management Studio (SSMS)**
* **ODBC Driver 18 for SQL Server** (atau sesuaikan menjadi `ODBC Driver 17 for SQL Server` di `.env` jika itu yang terpasang)

---

## Cara Instalasi & Menjalankan

### 1. Clone Repositori

```bash
git clone <url-repositori-github-kamu>
cd <nama-folder-proyek>
```

### 2. Siapkan Database SQL Server

1. Buka **SSMS** dan hubungkan ke instance SQL Server lokal Anda.
2. Buka file `db_inventaris_buah_sayur.sql`.
3. Jalankan (*Execute* / `F5`) seluruh skrip **satu kali pada database kosong**.

> Jika database sudah terisi, jangan jalankan ulang seluruh skrip seed. Untuk perubahan kalkulasi harga ini, jalankan ulang definisi `fn_hitung_harga_efektif` lalu `fn_preview_alokasi_fefo` dari file SQL, sesuai urutan tersebut.

### 3. Install Dependensi Python

Buka Terminal VS Code lalu jalankan perintah ini untuk menggunakan *virtual environment* dan menginstall dependensi:

```bash
python -m venv venv
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

pip install -r requirements.txt
```

### 4. Konfigurasi File `.env`

Salin file `.env.example` menjadi `.env`:

```bash
# Windows (CMD):
copy .env.example .env
# macOS/Linux/Git Bash:
cp .env.example .env
```

### 5. Jalankan Aplikasi

```bash
python app.py
```

Buka *browser* dan akses:

```text
http://localhost:5000
```

---

## Akun Demo (Seed Data Awal)

| Username | Password | Role | Halaman Awal Setelah Login |
| :--- | :--- | :--- | :--- |
| `admin1` | `123456` | `ADMIN` | `dashboard.html` |
| `gudang1` | `123456` | `GUDANG` | `operasional-gudang.html` |
| `kasir1` | `123456` | `KASIR` | `kasir-penjualan.html` |

---

## Matriks Hak Akses Singkat

| Modul | ADMIN | GUDANG | KASIR |
| :--- | :---: | :---: | :---: |
| Dashboard | Ya | Ya | Ya |
| Sinkronkan Status ED | Ya | Ya | Tidak |
| Data Master (Lihat) | Ya | Ya | Ya |
| Data Master (Tambah / Ubah / Hapus) | Ya | Tidak | Tidak |
| Operasional Gudang | Ya | Ya | Tidak |
| Kasir & Transaksi Penjualan | Ya | Tidak | Ya |
| Pusat Laporan & Cetak | Ya | Ya | Ya |