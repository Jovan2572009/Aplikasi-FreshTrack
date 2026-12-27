IF DB_ID(N'db_inventaris_buah_sayur') IS NULL CREATE DATABASE db_inventaris_buah_sayur;
GO


-- =====================================================================
-- DDL FRESHTRACK (MICROSOFT SQL SERVER / T-SQL)
-- =====================================================================

USE db_inventaris_buah_sayur

SET NOCOUNT ON;
GO

-- 1. kategori_produk
CREATE TABLE dbo.kategori_produk (
    id_kategori     INT           IDENTITY(1,1) NOT NULL,
    nama_kategori   VARCHAR(20)   NOT NULL,
    deskripsi       VARCHAR(255)  NULL,
    CONSTRAINT PK_kategori_produk PRIMARY KEY (id_kategori),
    CONSTRAINT UQ_kategori_produk_nama UNIQUE (nama_kategori),
    CONSTRAINT CK_kategori_produk_nama CHECK (nama_kategori IN ('BUAH', 'SAYUR'))
);
GO

-- 2. produk
CREATE TABLE dbo.produk (
    id_produk       INT             IDENTITY(1,1) NOT NULL,
    id_kategori     INT             NOT NULL,
    nama_produk     VARCHAR(100)    NOT NULL,
    bentuk_produk   VARCHAR(20)     NOT NULL,
    satuan_dasar    VARCHAR(20)     NOT NULL,
    harga_eceran    DECIMAL(12,2)   NOT NULL,
    harga_grosir    DECIMAL(12,2)   NOT NULL,
    min_qty_grosir  DECIMAL(10,2)   NOT NULL,
    CONSTRAINT PK_produk PRIMARY KEY (id_produk),
    CONSTRAINT FK_produk_kategori FOREIGN KEY (id_kategori)
        REFERENCES dbo.kategori_produk (id_kategori),
    CONSTRAINT CK_produk_bentuk CHECK (bentuk_produk IN ('SEGAR', 'KUPAS', 'PARCEL')),
    CONSTRAINT CK_produk_satuan CHECK (satuan_dasar IN ('KG', 'BUAH', 'IKAT', 'PACK')),
    CONSTRAINT CK_produk_harga_eceran CHECK (harga_eceran >= 0),
    CONSTRAINT CK_produk_harga_grosir CHECK (harga_grosir >= 0),
    CONSTRAINT CK_produk_min_qty_grosir CHECK (min_qty_grosir > 0)
);
GO

-- 3. supplier
CREATE TABLE dbo.supplier (
    id_supplier     INT           IDENTITY(1,1) NOT NULL,
    nama_supplier   VARCHAR(100)  NOT NULL,
    no_telepon      VARCHAR(20)   NULL,
    alamat          VARCHAR(255)  NULL,
    CONSTRAINT PK_supplier PRIMARY KEY (id_supplier)
);
GO

-- 4. pengguna
CREATE TABLE dbo.pengguna (
    id_pengguna     INT           IDENTITY(1,1) NOT NULL,
    nama_pengguna   VARCHAR(100)  NOT NULL,
    username        VARCHAR(50)   NOT NULL,
    password        VARCHAR(255)  NOT NULL,
    role            VARCHAR(20)   NOT NULL,
    CONSTRAINT PK_pengguna PRIMARY KEY (id_pengguna),
    CONSTRAINT UQ_pengguna_username UNIQUE (username),
    CONSTRAINT CK_pengguna_role CHECK (role IN ('ADMIN', 'GUDANG', 'KASIR'))
);
GO

-- 5. pelanggan
CREATE TABLE dbo.pelanggan (
    id_pelanggan    INT           IDENTITY(1,1) NOT NULL,
    nama_pelanggan  VARCHAR(100)  NOT NULL,
    no_telepon      VARCHAR(20)   NULL,
    alamat          VARCHAR(255)  NULL,
    CONSTRAINT PK_pelanggan PRIMARY KEY (id_pelanggan)
);
GO

-- 6. pembelian
CREATE TABLE dbo.pembelian (
    id_pembelian        INT           IDENTITY(1,1) NOT NULL,
    id_supplier         INT           NOT NULL,
    id_pengguna         INT           NOT NULL,
    tanggal_pembelian   DATETIME2     NOT NULL CONSTRAINT DF_pembelian_tanggal DEFAULT SYSDATETIME(),
    total_pembelian     DECIMAL(12,2) NOT NULL,
    CONSTRAINT PK_pembelian PRIMARY KEY (id_pembelian),
    CONSTRAINT FK_pembelian_supplier FOREIGN KEY (id_supplier)
        REFERENCES dbo.supplier (id_supplier),
    CONSTRAINT FK_pembelian_pengguna FOREIGN KEY (id_pengguna)
        REFERENCES dbo.pengguna (id_pengguna),
    CONSTRAINT CK_pembelian_total CHECK (total_pembelian >= 0)
);
GO

-- 7. detail_pembelian
CREATE TABLE dbo.detail_pembelian (
    id_detail_pembelian INT           IDENTITY(1,1) NOT NULL,
    id_pembelian        INT           NOT NULL,
    id_produk           INT           NOT NULL,
    satuan_besar        VARCHAR(20)   NOT NULL,
    qty_besar           DECIMAL(10,2) NOT NULL,
    qty_kecil           DECIMAL(10,2) NOT NULL,
    harga_beli_unit     DECIMAL(12,2) NOT NULL,
    subtotal_pembelian  DECIMAL(12,2) NOT NULL,
    CONSTRAINT PK_detail_pembelian PRIMARY KEY (id_detail_pembelian),
    CONSTRAINT FK_detail_pembelian_pembelian FOREIGN KEY (id_pembelian)
        REFERENCES dbo.pembelian (id_pembelian),
    CONSTRAINT FK_detail_pembelian_produk FOREIGN KEY (id_produk)
        REFERENCES dbo.produk (id_produk),
    CONSTRAINT CK_detail_pembelian_satuan_besar CHECK (satuan_besar IN ('DUS', 'KRAT', 'KARUNG', 'PETI')),
    CONSTRAINT CK_detail_pembelian_qty_besar CHECK (qty_besar > 0),
    CONSTRAINT CK_detail_pembelian_qty_kecil CHECK (qty_kecil > 0),
    CONSTRAINT CK_detail_pembelian_harga_beli CHECK (harga_beli_unit >= 0),
    CONSTRAINT CK_detail_pembelian_subtotal CHECK (subtotal_pembelian >= 0)
);
GO

-- 8. batch_stok
CREATE TABLE dbo.batch_stok (
    id_batch                INT           IDENTITY(1,1) NOT NULL,
    id_detail_pembelian     INT           NULL,
    id_produk               INT           NOT NULL,
    kode_batch              VARCHAR(50)   NOT NULL,
    tanggal_masuk           DATE          NOT NULL,
    tanggal_kedaluwarsa     DATE          NOT NULL,
    harga_beli_unit         DECIMAL(12,2) NULL,
    stok_awal               DECIMAL(10,2) NOT NULL,
    sisa_stok               DECIMAL(10,2) NOT NULL,
    status_batch            VARCHAR(20)   NOT NULL CONSTRAINT DF_batch_stok_status DEFAULT 'AKTIF',
    CONSTRAINT PK_batch_stok PRIMARY KEY (id_batch),
    CONSTRAINT UQ_batch_stok_kode UNIQUE (kode_batch),
    CONSTRAINT FK_batch_stok_detail_pembelian FOREIGN KEY (id_detail_pembelian)
        REFERENCES dbo.detail_pembelian (id_detail_pembelian),
    CONSTRAINT FK_batch_stok_produk FOREIGN KEY (id_produk)
        REFERENCES dbo.produk (id_produk),
    CONSTRAINT CK_batch_stok_harga_beli CHECK (harga_beli_unit IS NULL OR harga_beli_unit >= 0),
    CONSTRAINT CK_batch_stok_stok_awal CHECK (stok_awal > 0),
    CONSTRAINT CK_batch_stok_sisa_stok CHECK (sisa_stok >= 0 AND sisa_stok <= stok_awal),
    CONSTRAINT CK_batch_stok_status CHECK (status_batch IN ('AKTIF', 'HABIS', 'KEDALUWARSA', 'DIMUSNAHKAN'))
);
GO

-- 9. aturan_diskon
CREATE TABLE dbo.aturan_diskon (
    id_diskon           INT           IDENTITY(1,1) NOT NULL,
    id_batch            INT           NOT NULL,
    nama_diskon         VARCHAR(100)  NOT NULL,
    persen_diskon       DECIMAL(5,2)  NOT NULL,
    tanggal_mulai       DATE          NOT NULL,
    tanggal_selesai     DATE          NOT NULL,
    CONSTRAINT PK_aturan_diskon PRIMARY KEY (id_diskon),
    CONSTRAINT FK_aturan_diskon_batch FOREIGN KEY (id_batch)
        REFERENCES dbo.batch_stok (id_batch),
    CONSTRAINT CK_aturan_diskon_persen CHECK (persen_diskon > 0 AND persen_diskon <= 100),
    CONSTRAINT CK_aturan_diskon_periode CHECK (tanggal_selesai >= tanggal_mulai)
);
GO

