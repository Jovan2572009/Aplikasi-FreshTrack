const express = require('express');
const { sql, getPool, handleSqlError } = require('../config/db');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireRole('ADMIN', 'GUDANG'));

// GET /api/pemusnahan — Riwayat pemusnahan dari vw_laporan_pemusnahan
router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT
        v.id_pemusnahan,
        v.tanggal_musnah,
        v.id_batch,
        v.kode_batch,
        v.id_produk,
        v.nama_produk,
        v.bentuk_produk,
        p.satuan_dasar,
        v.tanggal_kedaluwarsa,
        v.jumlah_musnah,
        v.alasan,
        bs.sisa_stok,
        bs.status_batch
      FROM dbo.vw_laporan_pemusnahan v
      INNER JOIN dbo.batch_stok bs ON v.id_batch = bs.id_batch
      INNER JOIN dbo.produk p ON v.id_produk = p.id_produk
      ORDER BY v.tanggal_musnah DESC, v.id_pemusnahan DESC
    `);

    return res.json(result.recordset);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat riwayat pemusnahan stok.');
  }
});

// POST /api/pemusnahan — Memanggil Stored Procedure dbo.sp_musnahkan_stok
router.post('/', async (req, res) => {
  try {
    const id_batch = parseInt(req.body.id_batch, 10);
    const tanggal_musnah = String(req.body.tanggal_musnah || '').trim();
    const jumlah_musnah = Number(req.body.jumlah_musnah);
    const alasan = String(req.body.alasan || '').trim();

    if (!Number.isInteger(id_batch)) {
      return res.status(400).json({ error: 'Batch wajib dipilih.' });
    }
    if (!tanggal_musnah) {
      return res.status(400).json({ error: 'Tanggal pemusnahan wajib diisi.' });
    }
    if (Number.isNaN(jumlah_musnah) || jumlah_musnah <= 0) {
      return res.status(400).json({ error: 'Jumlah stok yang dimusnahkan harus lebih dari 0.' });
    }
    if (!alasan) {
      return res.status(400).json({ error: 'Alasan pemusnahan wajib diisi.' });
    }
    if (alasan.length > 100) {
      return res.status(400).json({ error: 'Alasan pemusnahan maksimal 100 karakter.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id_batch', sql.Int, id_batch)
      .input('tanggal_musnah', sql.Date, new Date(`${tanggal_musnah}T00:00:00`))
      .input('jumlah_musnah', sql.Decimal(10, 2), jumlah_musnah)
      .input('alasan', sql.VarChar(100), alasan)
      .execute('dbo.sp_musnahkan_stok');

    return res.status(201).json(
      result.recordset?.[0] || { message: 'Pemusnahan stok berhasil dicatat.' }
    );
  } catch (err) {
    return handleSqlError(res, err, 'Gagal mencatat pemusnahan stok.');
  }
});

module.exports = router;
