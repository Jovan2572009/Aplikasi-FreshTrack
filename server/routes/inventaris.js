const express = require('express');
const { sql, getPool, handleSqlError } = require('../config/db');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

// Manajemen inventaris untuk ADMIN dan GUDANG
router.use(requireRole('ADMIN', 'GUDANG'));

// GET /api/inventaris/batch — Menggunakan vw_stok_batch + fn_sisa_hari_kedaluwarsa
router.get('/batch', async (req, res) => {
  try {
    const search = req.query.search ? String(req.query.search).trim() : '';
    const status = req.query.status ? String(req.query.status).trim().toUpperCase() : '';

    const pool = await getPool();
    const request = pool.request();
    let where = 'WHERE 1=1';

    if (search) {
      request.input('search', sql.VarChar(120), `%${search}%`);
      where += ' AND (vs.kode_batch LIKE @search OR vs.nama_produk LIKE @search)';
    }
    if (status) {
      request.input('status', sql.VarChar(20), status);
      where += ' AND vs.status_batch = @status';
    }

    const result = await request.query(`
      SELECT
        vs.id_batch,
        vs.kode_batch,
        vs.id_produk,
        vs.nama_produk,
        vs.bentuk_produk,
        p.satuan_dasar,
        bs.harga_beli_unit,
        vs.tanggal_masuk,
        vs.tanggal_kedaluwarsa,
        vs.stok_awal,
        vs.sisa_stok,
        dbo.fn_sisa_hari_kedaluwarsa(vs.id_batch) AS sisa_hari,
        vs.status_batch
      FROM dbo.vw_stok_batch vs
      INNER JOIN dbo.batch_stok bs ON vs.id_batch = bs.id_batch
      INNER JOIN dbo.produk p ON vs.id_produk = p.id_produk
      ${where}
      ORDER BY vs.tanggal_kedaluwarsa ASC, vs.id_batch DESC
    `);

    return res.json(result.recordset);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat daftar stok batch.');
  }
});

// GET /api/inventaris/kedaluwarsa — Menggunakan vw_stok_kedaluwarsa
router.get('/kedaluwarsa', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT
        vk.id_batch,
        vk.kode_batch,
        vk.nama_produk,
        vk.bentuk_produk,
        p.satuan_dasar,
        vk.tanggal_kedaluwarsa,
        vk.sisa_stok,
        vk.status_batch,
        vk.sisa_hari
      FROM dbo.vw_stok_kedaluwarsa vk
      INNER JOIN dbo.batch_stok bs ON vk.id_batch = bs.id_batch
      INNER JOIN dbo.produk p ON bs.id_produk = p.id_produk
      ORDER BY vk.sisa_hari ASC
    `);

    return res.json(result.recordset);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat pemantauan kedaluwarsa.');
  }
});

module.exports = router;