-- 10. pemusnahan_stok
CREATE TABLE dbo.pemusnahan_stok (
    id_pemusnahan   INT           IDENTITY(1,1) NOT NULL,
    id_batch        INT           NOT NULL,
    id_pengguna     INT           NOT NULL,
    tanggal_musnah  DATETIME2     NOT NULL CONSTRAINT DF_pemusnahan_tanggal DEFAULT SYSDATETIME(),
    jumlah_musnah   DECIMAL(10,2) NOT NULL,
    alasan          VARCHAR(255)  NOT NULL,
    CONSTRAINT PK_pemusnahan_stok PRIMARY KEY (id_pemusnahan),
    CONSTRAINT FK_pemusnahan_batch FOREIGN KEY (id_batch)
        REFERENCES dbo.batch_stok (id_batch),
    CONSTRAINT FK_pemusnahan_pengguna FOREIGN KEY (id_pengguna)
        REFERENCES dbo.pengguna (id_pengguna),
    CONSTRAINT CK_pemusnahan_jumlah CHECK (jumlah_musnah > 0)
);
GO

-- 11. perakitan_parcel
CREATE TABLE dbo.perakitan_parcel (
    id_perakitan        INT           IDENTITY(1,1) NOT NULL,
    id_produk_parcel    INT           NOT NULL,
    id_batch_hasil      INT           NOT NULL,
    id_pengguna         INT           NOT NULL,
    tanggal_rakit       DATETIME2     NOT NULL CONSTRAINT DF_perakitan_tanggal DEFAULT SYSDATETIME(),
    jumlah_parcel       DECIMAL(10,2) NOT NULL,
    CONSTRAINT PK_perakitan_parcel PRIMARY KEY (id_perakitan),
    CONSTRAINT UQ_perakitan_batch_hasil UNIQUE (id_batch_hasil),
    CONSTRAINT FK_perakitan_produk FOREIGN KEY (id_produk_parcel)
        REFERENCES dbo.produk (id_produk),
    CONSTRAINT FK_perakitan_batch_hasil FOREIGN KEY (id_batch_hasil)
        REFERENCES dbo.batch_stok (id_batch),
    CONSTRAINT FK_perakitan_pengguna FOREIGN KEY (id_pengguna)
        REFERENCES dbo.pengguna (id_pengguna),
    CONSTRAINT CK_perakitan_jumlah CHECK (jumlah_parcel > 0)
);
GO

-- 12. detail_perakitan_parcel
CREATE TABLE dbo.detail_perakitan_parcel (
    id_detail_rakit INT           IDENTITY(1,1) NOT NULL,
    id_perakitan    INT           NOT NULL,
    id_batch_bahan  INT           NOT NULL,
    jumlah_diambil  DECIMAL(10,2) NOT NULL,
    CONSTRAINT PK_detail_perakitan_parcel PRIMARY KEY (id_detail_rakit),
    CONSTRAINT FK_detail_rakit_perakitan FOREIGN KEY (id_perakitan)
        REFERENCES dbo.perakitan_parcel (id_perakitan),
    CONSTRAINT FK_detail_rakit_batch_bahan FOREIGN KEY (id_batch_bahan)
        REFERENCES dbo.batch_stok (id_batch),
    CONSTRAINT CK_detail_rakit_jumlah CHECK (jumlah_diambil > 0)
);
GO

-- 13. penjualan
CREATE TABLE dbo.penjualan (
    id_penjualan        INT           IDENTITY(1,1) NOT NULL,
    id_pengguna         INT           NOT NULL,
    id_pelanggan        INT           NULL,
    tanggal_penjualan   DATETIME2     NOT NULL CONSTRAINT DF_penjualan_tanggal DEFAULT SYSDATETIME(),
    metode_pembayaran   VARCHAR(20)   NOT NULL,
    total_penjualan     DECIMAL(12,2) NOT NULL,
    total_bayar         DECIMAL(12,2) NOT NULL,
    kembalian           DECIMAL(12,2) NOT NULL,
    CONSTRAINT PK_penjualan PRIMARY KEY (id_penjualan),
    CONSTRAINT FK_penjualan_pengguna FOREIGN KEY (id_pengguna)
        REFERENCES dbo.pengguna (id_pengguna),
    CONSTRAINT FK_penjualan_pelanggan FOREIGN KEY (id_pelanggan)
        REFERENCES dbo.pelanggan (id_pelanggan),
    CONSTRAINT CK_penjualan_metode CHECK (metode_pembayaran IN ('TUNAI', 'QRIS', 'TRANSFER', 'DEBIT')),
    CONSTRAINT CK_penjualan_total CHECK (total_penjualan >= 0),
    CONSTRAINT CK_penjualan_bayar CHECK (total_bayar >= total_penjualan),
    CONSTRAINT CK_penjualan_kembalian CHECK (kembalian >= 0)
);
GO

-- 14. detail_penjualan
CREATE TABLE dbo.detail_penjualan (
    id_detail_penjualan INT           IDENTITY(1,1) NOT NULL,
    id_penjualan        INT           NOT NULL,
    id_batch            INT           NOT NULL,
    metode_penjualan    VARCHAR(20)   NOT NULL,
    kuantitas           DECIMAL(10,2) NOT NULL,
    harga_satuan        DECIMAL(12,2) NOT NULL,
    nominal_diskon      DECIMAL(12,2) NOT NULL CONSTRAINT DF_detail_penjualan_diskon DEFAULT 0,
    CONSTRAINT PK_detail_penjualan PRIMARY KEY (id_detail_penjualan),
    CONSTRAINT FK_detail_penjualan_penjualan FOREIGN KEY (id_penjualan)
        REFERENCES dbo.penjualan (id_penjualan),
    CONSTRAINT FK_detail_penjualan_batch FOREIGN KEY (id_batch)
        REFERENCES dbo.batch_stok (id_batch),
    CONSTRAINT CK_detail_penjualan_metode CHECK (metode_penjualan IN ('ECERAN', 'GROSIR')),
    CONSTRAINT CK_detail_penjualan_kuantitas CHECK (kuantitas > 0),
    CONSTRAINT CK_detail_penjualan_harga CHECK (harga_satuan >= 0),
    CONSTRAINT CK_detail_penjualan_diskon CHECK (nominal_diskon >= 0)
);
GO

-- =====================================================================
-- INDEKS PENDUKUNG (FEFO, DISKON, RIWAYAT)
-- =====================================================================
CREATE INDEX IX_produk_kategori ON dbo.produk (id_kategori, bentuk_produk);
CREATE INDEX IX_pembelian_tanggal ON dbo.pembelian (tanggal_pembelian DESC, id_supplier);
CREATE INDEX IX_detail_pembelian_pembelian ON dbo.detail_pembelian (id_pembelian, id_produk);
CREATE INDEX IX_batch_stok_fefo ON dbo.batch_stok (id_produk, status_batch, tanggal_kedaluwarsa, id_batch)
    INCLUDE (sisa_stok, harga_beli_unit, kode_batch);
CREATE INDEX IX_batch_stok_ed ON dbo.batch_stok (tanggal_kedaluwarsa, status_batch)
    INCLUDE (id_produk, sisa_stok, kode_batch);
CREATE INDEX IX_aturan_diskon_batch_periode ON dbo.aturan_diskon (id_batch, tanggal_mulai, tanggal_selesai)
    INCLUDE (persen_diskon, nama_diskon);
CREATE INDEX IX_pemusnahan_tanggal ON dbo.pemusnahan_stok (tanggal_musnah DESC, id_batch);
CREATE INDEX IX_perakitan_tanggal ON dbo.perakitan_parcel (tanggal_rakit DESC, id_produk_parcel);
CREATE INDEX IX_detail_rakit_perakitan ON dbo.detail_perakitan_parcel (id_perakitan, id_batch_bahan);
CREATE INDEX IX_penjualan_tanggal ON dbo.penjualan (tanggal_penjualan DESC, metode_pembayaran);
CREATE INDEX IX_detail_penjualan_penjualan ON dbo.detail_penjualan (id_penjualan, id_batch);
GO


-- =====================================================================
-- FUNCTION FRESHTRACK (MICROSOFT SQL SERVER / T-SQL)
-- =====================================================================

USE db_inventaris_buah_sayur

SET NOCOUNT ON;
GO

-- 1. PERSENTASE DISKON AKTIF PADA BATCH
CREATE OR ALTER FUNCTION dbo.fn_get_diskon_aktif (
    @id_batch       INT,
    @tanggal_acuan  DATE = NULL
)
RETURNS DECIMAL(5,2)
AS
BEGIN
    DECLARE @tgl DATE = ISNULL(@tanggal_acuan, CAST(SYSDATETIME() AS DATE));
    DECLARE @persen DECIMAL(5,2);

    SELECT TOP (1)
        @persen = ad.persen_diskon
    FROM dbo.aturan_diskon AS ad
    WHERE ad.id_batch = @id_batch
      AND @tgl BETWEEN ad.tanggal_mulai AND ad.tanggal_selesai
    ORDER BY ad.id_diskon DESC;

    RETURN ISNULL(@persen, CAST(0.00 AS DECIMAL(5,2)));
END;
GO

-- 2. TOTAL STOK LAYAK JUAL PER PRODUK (FEFO ELIGIBLE)
CREATE OR ALTER FUNCTION dbo.fn_total_stok_layak_jual (
    @id_produk      INT,
    @tanggal_acuan  DATE = NULL
)
RETURNS DECIMAL(10,2)
AS
BEGIN
    DECLARE @tgl DATE = ISNULL(@tanggal_acuan, CAST(SYSDATETIME() AS DATE));
    DECLARE @total DECIMAL(10,2);

    SELECT
        @total = SUM(bs.sisa_stok)
    FROM dbo.batch_stok AS bs
    WHERE bs.id_produk = @id_produk
      AND bs.status_batch = 'AKTIF'
      AND bs.sisa_stok > 0
      AND bs.tanggal_kedaluwarsa >= @tgl;

    RETURN ISNULL(@total, CAST(0.00 AS DECIMAL(10,2)));
