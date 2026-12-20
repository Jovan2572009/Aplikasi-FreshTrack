# FreshTrack — Sistem Manajemen Inventaris dan Kedaluwarsa Buah dan Sayur

Aplikasi web **FreshTrack** berbasis **Node.js + Express** yang terhubung secara eksternal ke database **Microsoft SQL Server** yang dikelola melalui **SQL Server Management Studio (SSMS)**.

> Folder/skrip database **tidak digabung** di dalam repositori aplikasi ini. Aplikasi terhubung langsung ke database SQL Server eksternal Anda melalui konfigurasi `.env`.

## Struktur Folder

```text
Aplikasi-FreshTrack/
├── server/
│   ├── config/db.js            # Koneksi pool mssql ke SQL Server eksternal
│   ├── middleware/auth.js      # Session auth & RBAC (ADMIN/GUDANG/KASIR)
│   ├── routes/                 # REST API per modul (memanggil View/Function/SP/TVP)
│   ├── scripts/hash-password.js
│   └── app.js                  # Entry point Express
├── js/                         # Script penghubung UI asli <-> REST API
│   ├── api.js
│   ├── login.js
│   ├── dashboard.js
│   ├── data-master.js
│   ├── operasional-gudang.js
│   ├── kasir-penjualan.js
│   └── laporan.js
├── login.html                  # UI asli (tidak diubah desainnya)
├── dashboard.html
├── data-master.html
├── operasional-gudang.html
├── kasir-penjualan.html
├── laporan.html
├── style.css                   # CSS asli (tidak diubah)
├── .env.example
└── package.json
```

## Objek Database yang Diharapkan di SSMS

Database eksternal di SQL Server harus sudah memiliki:
- **14 tabel**: `kategori_produk`, `produk`, `supplier`, `pengguna`, `pelanggan`, `pembelian`, `detail_pembelian`, `batch_stok`, `aturan_diskon`, `pemusnahan_stok`, `perakitan_parcel`, `detail_perakitan_parcel`, `penjualan`, `detail_penjualan`
- **3 function**: `fn_sisa_hari_kedaluwarsa`, `fn_harga_setelah_diskon`, `fn_hitung_subtotal_penjualan`
- **5 view**: `vw_stok_batch`, `vw_stok_kedaluwarsa`, `vw_riwayat_pembelian`, `vw_riwayat_penjualan`, `vw_laporan_pemusnahan`
- **3 trigger**: `trg_update_total_pembelian`, `trg_update_total_penjualan`, `trg_update_status_batch`
- **3 TVP & 4 stored procedure**: `DataPembelian` / `sp_catat_pembelian`, `DataPenjualan` / `sp_proses_penjualan`, `DataBahanParcel` / `sp_rakit_parcel`, `sp_musnahkan_stok`

> **Catatan penting tipe TVP `dbo.DataPembelian.qty_besar`**: Backend mengirim `qty_besar` sebagai `DECIMAL(10,2)`. Jika di SSMS tipe tersebut masih `INT` (sesuai draft PDF), ubah menjadi `DECIMAL(10,2)` atau sesuaikan kolom di `server/routes/pembelian.js` agar tidak terjadi error mismatch tipe TVP.

> **Password pada tabel `dbo.pengguna`**: Backend memverifikasi password dengan `bcrypt`. Pastikan kolom `password` di SSMS berisi hash bcrypt (bukan teks placeholder seperti `HASH_PASSWORD_ADMIN`). Untuk membuat hash baru:
> ```powershell
> npm run hash-password -- passwordAnda
> ```
> Lalu perbarui di SSMS:
> ```sql
> UPDATE dbo.pengguna SET password = '<hasil_hash_bcrypt>' WHERE username = 'admin';
> ```

## Cara Menghubungkan ke SQL Server & Menjalankan Aplikasi

### 1. Salin `.env.example` menjadi `.env`
```powershell
Copy-Item .env.example .env
```
Isi sesuai server SSMS Anda:
- `DB_SERVER`: nama server/host (mis. `localhost` atau IP server).
- `DB_INSTANCE`: isi misalnya `SQLEXPRESS` jika memakai named instance (kosongkan jika memakai default instance/port).
- `DB_PORT`: default `1433` (dipakai jika `DB_INSTANCE` kosong).
- `DB_NAME`: nama database FreshTrack di SSMS Anda.
- `DB_USER` & `DB_PASSWORD`: akun login SQL Server Authentication.

Pastikan **SQL Server Authentication** dan **TCP/IP** aktif di SQL Server Configuration Manager.

### 2. Install Dependensi & Jalankan Server
```powershell
npm install
npm start
```
Untuk mode development dengan auto-reload:
```powershell
npm run dev
```

### 3. Uji Koneksi
- Cek status koneksi database: **http://localhost:3000/api/health**
- Buka aplikasi: **http://localhost:3000**
