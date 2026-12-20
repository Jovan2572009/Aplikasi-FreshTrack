const express = require('express');
const { getPool, handleSqlError } = require('../config/db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/dashboard — Ringkasan KPI & pemantauan batch
router.get('/', requireAuth, async (req, res) => {
  try {
    const pool = await getPool();

    const [kpiResult, batchResult] = await Promise.all([
      pool.request().query(`
        SELECT
          (SELECT COUNT(*) FROM dbo.produk) AS total_produk,
          (SELECT COUNT(*) FROM dbo.batch_stok WHERE status_batch = 'AKTIF' AND sisa_stok > 0) AS batch_aktif,
          (SELECT ISNULL(SUM(sisa_stok), 0) FROM dbo.batch_stok WHERE status_batch = 'AKTIF' AND sisa_stok > 0) AS total_sisa_stok,
          (SELECT COUNT(*) FROM dbo.vw_stok_kedaluwarsa WHERE status_batch = 'AKTIF' AND sisa_hari BETWEEN 0 AND 3) AS mendekati_ed,
          (SELECT COUNT(*) FROM dbo.vw_stok_kedaluwarsa WHERE sisa_hari < 0 OR status_batch = 'KEDALUWARSA') AS sudah_ed,
          (SELECT ISNULL(SUM(total_penjualan), 0) FROM dbo.penjualan WHERE CAST(tanggal_penjualan AS DATE) = CAST(GETDATE() AS DATE)) AS penjualan_hari_ini,
          (SELECT COUNT(*) FROM dbo.penjualan WHERE CAST(tanggal_penjualan AS DATE) = CAST(GETDATE() AS DATE)) AS transaksi_jual_hari_ini,
          (SELECT ISNULL(SUM(total_pembelian), 0) FROM dbo.pembelian WHERE YEAR(tanggal_pembelian) = YEAR(GETDATE()) AND MONTH(tanggal_pembelian) = MONTH(GETDATE())) AS pembelian_bulan_ini,
          (SELECT COUNT(*) FROM dbo.pembelian WHERE YEAR(tanggal_pembelian) = YEAR(GETDATE()) AND MONTH(tanggal_pembelian) = MONTH(GETDATE())) AS transaksi_beli_bulan_ini,
          (SELECT COUNT(*) FROM dbo.pemusnahan_stok) AS total_pemusnahan
      `),
      pool.request().query(`
        SELECT TOP 15
          vs.id_batch,
          vs.kode_batch,
          vs.nama_produk,
          vs.bentuk_produk,
          p.satuan_dasar,
          vs.tanggal_masuk,
          vs.tanggal_kedaluwarsa,
          vs.sisa_stok,
          dbo.fn_sisa_hari_kedaluwarsa(vs.id_batch) AS sisa_hari,
          vs.status_batch
        FROM dbo.vw_stok_batch vs
        INNER JOIN dbo.produk p ON vs.id_produk = p.id_produk
        ORDER BY
          CASE vs.status_batch
            WHEN 'KEDALUWARSA' THEN 1
            WHEN 'AKTIF' THEN 2
            WHEN 'HABIS' THEN 3
            ELSE 4
          END,
          vs.tanggal_kedaluwarsa ASC
      `),
    ]);

    return res.json({
      kpi: kpiResult.recordset[0],
      batches: batchResult.recordset,
    });
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat data dashboard.');
  }
});

module.exports = router;