END;
GO

-- 3. HITUNG HARGA EFEKTIF PER UNIT (ECERAN/GROSIR + DISKON BATCH)
CREATE OR ALTER FUNCTION dbo.fn_hitung_harga_efektif (
    @id_produk      INT,
    @id_batch       INT,
    @kuantitas      DECIMAL(10,2),
    @tanggal_acuan  DATE = NULL
)
RETURNS TABLE
AS
RETURN (
    SELECT
        p.id_produk,
        CASE
            WHEN @kuantitas >= p.min_qty_grosir THEN 'GROSIR'
            ELSE 'ECERAN'
        END AS metode_penjualan,
        CASE
            WHEN @kuantitas >= p.min_qty_grosir THEN p.harga_grosir
            ELSE p.harga_eceran
        END AS harga_satuan,
        dbo.fn_get_diskon_aktif(@id_batch, @tanggal_acuan) AS persen_diskon,
        CAST(
            (CASE
                WHEN @kuantitas >= p.min_qty_grosir THEN p.harga_grosir
                ELSE p.harga_eceran
            END) * (dbo.fn_get_diskon_aktif(@id_batch, @tanggal_acuan) / 100.0)
            AS DECIMAL(12,2)
        ) AS nominal_diskon_unit,
        CAST(
            (CASE
                WHEN @kuantitas >= p.min_qty_grosir THEN p.harga_grosir
                ELSE p.harga_eceran
            END) * (1.0 - (dbo.fn_get_diskon_aktif(@id_batch, @tanggal_acuan) / 100.0))
            AS DECIMAL(12,2)
        ) AS harga_efektif_unit
    FROM dbo.produk AS p
    WHERE p.id_produk = @id_produk
);
GO

-- 4. PREVIEW ALOKASI FEFO MULTI-BATCH (SPLIT OTOMATIS)
CREATE OR ALTER FUNCTION dbo.fn_preview_alokasi_fefo (
    @id_produk      INT,
    @kuantitas      DECIMAL(10,2),
    @tanggal_acuan  DATE = NULL
)
RETURNS TABLE
AS
RETURN (
    WITH ProdukInfo AS (
        SELECT
            p.id_produk,
            p.min_qty_grosir,
            p.harga_eceran,
            p.harga_grosir,
            CASE
                WHEN @kuantitas >= p.min_qty_grosir THEN 'GROSIR'
                ELSE 'ECERAN'
            END AS metode_penjualan,
            CASE
                WHEN @kuantitas >= p.min_qty_grosir THEN p.harga_grosir
                ELSE p.harga_eceran
            END AS harga_satuan
        FROM dbo.produk AS p
        WHERE p.id_produk = @id_produk
          AND @kuantitas > 0
    ),
    BatchUrut AS (
        SELECT
            bs.id_batch,
            bs.id_produk,
            bs.kode_batch,
            bs.tanggal_kedaluwarsa,
            bs.sisa_stok,
            CAST(
                SUM(bs.sisa_stok) OVER (
                    ORDER BY bs.tanggal_kedaluwarsa ASC, bs.id_batch ASC
                    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
                ) AS DECIMAL(10,2)
            ) AS kumulatif_stok,
            CAST(
                ISNULL(
                    SUM(bs.sisa_stok) OVER (
                        ORDER BY bs.tanggal_kedaluwarsa ASC, bs.id_batch ASC
                        ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
                    ),
                    0
                ) AS DECIMAL(10,2)
            ) AS kumulatif_sebelum
        FROM dbo.batch_stok AS bs
        WHERE bs.id_produk = @id_produk
          AND bs.status_batch = 'AKTIF'
          AND bs.sisa_stok > 0
          AND bs.tanggal_kedaluwarsa >= ISNULL(@tanggal_acuan, CAST(SYSDATETIME() AS DATE))
    ),
    Alokasi AS (
        SELECT
            bu.id_batch,
            bu.id_produk,
            bu.kode_batch,
            bu.tanggal_kedaluwarsa,
            pi.metode_penjualan,
            pi.harga_satuan,
            dbo.fn_get_diskon_aktif(bu.id_batch, @tanggal_acuan) AS persen_diskon,
            CAST(
                CASE
                    WHEN @kuantitas <= bu.kumulatif_sebelum THEN 0
                    WHEN @kuantitas >= bu.kumulatif_stok THEN bu.sisa_stok
                    ELSE @kuantitas - bu.kumulatif_sebelum
                END AS DECIMAL(10,2)
            ) AS qty_teralokasi
        FROM BatchUrut AS bu
        CROSS JOIN ProdukInfo AS pi
    )
    SELECT
        a.id_batch,
        a.kode_batch,
        a.tanggal_kedaluwarsa,
        a.qty_teralokasi,
        a.metode_penjualan,
        a.harga_satuan,
        a.persen_diskon,
        CAST(a.harga_satuan * (a.persen_diskon / 100.0) AS DECIMAL(12,2)) AS nominal_diskon_unit,
        CAST(
            a.qty_teralokasi * a.harga_satuan * (1.0 - (a.persen_diskon / 100.0))
            AS DECIMAL(12,2)
        ) AS subtotal_net
    FROM Alokasi AS a
    WHERE a.qty_teralokasi > 0
);
GO


-- =====================================================================
-- VIEW FRESHTRACK (MICROSOFT SQL SERVER / T-SQL)
-- =====================================================================

USE db_inventaris_buah_sayur

SET NOCOUNT ON;
GO

-- 1. RINGKASAN STOK PER PRODUK
CREATE OR ALTER VIEW dbo.vw_ringkasan_stok_produk
AS
SELECT
    p.id_produk,
    p.nama_produk,
    kp.nama_kategori,
    p.bentuk_produk,
    p.satuan_dasar,
    p.harga_eceran,
    p.harga_grosir,
    p.min_qty_grosir,
    CAST(
        ISNULL(SUM(
            CASE
                WHEN bs.status_batch = 'AKTIF'
                 AND bs.tanggal_kedaluwarsa >= CAST(SYSDATETIME() AS DATE)
                THEN bs.sisa_stok
                ELSE 0
            END
        ), 0) AS DECIMAL(10,2)
    ) AS total_stok_layak_jual,
    COUNT(CASE
        WHEN bs.status_batch = 'AKTIF'
         AND bs.sisa_stok > 0
         AND bs.tanggal_kedaluwarsa >= CAST(SYSDATETIME() AS DATE)
        THEN 1
    END) AS jumlah_batch_aktif
FROM dbo.produk AS p
INNER JOIN dbo.kategori_produk AS kp
    ON kp.id_kategori = p.id_kategori
LEFT JOIN dbo.batch_stok AS bs
    ON bs.id_produk = p.id_produk
GROUP BY
    p.id_produk,
    p.nama_produk,
    kp.nama_kategori,
    p.bentuk_produk,
    p.satuan_dasar,
    p.harga_eceran,
    p.harga_grosir,
    p.min_qty_grosir;
GO

-- 2. STOK FEFO AKTIF (LAYAK JUAL)
CREATE OR ALTER VIEW dbo.vw_stok_fefo_aktif
AS
SELECT
    bs.id_batch,
    bs.kode_batch,
    p.id_produk,
    p.nama_produk,
    kp.nama_kategori,
    p.bentuk_produk,
    p.satuan_dasar,
    bs.tanggal_masuk,
    bs.tanggal_kedaluwarsa,
    DATEDIFF(DAY, CAST(SYSDATETIME() AS DATE), bs.tanggal_kedaluwarsa) AS sisa_hari,
    bs.harga_beli_unit,
    bs.stok_awal,
    CAST(bs.sisa_stok AS DECIMAL(10,2)) AS sisa_stok,
    bs.status_batch,
    dbo.fn_get_diskon_aktif(bs.id_batch, CAST(SYSDATETIME() AS DATE)) AS persen_diskon_aktif,
    ROW_NUMBER() OVER (
        PARTITION BY bs.id_produk
        ORDER BY bs.tanggal_kedaluwarsa ASC, bs.id_batch ASC
    ) AS urutan_fefo
FROM dbo.batch_stok AS bs
INNER JOIN dbo.produk AS p
    ON p.id_produk = bs.id_produk
INNER JOIN dbo.kategori_produk AS kp
    ON kp.id_kategori = p.id_kategori
WHERE bs.status_batch = 'AKTIF'
  AND bs.sisa_stok > 0
  AND bs.tanggal_kedaluwarsa >= CAST(SYSDATETIME() AS DATE);
GO

-- 3. PEMANTAUAN / ALERT KEDALUWARSA
CREATE OR ALTER VIEW dbo.vw_alert_kedaluwarsa
AS
SELECT
    bs.id_batch,
    bs.kode_batch,
    p.id_produk,
    p.nama_produk,
    kp.nama_kategori,
    p.bentuk_produk,
    p.satuan_dasar,
    bs.tanggal_masuk,
    bs.tanggal_kedaluwarsa,
    DATEDIFF(DAY, CAST(SYSDATETIME() AS DATE), bs.tanggal_kedaluwarsa) AS sisa_hari,
    CAST(bs.sisa_stok AS DECIMAL(10,2)) AS sisa_stok,
    bs.status_batch,
    CASE
        WHEN bs.tanggal_kedaluwarsa < CAST(SYSDATETIME() AS DATE) THEN 'LEWAT_ED'
        WHEN DATEDIFF(DAY, CAST(SYSDATETIME() AS DATE), bs.tanggal_kedaluwarsa) <= 1 THEN 'KRITIS'
        WHEN DATEDIFF(DAY, CAST(SYSDATETIME() AS DATE), bs.tanggal_kedaluwarsa) <= 3 THEN 'WASPADA'
        ELSE 'AMAN'
    END AS level_alert_ed
FROM dbo.batch_stok AS bs
INNER JOIN dbo.produk AS p
    ON p.id_produk = bs.id_produk
INNER JOIN dbo.kategori_produk AS kp
    ON kp.id_kategori = p.id_kategori
WHERE bs.sisa_stok > 0
  AND bs.status_batch IN ('AKTIF', 'KEDALUWARSA');
GO

-- 4. ATURAN DISKON PER BATCH
CREATE OR ALTER VIEW dbo.vw_aturan_diskon_batch
AS
SELECT
    ad.id_diskon,
    ad.id_batch,
    bs.kode_batch,
    p.nama_produk,
    p.satuan_dasar,
    bs.tanggal_kedaluwarsa,
    CAST(bs.sisa_stok AS DECIMAL(10,2)) AS sisa_stok,
    ad.nama_diskon,
    ad.persen_diskon,
    ad.tanggal_mulai,
    ad.tanggal_selesai,
    CASE
        WHEN CAST(SYSDATETIME() AS DATE) < ad.tanggal_mulai THEN 'BELUM_MULAI'
        WHEN CAST(SYSDATETIME() AS DATE) > ad.tanggal_selesai THEN 'KEDALUWARSA'
        WHEN bs.status_batch <> 'AKTIF' OR bs.sisa_stok <= 0 THEN 'NON_AKTIF'
        ELSE 'BERLAKU'
    END AS status_diskon
FROM dbo.aturan_diskon AS ad
INNER JOIN dbo.batch_stok AS bs
    ON bs.id_batch = ad.id_batch
INNER JOIN dbo.produk AS p
    ON p.id_produk = bs.id_produk;
GO

-- 5. RIWAYAT PEMBELIAN
CREATE OR ALTER VIEW dbo.vw_riwayat_pembelian
AS
SELECT
    pb.id_pembelian,
    pb.tanggal_pembelian,
    s.id_supplier,
    s.nama_supplier,
    pg.id_pengguna,
    pg.nama_pengguna AS petugas,
    COUNT(dp.id_detail_pembelian) AS jumlah_item,
    COUNT(bs.id_batch) AS jumlah_batch,
    pb.total_pembelian
FROM dbo.pembelian AS pb
INNER JOIN dbo.supplier AS s
    ON s.id_supplier = pb.id_supplier
INNER JOIN dbo.pengguna AS pg
    ON pg.id_pengguna = pb.id_pengguna
LEFT JOIN dbo.detail_pembelian AS dp
    ON dp.id_pembelian = pb.id_pembelian
LEFT JOIN dbo.batch_stok AS bs
    ON bs.id_detail_pembelian = dp.id_detail_pembelian
GROUP BY
    pb.id_pembelian,
    pb.tanggal_pembelian,
    s.id_supplier,
    s.nama_supplier,
    pg.id_pengguna,
    pg.nama_pengguna,
    pb.total_pembelian;
GO

-- 6. RIWAYAT PERAKITAN PARCEL / KUPAS
CREATE OR ALTER VIEW dbo.vw_riwayat_perakitan_parcel
AS
SELECT
    pp.id_perakitan,
    pp.tanggal_rakit,
    p.id_produk AS id_produk_parcel,
    p.nama_produk AS nama_produk_parcel,
    p.bentuk_produk,
    p.satuan_dasar,
    bs_hasil.id_batch AS id_batch_hasil,
    bs_hasil.kode_batch AS kode_batch_hasil,
    bs_hasil.tanggal_kedaluwarsa AS ed_batch_hasil,
    bs_hasil.harga_beli_unit AS hpp_batch_hasil,
    CAST(pp.jumlah_parcel AS DECIMAL(10,2)) AS jumlah_parcel,
    CAST(bs_hasil.sisa_stok AS DECIMAL(10,2)) AS sisa_stok_hasil,
    pg.nama_pengguna AS petugas
FROM dbo.perakitan_parcel AS pp
INNER JOIN dbo.produk AS p
    ON p.id_produk = pp.id_produk_parcel
INNER JOIN dbo.batch_stok AS bs_hasil
    ON bs_hasil.id_batch = pp.id_batch_hasil
INNER JOIN dbo.pengguna AS pg
    ON pg.id_pengguna = pp.id_pengguna;
GO

-- 7. RINGKASAN PENJUALAN HARIAN
CREATE OR ALTER VIEW dbo.vw_ringkasan_penjualan_harian
AS
SELECT
    CAST(pj.tanggal_penjualan AS DATE) AS tanggal_penjualan,
    pj.metode_pembayaran,
    COUNT(DISTINCT pj.id_penjualan) AS jumlah_transaksi,
    CAST(ISNULL(SUM(dp.kuantitas * dp.nominal_diskon), 0) AS DECIMAL(12,2)) AS total_diskon,
    CAST(SUM(pj.total_penjualan) AS DECIMAL(12,2)) AS total_omzet
FROM dbo.penjualan AS pj
LEFT JOIN dbo.detail_penjualan AS dp
    ON dp.id_penjualan = pj.id_penjualan
GROUP BY
    CAST(pj.tanggal_penjualan AS DATE),
    pj.metode_pembayaran;
GO

-- 8. DETAIL STRUK PENJUALAN (ALOKASI FEFO)
CREATE OR ALTER VIEW dbo.vw_detail_struk_penjualan
AS
SELECT
    pj.id_penjualan,
    pj.tanggal_penjualan,
    ISNULL(pl.nama_pelanggan, 'Umum') AS nama_pelanggan,
    pg.nama_pengguna AS kasir,
    pj.metode_pembayaran,
    dp.id_detail_penjualan,
    bs.kode_batch,
    p.nama_produk,
    p.satuan_dasar,
    dp.metode_penjualan,
    CAST(dp.kuantitas AS DECIMAL(10,2)) AS kuantitas,
    dp.harga_satuan,
    dp.nominal_diskon,
    CAST(dp.kuantitas * (dp.harga_satuan - dp.nominal_diskon) AS DECIMAL(12,2)) AS subtotal_net
FROM dbo.penjualan AS pj
INNER JOIN dbo.pengguna AS pg
    ON pg.id_pengguna = pj.id_pengguna
LEFT JOIN dbo.pelanggan AS pl
    ON pl.id_pelanggan = pj.id_pelanggan
INNER JOIN dbo.detail_penjualan AS dp
    ON dp.id_penjualan = pj.id_penjualan
INNER JOIN dbo.batch_stok AS bs
    ON bs.id_batch = dp.id_batch
INNER JOIN dbo.produk AS p
    ON p.id_produk = bs.id_produk;
GO

-- 9. LAPORAN PEMUSNAHAN STOK
CREATE OR ALTER VIEW dbo.vw_laporan_pemusnahan
AS
SELECT
    pm.id_pemusnahan,
    pm.tanggal_musnah,
    bs.id_batch,
    bs.kode_batch,
    p.nama_produk,
    kp.nama_kategori,
    p.satuan_dasar,
    CAST(pm.jumlah_musnah AS DECIMAL(10,2)) AS jumlah_musnah,
    bs.harga_beli_unit,
    CAST(pm.jumlah_musnah * ISNULL(bs.harga_beli_unit, 0) AS DECIMAL(12,2)) AS estimasi_nilai_hpp,
    pm.alasan,
    bs.status_batch AS status_akhir_batch,
    CAST(bs.sisa_stok AS DECIMAL(10,2)) AS sisa_stok_batch,
    pg.nama_pengguna AS petugas
FROM dbo.pemusnahan_stok AS pm
INNER JOIN dbo.batch_stok AS bs
    ON bs.id_batch = pm.id_batch
INNER JOIN dbo.produk AS p
    ON p.id_produk = bs.id_produk
INNER JOIN dbo.kategori_produk AS kp
    ON kp.id_kategori = p.id_kategori
INNER JOIN dbo.pengguna AS pg
    ON pg.id_pengguna = pm.id_pengguna;
GO

-- 10. DETAIL PEMBELIAN
CREATE OR ALTER VIEW dbo.vw_detail_pembelian
AS
SELECT
    dp.id_detail_pembelian,
    dp.id_pembelian,
    p.id_produk,
    p.nama_produk,
    p.satuan_dasar,
    dp.satuan_besar,
    CAST(dp.qty_besar AS DECIMAL(10,2)) AS qty_besar,
    CAST(dp.qty_kecil AS DECIMAL(10,2)) AS qty_kecil,
    dp.harga_beli_unit,
    CAST(dp.qty_kecil * dp.harga_beli_unit AS DECIMAL(12,2)) AS subtotal,
    bs.kode_batch,
    bs.tanggal_kedaluwarsa
FROM dbo.detail_pembelian AS dp
INNER JOIN dbo.produk AS p
    ON p.id_produk = dp.id_produk
LEFT JOIN dbo.batch_stok AS bs
    ON bs.id_detail_pembelian = dp.id_detail_pembelian;
GO


-- =====================================================================
-- TABLE-VALUED TYPES & STORED PROCEDURES FRESHTRACK (T-SQL)
-- =====================================================================

USE db_inventaris_buah_sayur

SET NOCOUNT ON;
GO

-- ---------------------------------------------------------------------
-- 0. TABLE-VALUED TYPES (UNTUK INPUT MULTI-ITEM)
-- ---------------------------------------------------------------------
IF TYPE_ID(N'dbo.TVP_DetailPembelian') IS NULL
BEGIN
    CREATE TYPE dbo.TVP_DetailPembelian AS TABLE (
        id_produk           INT           NOT NULL,
        satuan_besar        VARCHAR(20)   NOT NULL,
        qty_besar           DECIMAL(10,2) NOT NULL,
        qty_kecil           DECIMAL(10,2) NOT NULL,
        harga_beli_unit     DECIMAL(12,2) NOT NULL,
        kode_batch          VARCHAR(50)   NOT NULL,
        tanggal_kedaluwarsa DATE          NOT NULL
    );
END;
GO

IF TYPE_ID(N'dbo.TVP_BahanRakit') IS NULL
BEGIN
    CREATE TYPE dbo.TVP_BahanRakit AS TABLE (
        id_batch_bahan      INT           NOT NULL,
        jumlah_diambil      DECIMAL(10,2) NOT NULL
    );
END;
GO

IF TYPE_ID(N'dbo.TVP_ItemPenjualan') IS NULL
BEGIN
    CREATE TYPE dbo.TVP_ItemPenjualan AS TABLE (
        id_produk           INT           NOT NULL,
        kuantitas           DECIMAL(10,2) NOT NULL
    );
END;
GO

-- ---------------------------------------------------------------------
-- 1. SINKRONISASI STATUS KEDALUWARSA & HABIS
-- ---------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_sinkronkan_status_kedaluwarsa
    @tanggal_acuan DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @tgl DATE = ISNULL(@tanggal_acuan, CAST(SYSDATETIME() AS DATE));

    BEGIN TRANSACTION;

    UPDATE dbo.batch_stok
    SET status_batch = 'HABIS'
    WHERE sisa_stok = 0
      AND status_batch = 'AKTIF';

    UPDATE dbo.batch_stok
    SET status_batch = 'KEDALUWARSA'
    WHERE status_batch = 'AKTIF'
      AND tanggal_kedaluwarsa < @tgl;

    COMMIT TRANSACTION;
END;
GO

-- ---------------------------------------------------------------------
-- 2. TAMBAH ATURAN DISKON (ANTI-OVERLAP PER BATCH / NO STACKING)
-- ---------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_tambah_aturan_diskon
    @id_batch           INT,
    @nama_diskon        VARCHAR(100),
    @persen_diskon      DECIMAL(5,2),
    @tanggal_mulai      DATE,
    @tanggal_selesai    DATE
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @tanggal_selesai < @tanggal_mulai
        THROW 50001, 'Tanggal selesai diskon tidak boleh lebih awal dari tanggal mulai.', 1;

    IF @persen_diskon <= 0 OR @persen_diskon > 100
        THROW 50002, 'Persentase diskon harus berada di antara 0 dan 100.', 1;

    IF NOT EXISTS (
        SELECT 1
        FROM dbo.batch_stok
        WHERE id_batch = @id_batch
          AND status_batch = 'AKTIF'
          AND sisa_stok > 0
    )
        THROW 50003, 'Aturan diskon hanya dapat dipasang pada batch AKTIF dengan sisa stok > 0.', 1;

    IF EXISTS (
        SELECT 1
        FROM dbo.aturan_diskon
        WHERE id_batch = @id_batch
          AND tanggal_mulai <= @tanggal_selesai
          AND tanggal_selesai >= @tanggal_mulai
    )
        THROW 50004, 'Periode aturan diskon tumpang tindih dengan aturan diskon lain pada batch yang sama.', 1;

    INSERT INTO dbo.aturan_diskon (
        id_batch, nama_diskon, persen_diskon, tanggal_mulai, tanggal_selesai
    )
    VALUES (
        @id_batch, @nama_diskon, @persen_diskon, @tanggal_mulai, @tanggal_selesai
    );

    SELECT SCOPE_IDENTITY() AS id_diskon_baru;
END;
GO

-- ---------------------------------------------------------------------
-- 3. INPUT PEMBELIAN & PEMBENTUKAN BATCH STOK BARU (IMMUTABLE)
-- ---------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_input_pembelian
    @id_supplier        INT,
    @id_pengguna        INT,
    @tanggal_pembelian  DATETIME2 = NULL,
    @items              dbo.TVP_DetailPembelian READONLY
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @tgl DATETIME2 = ISNULL(@tanggal_pembelian, SYSDATETIME());
    DECLARE @tgl_date DATE = CAST(@tgl AS DATE);

    IF NOT EXISTS (SELECT 1 FROM @items)
        THROW 50010, 'Detail pembelian minimal harus memiliki 1 item.', 1;

    IF EXISTS (
        SELECT 1
        FROM @items AS i
        INNER JOIN dbo.batch_stok AS bs
            ON bs.kode_batch = i.kode_batch
    )
        THROW 50011, 'Terdapat kode_batch yang sudah terdaftar pada batch_stok.', 1;

    IF EXISTS (
        SELECT 1
        FROM @items
        WHERE tanggal_kedaluwarsa < @tgl_date
    )
        THROW 50012, 'Tanggal kedaluwarsa batch baru tidak boleh lebih awal dari tanggal pembelian.', 1;

    BEGIN TRANSACTION;

    EXEC dbo.sp_sinkronkan_status_kedaluwarsa @tanggal_acuan = @tgl_date;

    DECLARE @total_pembelian DECIMAL(12,2);
    SELECT @total_pembelian = SUM(CAST(qty_kecil * harga_beli_unit AS DECIMAL(12,2)))
    FROM @items;

    INSERT INTO dbo.pembelian (
        id_supplier, id_pengguna, tanggal_pembelian, total_pembelian
    )
    VALUES (
        @id_supplier, @id_pengguna, @tgl, @total_pembelian
    );

    DECLARE @id_pembelian INT = SCOPE_IDENTITY();

    DECLARE @InsertedDetail TABLE (
        row_num             INT IDENTITY(1,1),
        id_detail_pembelian INT NOT NULL
    );

    DECLARE @SourceRows TABLE (
        row_num             INT IDENTITY(1,1),
        id_produk           INT NOT NULL,
        satuan_besar        VARCHAR(20) NOT NULL,
        qty_besar           DECIMAL(10,2) NOT NULL,
        qty_kecil           DECIMAL(10,2) NOT NULL,
        harga_beli_unit     DECIMAL(12,2) NOT NULL,
        kode_batch          VARCHAR(50) NOT NULL,
        tanggal_kedaluwarsa DATE NOT NULL
    );

    INSERT INTO @SourceRows (
        id_produk, satuan_besar, qty_besar, qty_kecil,
        harga_beli_unit, kode_batch, tanggal_kedaluwarsa
    )
    SELECT
        id_produk, satuan_besar, qty_besar, qty_kecil,
        harga_beli_unit, kode_batch, tanggal_kedaluwarsa
    FROM @items;

    INSERT INTO dbo.detail_pembelian (
        id_pembelian, id_produk, satuan_besar, qty_besar,
        qty_kecil, harga_beli_unit, subtotal_pembelian
    )
    OUTPUT inserted.id_detail_pembelian INTO @InsertedDetail (id_detail_pembelian)
    SELECT
        @id_pembelian,
        s.id_produk,
        s.satuan_besar,
        s.qty_besar,
        s.qty_kecil,
        s.harga_beli_unit,
        CAST(s.qty_kecil * s.harga_beli_unit AS DECIMAL(12,2))
    FROM @SourceRows AS s
    ORDER BY s.row_num;

    INSERT INTO dbo.batch_stok (
        id_detail_pembelian, id_produk, kode_batch,
        tanggal_masuk, tanggal_kedaluwarsa, harga_beli_unit,
        stok_awal, sisa_stok, status_batch
    )
    SELECT
        d.id_detail_pembelian,
        s.id_produk,
        s.kode_batch,
        @tgl_date,
        s.tanggal_kedaluwarsa,
        s.harga_beli_unit,
        s.qty_kecil,
        s.qty_kecil,
        'AKTIF'
    FROM @SourceRows AS s
    INNER JOIN @InsertedDetail AS d
        ON d.row_num = s.row_num;

    COMMIT TRANSACTION;

    SELECT @id_pembelian AS id_pembelian, @total_pembelian AS total_pembelian;
END;
GO

-- ---------------------------------------------------------------------
-- 4. PERAKITAN PARCEL / KUPAS (POTONG BAHAN + BATCH HASIL HPP NULL)
-- ---------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_rakit_parcel_kupas
    @id_produk_parcel   INT,
    @id_pengguna        INT,
    @kode_batch_hasil   VARCHAR(50),
    @tanggal_rakit      DATETIME2 = NULL,
    @tanggal_ed_hasil   DATE,
    @jumlah_parcel      DECIMAL(10,2),
    @bahan              dbo.TVP_BahanRakit READONLY
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @tgl DATETIME2 = ISNULL(@tanggal_rakit, SYSDATETIME());
    DECLARE @tgl_date DATE = CAST(@tgl AS DATE);

    IF NOT EXISTS (SELECT 1 FROM @bahan)
        THROW 50020, 'Komposisi bahan baku minimal harus memiliki 1 batch.', 1;

    IF EXISTS (SELECT 1 FROM dbo.batch_stok WHERE kode_batch = @kode_batch_hasil)
        THROW 50021, 'Kode batch hasil sudah digunakan.', 1;

    IF NOT EXISTS (
        SELECT 1
        FROM dbo.produk
        WHERE id_produk = @id_produk_parcel
          AND bentuk_produk IN ('PARCEL', 'KUPAS')
    )
        THROW 50022, 'Produk hasil perakitan harus berstatus bentuk PARCEL atau KUPAS.', 1;

    IF @tanggal_ed_hasil < @tgl_date
        THROW 50023, 'Tanggal kedaluwarsa hasil tidak boleh lebih awal dari tanggal perakitan.', 1;

    BEGIN TRANSACTION;

    EXEC dbo.sp_sinkronkan_status_kedaluwarsa @tanggal_acuan = @tgl_date;

    IF EXISTS (
        SELECT 1
        FROM @bahan AS b
        LEFT JOIN dbo.batch_stok AS bs
            ON bs.id_batch = b.id_batch_bahan
        WHERE bs.id_batch IS NULL
           OR bs.status_batch <> 'AKTIF'
           OR bs.tanggal_kedaluwarsa < @tgl_date
           OR bs.sisa_stok < b.jumlah_diambil
    )
        THROW 50024, 'Terdapat batch bahan baku yang tidak AKTIF, kedaluwarsa, atau sisa stok kurang.', 1;

    DECLARE @ed_bahan_terawal DATE;
    SELECT @ed_bahan_terawal = MIN(bs.tanggal_kedaluwarsa)
    FROM @bahan AS b
    INNER JOIN dbo.batch_stok AS bs
        ON bs.id_batch = b.id_batch_bahan;

    IF @tanggal_ed_hasil > @ed_bahan_terawal
        THROW 50025, 'Tanggal kedaluwarsa hasil tidak boleh melewati kedaluwarsa bahan baku terawal.', 1;

    UPDATE bs
    SET
        bs.sisa_stok = CAST(bs.sisa_stok - b.jumlah_diambil AS DECIMAL(10,2)),
        bs.status_batch = CASE
            WHEN CAST(bs.sisa_stok - b.jumlah_diambil AS DECIMAL(10,2)) = 0 THEN 'HABIS'
            ELSE bs.status_batch
        END
    FROM dbo.batch_stok AS bs
    INNER JOIN @bahan AS b
        ON b.id_batch_bahan = bs.id_batch;

    INSERT INTO dbo.batch_stok (
        id_detail_pembelian, id_produk, kode_batch,
        tanggal_masuk, tanggal_kedaluwarsa, harga_beli_unit,
        stok_awal, sisa_stok, status_batch
    )
    VALUES (
        NULL, @id_produk_parcel, @kode_batch_hasil,
        @tgl_date, @tanggal_ed_hasil, NULL,
        @jumlah_parcel, @jumlah_parcel, 'AKTIF'
    );

    DECLARE @id_batch_hasil INT = SCOPE_IDENTITY();

    INSERT INTO dbo.perakitan_parcel (
        id_produk_parcel, id_batch_hasil, id_pengguna,
        tanggal_rakit, jumlah_parcel
    )
    VALUES (
        @id_produk_parcel, @id_batch_hasil, @id_pengguna,
        @tgl, @jumlah_parcel
    );

    DECLARE @id_perakitan INT = SCOPE_IDENTITY();

    INSERT INTO dbo.detail_perakitan_parcel (
        id_perakitan, id_batch_bahan, jumlah_diambil
    )
    SELECT
        @id_perakitan, id_batch_bahan, jumlah_diambil
    FROM @bahan;

    COMMIT TRANSACTION;

    SELECT @id_perakitan AS id_perakitan, @id_batch_hasil AS id_batch_hasil;
END;
GO

-- ---------------------------------------------------------------------
-- 5. CHECKOUT PENJUALAN (FEFO MULTI-BATCH SPLIT + WAJIB LUNAS)
-- ---------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_checkout_penjualan
    @id_pengguna        INT,
    @id_pelanggan       INT = NULL,
    @metode_pembayaran  VARCHAR(20),
    @total_bayar        DECIMAL(12,2),
    @tanggal_penjualan  DATETIME2 = NULL,
    @items              dbo.TVP_ItemPenjualan READONLY
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @tgl DATETIME2 = ISNULL(@tanggal_penjualan, SYSDATETIME());
    DECLARE @tgl_date DATE = CAST(@tgl AS DATE);

    IF NOT EXISTS (SELECT 1 FROM @items)
        THROW 50030, 'Keranjang penjualan minimal harus memiliki 1 item.', 1;

    BEGIN TRANSACTION;

    EXEC dbo.sp_sinkronkan_status_kedaluwarsa @tanggal_acuan = @tgl_date;

    DECLARE @ItemAgg TABLE (
        id_produk   INT NOT NULL PRIMARY KEY,
        kuantitas   DECIMAL(10,2) NOT NULL
    );

    INSERT INTO @ItemAgg (id_produk, kuantitas)
    SELECT id_produk, CAST(SUM(kuantitas) AS DECIMAL(10,2))
    FROM @items
    GROUP BY id_produk;

    IF EXISTS (
        SELECT 1
        FROM @ItemAgg AS ia
        WHERE dbo.fn_total_stok_layak_jual(ia.id_produk, @tgl_date) < ia.kuantitas
    )
        THROW 50031, 'Stok batch AKTIF layak jual tidak mencukupi untuk memenuhi kuantitas pesanan.', 1;

    DECLARE @Alokasi TABLE (
        id_batch            INT NOT NULL,
        qty_teralokasi      DECIMAL(10,2) NOT NULL,
        metode_penjualan    VARCHAR(20) NOT NULL,
        harga_satuan        DECIMAL(12,2) NOT NULL,
        nominal_diskon_unit DECIMAL(12,2) NOT NULL,
        subtotal_net        DECIMAL(12,2) NOT NULL
    );

    INSERT INTO @Alokasi (
        id_batch, qty_teralokasi, metode_penjualan,
        harga_satuan, nominal_diskon_unit, subtotal_net
    )
    SELECT
        f.id_batch,
        f.qty_teralokasi,
        f.metode_penjualan,
        f.harga_satuan,
        f.nominal_diskon_unit,
        f.subtotal_net
    FROM @ItemAgg AS ia
    CROSS APPLY dbo.fn_preview_alokasi_fefo(ia.id_produk, ia.kuantitas, @tgl_date) AS f;

    DECLARE @total_penjualan DECIMAL(12,2);
    SELECT @total_penjualan = SUM(subtotal_net)
    FROM @Alokasi;

    IF @total_bayar < @total_penjualan
        THROW 50032, 'Pembayaran kurang. Transaksi kasir wajib lunas saat itu juga.', 1;

    DECLARE @kembalian DECIMAL(12,2) = @total_bayar - @total_penjualan;

    INSERT INTO dbo.penjualan (
        id_pengguna, id_pelanggan, tanggal_penjualan,
        metode_pembayaran, total_penjualan, total_bayar, kembalian
    )
    VALUES (
        @id_pengguna, @id_pelanggan, @tgl,
        @metode_pembayaran, @total_penjualan, @total_bayar, @kembalian
    );

    DECLARE @id_penjualan INT = SCOPE_IDENTITY();

    INSERT INTO dbo.detail_penjualan (
        id_penjualan, id_batch, metode_penjualan,
        kuantitas, harga_satuan, nominal_diskon
    )
    SELECT
        @id_penjualan,
        a.id_batch,
        a.metode_penjualan,
        a.qty_teralokasi,
        a.harga_satuan,
        a.nominal_diskon_unit
    FROM @Alokasi AS a;

    UPDATE bs
    SET
        bs.sisa_stok = CAST(bs.sisa_stok - a.qty_teralokasi AS DECIMAL(10,2)),
        bs.status_batch = CASE
            WHEN CAST(bs.sisa_stok - a.qty_teralokasi AS DECIMAL(10,2)) = 0 THEN 'HABIS'
            ELSE bs.status_batch
        END
    FROM dbo.batch_stok AS bs
    INNER JOIN @Alokasi AS a
        ON a.id_batch = bs.id_batch;

    COMMIT TRANSACTION;

    SELECT
        @id_penjualan AS id_penjualan,
        @total_penjualan AS total_penjualan,
        @total_bayar AS total_bayar,
        @kembalian AS kembalian;
END;
GO

-- ---------------------------------------------------------------------
-- 6. PEMUSNAHAN STOK (POTONG SISA_STOK + STATUS DIMUSNAHKAN BILA 0)
-- ---------------------------------------------------------------------
CREATE OR ALTER PROCEDURE dbo.sp_musnahkan_stok
    @id_batch       INT,
    @id_pengguna    INT,
    @jumlah_musnah  DECIMAL(10,2),
    @alasan         VARCHAR(255),
    @tanggal_musnah DATETIME2 = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @tgl DATETIME2 = ISNULL(@tanggal_musnah, SYSDATETIME());
    DECLARE @sisa_sekarang DECIMAL(10,2);
    DECLARE @status_sekarang VARCHAR(20);

    IF @jumlah_musnah <= 0
        THROW 50040, 'Jumlah pemusnahan harus lebih dari 0.', 1;

    BEGIN TRANSACTION;

    SELECT
        @sisa_sekarang = sisa_stok,
        @status_sekarang = status_batch
    FROM dbo.batch_stok WITH (UPDLOCK, ROWLOCK)
    WHERE id_batch = @id_batch;

    IF @sisa_sekarang IS NULL
        THROW 50041, 'Batch stok tidak ditemukan.', 1;

    IF @status_sekarang = 'DIMUSNAHKAN'
        THROW 50042, 'Batch sudah berstatus DIMUSNAHKAN.', 1;

    IF @jumlah_musnah > @sisa_sekarang
        THROW 50043, 'Jumlah pemusnahan melebihi sisa_stok batch.', 1;

    INSERT INTO dbo.pemusnahan_stok (
        id_batch, id_pengguna, tanggal_musnah, jumlah_musnah, alasan
    )
    VALUES (
        @id_batch, @id_pengguna, @tgl, @jumlah_musnah, @alasan
    );

    DECLARE @sisa_baru DECIMAL(10,2) = CAST(@sisa_sekarang - @jumlah_musnah AS DECIMAL(10,2));

    UPDATE dbo.batch_stok
    SET
        sisa_stok = @sisa_baru,
        status_batch = CASE
            WHEN @sisa_baru = 0 THEN 'DIMUSNAHKAN'
            ELSE status_batch
        END
    WHERE id_batch = @id_batch;

    COMMIT TRANSACTION;

    SELECT
        @id_batch AS id_batch,
        @sisa_baru AS sisa_stok_baru,
        CASE WHEN @sisa_baru = 0 THEN 'DIMUSNAHKAN' ELSE @status_sekarang END AS status_batch_akhir;
END;
GO


-- =====================================================================
-- TRIGGER FRESHTRACK (MICROSOFT SQL SERVER / T-SQL)
-- =====================================================================

USE db_inventaris_buah_sayur

SET NOCOUNT ON;
GO

-- ---------------------------------------------------------------------
-- 1. IMMUTABILITY: PEMBELIAN & DETAIL_PEMBELIAN
-- ---------------------------------------------------------------------
CREATE OR ALTER TRIGGER dbo.trg_pembelian_immutable
ON dbo.pembelian
AFTER UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    IF @@ROWCOUNT = 0 RETURN;
    THROW 50101, 'Data pembelian bersifat immutable (tidak dapat diubah atau dihapus).', 1;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_detail_pembelian_immutable
ON dbo.detail_pembelian
AFTER UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    IF @@ROWCOUNT = 0 RETURN;
    THROW 50102, 'Detail pembelian bersifat immutable (tidak dapat diubah atau dihapus).', 1;
END;
GO

-- ---------------------------------------------------------------------
-- 2. IMMUTABILITY: PENJUALAN & DETAIL_PENJUALAN
-- ---------------------------------------------------------------------
CREATE OR ALTER TRIGGER dbo.trg_penjualan_immutable
ON dbo.penjualan
AFTER UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    IF @@ROWCOUNT = 0 RETURN;
    THROW 50103, 'Data penjualan bersifat immutable (tidak dapat diubah atau dihapus).', 1;
END;
GO

CREATE OR ALTER TRIGGER dbo.trg_detail_penjualan_immutable
ON dbo.detail_penjualan
AFTER UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    IF @@ROWCOUNT = 0 RETURN;
    THROW 50104, 'Detail penjualan bersifat immutable (tidak dapat diubah atau dihapus).', 1;
END;
GO

-- ---------------------------------------------------------------------
-- 3. SAFETY NET: BATCH_STOK
-- ---------------------------------------------------------------------
CREATE OR ALTER TRIGGER dbo.trg_batch_stok_guard
ON dbo.batch_stok
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF @@ROWCOUNT = 0 RETURN;

    -- Cegah sisa_stok = 0 tetap berstatus AKTIF
    IF EXISTS (
        SELECT 1
        FROM inserted
        WHERE sisa_stok = 0
          AND status_batch = 'AKTIF'
    )
        THROW 50110, 'Batch dengan sisa_stok = 0.00 tidak boleh berstatus AKTIF.', 1;

    -- Cegah batch DIMUSNAHKAN diubah kembali menjadi AKTIF
    IF UPDATE(status_batch)
    BEGIN
        IF EXISTS (
            SELECT 1
            FROM deleted AS d
            INNER JOIN inserted AS i
                ON i.id_batch = d.id_batch
            WHERE d.status_batch = 'DIMUSNAHKAN'
              AND i.status_batch <> 'DIMUSNAHKAN'
        )
            THROW 50111, 'Batch berstatus DIMUSNAHKAN tidak dapat diaktifkan kembali.', 1;
    END;

    -- Cegah batch hasil perakitan (id_detail_pembelian IS NULL) memiliki harga_beli_unit
    IF EXISTS (
        SELECT 1
        FROM inserted
        WHERE id_detail_pembelian IS NULL
          AND harga_beli_unit IS NOT NULL
    )
        THROW 50112, 'Batch hasil rakitan/olahan wajib memiliki harga_beli_unit = NULL.', 1;
END;
GO

-- ---------------------------------------------------------------------
-- 4. SAFETY NET: DETAIL_PENJUALAN (CEGAH JUAL BATCH KEDALUWARSA/MUSNAH)
-- ---------------------------------------------------------------------
CREATE OR ALTER TRIGGER dbo.trg_detail_penjualan_guard
ON dbo.detail_penjualan
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    IF @@ROWCOUNT = 0 RETURN;

    IF EXISTS (
        SELECT 1
        FROM inserted AS i
        INNER JOIN dbo.penjualan AS pj
            ON pj.id_penjualan = i.id_penjualan
        INNER JOIN dbo.batch_stok AS bs
            ON bs.id_batch = i.id_batch
        WHERE bs.status_batch IN ('KEDALUWARSA', 'DIMUSNAHKAN')
           OR bs.tanggal_kedaluwarsa < CAST(pj.tanggal_penjualan AS DATE)
    )
        THROW 50120, 'Penjualan ditolak: batch sudah kedaluwarsa atau dimusnahkan.', 1;

    IF EXISTS (
        SELECT 1
        FROM inserted
        WHERE nominal_diskon > harga_satuan
    )
        THROW 50121, 'Nominal diskon per unit tidak boleh melebihi harga_satuan.', 1;
END;
GO

-- ---------------------------------------------------------------------
-- 5. SAFETY NET: PEMUSNAHAN_STOK (VALIDASI SISA STOK)
-- ---------------------------------------------------------------------
CREATE OR ALTER TRIGGER dbo.trg_pemusnahan_stok_guard
ON dbo.pemusnahan_stok
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;
    IF @@ROWCOUNT = 0 RETURN;

    IF EXISTS (
        SELECT 1
        FROM inserted AS i
        INNER JOIN dbo.batch_stok AS bs
            ON bs.id_batch = i.id_batch
        WHERE bs.status_batch = 'DIMUSNAHKAN'
           OR i.jumlah_musnah > bs.sisa_stok
    )
        THROW 50130, 'Pemusnahan ditolak: batch sudah DIMUSNAHKAN atau jumlah melebihi sisa_stok.', 1;
END;
GO

-- ---------------------------------------------------------------------
-- 6. SAFETY NET: ATURAN_DISKON (HANYA BOLEH 1 DISKON PER BATCH)
-- ---------------------------------------------------------------------
CREATE OR ALTER TRIGGER dbo.trg_aturan_diskon_no_overlap
ON dbo.aturan_diskon
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF @@ROWCOUNT = 0 RETURN;

    IF EXISTS (
        -- 1. Bentrok dengan aturan lain di dbo.aturan_diskon
        SELECT 1
        FROM inserted AS i
        INNER JOIN dbo.aturan_diskon AS a
            ON a.id_batch = i.id_batch
           AND a.id_diskon <> i.id_diskon
           AND a.tanggal_mulai <= i.tanggal_selesai
           AND a.tanggal_selesai >= i.tanggal_mulai
        UNION ALL
        -- 2. Bentrok antar-baris dalam satu multi-row INSERT/UPDATE
        SELECT 1
        FROM inserted AS i1
        INNER JOIN inserted AS i2
            ON i1.id_batch = i2.id_batch
           AND i1.id_diskon < i2.id_diskon
           AND i1.tanggal_mulai <= i2.tanggal_selesai
           AND i1.tanggal_selesai >= i2.tanggal_mulai
    )
    BEGIN
        THROW 50140, 'Periode aturan diskon tumpang tindih dengan aturan lain pada batch yang sama.', 1;
    END;
END;
GO


-- =====================================================================
-- SEED DATA AWAL FRESHTRACK (MICROSOFT SQL SERVER / T-SQL)
-- Tanggal acuan: 2026-12-20
-- =====================================================================

USE db_inventaris_buah_sayur

SET NOCOUNT ON;
GO

BEGIN TRANSACTION;

-- 1. KATEGORI PRODUK
IF NOT EXISTS (SELECT 1 FROM dbo.kategori_produk WHERE nama_kategori = 'BUAH')
    INSERT INTO dbo.kategori_produk (nama_kategori, deskripsi)
    VALUES ('BUAH', 'Buah segar, buah kupas siap saji, dan bahan parcel buah');

IF NOT EXISTS (SELECT 1 FROM dbo.kategori_produk WHERE nama_kategori = 'SAYUR')
    INSERT INTO dbo.kategori_produk (nama_kategori, deskripsi)
    VALUES ('SAYUR', 'Sayuran hijau, umbi, dan sayuran segar harian');

DECLARE @id_kat_buah INT = (SELECT id_kategori FROM dbo.kategori_produk WHERE nama_kategori = 'BUAH');
DECLARE @id_kat_sayur INT = (SELECT id_kategori FROM dbo.kategori_produk WHERE nama_kategori = 'SAYUR');

-- 2. PENGGUNA (HASH PASSWORD PLACEHOLDER UNTUK SIMULASI)
IF NOT EXISTS (SELECT 1 FROM dbo.pengguna WHERE username = 'admin1')
    INSERT INTO dbo.pengguna (nama_pengguna, username, password, role)
    VALUES ('Admin Utama', 'admin1', '$2b$12$demo_hash_admin1_replace_in_prod', 'ADMIN');

IF NOT EXISTS (SELECT 1 FROM dbo.pengguna WHERE username = 'gudang1')
    INSERT INTO dbo.pengguna (nama_pengguna, username, password, role)
    VALUES ('Staf Gudang', 'gudang1', '$2b$12$demo_hash_gudang1_replace_in_prod', 'GUDANG');

IF NOT EXISTS (SELECT 1 FROM dbo.pengguna WHERE username = 'kasir1')
    INSERT INTO dbo.pengguna (nama_pengguna, username, password, role)
    VALUES ('Kasir Toko', 'kasir1', '$2b$12$demo_hash_kasir1_replace_in_prod', 'KASIR');

DECLARE @id_admin  INT = (SELECT id_pengguna FROM dbo.pengguna WHERE username = 'admin1');
DECLARE @id_gudang INT = (SELECT id_pengguna FROM dbo.pengguna WHERE username = 'gudang1');
DECLARE @id_kasir  INT = (SELECT id_pengguna FROM dbo.pengguna WHERE username = 'kasir1');

-- 3. SUPPLIER
IF NOT EXISTS (SELECT 1 FROM dbo.supplier WHERE nama_supplier = 'CV Segar Nusantara')
    INSERT INTO dbo.supplier (nama_supplier, no_telepon, alamat)
    VALUES ('CV Segar Nusantara', '0812-1111-2222', 'Jl. Raya Lembang No. 45, Bandung Barat');

IF NOT EXISTS (SELECT 1 FROM dbo.supplier WHERE nama_supplier = 'Kebun Lembang Jaya')
    INSERT INTO dbo.supplier (nama_supplier, no_telepon, alamat)
    VALUES ('Kebun Lembang Jaya', '0813-3333-4444', 'Jl. Kolonel Masturi No. 18, Cimahi');

DECLARE @id_sup_1 INT = (SELECT id_supplier FROM dbo.supplier WHERE nama_supplier = 'CV Segar Nusantara');
DECLARE @id_sup_2 INT = (SELECT id_supplier FROM dbo.supplier WHERE nama_supplier = 'Kebun Lembang Jaya');

-- 4. PELANGGAN
IF NOT EXISTS (SELECT 1 FROM dbo.pelanggan WHERE nama_pelanggan = 'Budi Santoso')
    INSERT INTO dbo.pelanggan (nama_pelanggan, no_telepon, alamat)
    VALUES ('Budi Santoso', '0856-1234-5678', 'Jl. Cipaganti No. 12, Bandung');

IF NOT EXISTS (SELECT 1 FROM dbo.pelanggan WHERE nama_pelanggan = 'Siti Aminah')
    INSERT INTO dbo.pelanggan (nama_pelanggan, no_telepon, alamat)
    VALUES ('Siti Aminah', '0857-8765-4321', 'Pasar Induk Caringin Blok C-4, Bandung');

-- 5. PRODUK (5 ITEM MASTER)
IF NOT EXISTS (SELECT 1 FROM dbo.produk WHERE nama_produk = 'Apel Fuji')
    INSERT INTO dbo.produk (id_kategori, nama_produk, bentuk_produk, satuan_dasar, harga_eceran, harga_grosir, min_qty_grosir)
    VALUES (@id_kat_buah, 'Apel Fuji', 'SEGAR', 'KG', 45000.00, 40000.00, 3.00);

IF NOT EXISTS (SELECT 1 FROM dbo.produk WHERE nama_produk = 'Melon Madu Kupas')
    INSERT INTO dbo.produk (id_kategori, nama_produk, bentuk_produk, satuan_dasar, harga_eceran, harga_grosir, min_qty_grosir)
    VALUES (@id_kat_buah, 'Melon Madu Kupas', 'KUPAS', 'PACK', 20000.00, 18000.00, 5.00);

IF NOT EXISTS (SELECT 1 FROM dbo.produk WHERE nama_produk = 'Parcel Buah Mini')
    INSERT INTO dbo.produk (id_kategori, nama_produk, bentuk_produk, satuan_dasar, harga_eceran, harga_grosir, min_qty_grosir)
    VALUES (@id_kat_buah, 'Parcel Buah Mini', 'PARCEL', 'PACK', 75000.00, 70000.00, 3.00);

IF NOT EXISTS (SELECT 1 FROM dbo.produk WHERE nama_produk = 'Bayam Hijau')
    INSERT INTO dbo.produk (id_kategori, nama_produk, bentuk_produk, satuan_dasar, harga_eceran, harga_grosir, min_qty_grosir)
    VALUES (@id_kat_sayur, 'Bayam Hijau', 'SEGAR', 'IKAT', 5000.00, 4000.00, 10.00);

IF NOT EXISTS (SELECT 1 FROM dbo.produk WHERE nama_produk = 'Jeruk Medan')
    INSERT INTO dbo.produk (id_kategori, nama_produk, bentuk_produk, satuan_dasar, harga_eceran, harga_grosir, min_qty_grosir)
    VALUES (@id_kat_buah, 'Jeruk Medan', 'SEGAR', 'KG', 30000.00, 26000.00, 5.00);

DECLARE @id_prd_apel   INT = (SELECT id_produk FROM dbo.produk WHERE nama_produk = 'Apel Fuji');
DECLARE @id_prd_parcel INT = (SELECT id_produk FROM dbo.produk WHERE nama_produk = 'Parcel Buah Mini');
DECLARE @id_prd_bayam  INT = (SELECT id_produk FROM dbo.produk WHERE nama_produk = 'Bayam Hijau');
DECLARE @id_prd_jeruk  INT = (SELECT id_produk FROM dbo.produk WHERE nama_produk = 'Jeruk Medan');

-- 6. PEMBELIAN #1 (15 DES 2026 - TOTAL Rp 360.000,00)
DECLARE @items_pb1 dbo.TVP_DetailPembelian;
INSERT INTO @items_pb1 (
    id_produk, satuan_besar, qty_besar, qty_kecil, harga_beli_unit, kode_batch, tanggal_kedaluwarsa
)
VALUES
    (@id_prd_apel,  'DUS',    1.00,  2.00, 30000.00, 'BTH-APL-001', '2026-12-22'),
    (@id_prd_jeruk, 'KRAT',   1.00, 10.00, 20000.00, 'BTH-JRK-001', '2026-12-23'),
    (@id_prd_bayam, 'KARUNG', 1.00, 20.00,  5000.00, 'BTH-BYM-001', '2026-12-21');

EXEC dbo.sp_input_pembelian
    @id_supplier       = @id_sup_1,
    @id_pengguna       = @id_gudang,
    @tanggal_pembelian = '2026-12-15T09:00:00',
    @items             = @items_pb1;

-- 7. PEMBELIAN #2 (18 DES 2026 - TOTAL Rp 220.000,00)
DECLARE @items_pb2 dbo.TVP_DetailPembelian;
INSERT INTO @items_pb2 (
    id_produk, satuan_besar, qty_besar, qty_kecil, harga_beli_unit, kode_batch, tanggal_kedaluwarsa
)
VALUES
    (@id_prd_apel,  'DUS',  1.00, 5.00, 32000.00, 'BTH-APL-002', '2026-12-28'),
    (@id_prd_jeruk, 'KRAT', 1.00, 3.00, 20000.00, 'BTH-JRK-002', '2026-12-30');

EXEC dbo.sp_input_pembelian
    @id_supplier       = @id_sup_2,
    @id_pengguna       = @id_gudang,
    @tanggal_pembelian = '2026-12-18T09:30:00',
    @items             = @items_pb2;

DECLARE @id_bth_apl1 INT = (SELECT id_batch FROM dbo.batch_stok WHERE kode_batch = 'BTH-APL-001');
DECLARE @id_bth_jrK1 INT = (SELECT id_batch FROM dbo.batch_stok WHERE kode_batch = 'BTH-JRK-001');
DECLARE @id_bth_bym1 INT = (SELECT id_batch FROM dbo.batch_stok WHERE kode_batch = 'BTH-BYM-001');

-- 8. PEMUSNAHAN AWAL (20 DES 2026 - 1.00 KG BTH-JRK-001 -> SISA 9.00 KG)
EXEC dbo.sp_musnahkan_stok
    @id_batch       = @id_bth_jrK1,
    @id_pengguna    = @id_gudang,
    @jumlah_musnah  = 1.00,
    @alasan         = 'Buah memar saat sortir pra-operasional',
    @tanggal_musnah = '2026-12-20T07:30:00';

-- 9. PERAKITAN PARCEL AWAL (20 DES 2026 - BTH-PRC-001, ED 2026-12-22, HPP NULL)
DECLARE @bahan_prc1 dbo.TVP_BahanRakit;
INSERT INTO @bahan_prc1 (id_batch_bahan, jumlah_diambil)
VALUES
    (@id_bth_apl1, 0.50),
    (@id_bth_jrK1, 1.00);

EXEC dbo.sp_rakit_parcel_kupas
    @id_produk_parcel = @id_prd_parcel,
    @id_pengguna      = @id_gudang,
    @kode_batch_hasil = 'BTH-PRC-001',
    @tanggal_rakit    = '2026-12-20T08:00:00',
    @tanggal_ed_hasil = '2026-12-22',
    @jumlah_parcel    = 2.00,
    @bahan            = @bahan_prc1;

-- 10. ATURAN DISKON (ANTI-OVERLAP)
EXEC dbo.sp_tambah_aturan_diskon
    @id_batch        = @id_bth_apl1,
    @nama_diskon     = 'Clearance Apel Batch A',
    @persen_diskon   = 20.00,
    @tanggal_mulai   = '2026-12-19',
    @tanggal_selesai = '2026-12-22';

EXEC dbo.sp_tambah_aturan_diskon
    @id_batch        = @id_bth_bym1,
    @nama_diskon     = 'Diskon Akhir Hari Bayam',
    @persen_diskon   = 15.00,
    @tanggal_mulai   = '2026-12-20',
    @tanggal_selesai = '2026-12-21';

COMMIT TRANSACTION;
GO