const express = require('express');
const { sql, getPool, handleSqlError } = require('../config/db');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireRole('ADMIN', 'GUDANG'));

// GET /api/diskon — Daftar aturan diskon
router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT
        ad.id_diskon,
        ad.id_batch,
        bs.kode_batch,
        p.nama_produk,
        bs.tanggal_kedaluwarsa,
        bs.status_batch,
        ad.nama_diskon,
        ad.persen_diskon,
        ad.tanggal_mulai,
        ad.tanggal_selesai,
        CASE
          WHEN CAST(GETDATE() AS DATE) BETWEEN ad.tanggal_mulai AND ad.tanggal_selesai THEN 'BERLAKU'
          WHEN CAST(GETDATE() AS DATE) < ad.tanggal_mulai THEN 'TERJADWAL'
          ELSE 'BERAKHIR'
        END AS status_diskon
      FROM dbo.aturan_diskon ad
      INNER JOIN dbo.batch_stok bs ON ad.id_batch = bs.id_batch
      INNER JOIN dbo.produk p ON bs.id_produk = p.id_produk
      ORDER BY ad.tanggal_selesai DESC, ad.id_diskon DESC
    `);

    return res.json(result.recordset);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat aturan diskon.');
  }
});

// POST /api/diskon — Tambah aturan diskon (1 batch maksimal 1 aturan diskon)
router.post('/', async (req, res) => {
  try {
    const id_batch = parseInt(req.body.id_batch, 10);
    const nama_diskon = String(req.body.nama_diskon || '').trim();
    const persen_diskon = Number(req.body.persen_diskon);
    const tanggal_mulai = String(req.body.tanggal_mulai || '').trim();
    const tanggal_selesai = String(req.body.tanggal_selesai || '').trim();

    if (!Number.isInteger(id_batch) || !nama_diskon || !tanggal_mulai || !tanggal_selesai) {
      return res.status(400).json({ error: 'Semua field aturan diskon wajib diisi.' });
    }
    if (Number.isNaN(persen_diskon) || persen_diskon <= 0 || persen_diskon > 100) {
      return res.status(400).json({ error: 'Persentase diskon harus antara 0.01 hingga 100.' });
    }
    if (tanggal_selesai < tanggal_mulai) {
      return res.status(400).json({ error: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id_batch', sql.Int, id_batch)
      .input('nama_diskon', sql.VarChar(100), nama_diskon)
      .input('persen_diskon', sql.Decimal(5, 2), persen_diskon)
      .input('tanggal_mulai', sql.Date, new Date(`${tanggal_mulai}T00:00:00`))
      .input('tanggal_selesai', sql.Date, new Date(`${tanggal_selesai}T00:00:00`))
      .query(`
        INSERT INTO dbo.aturan_diskon (id_batch, nama_diskon, persen_diskon, tanggal_mulai, tanggal_selesai)
        OUTPUT inserted.*
        VALUES (@id_batch, @nama_diskon, @persen_diskon, @tanggal_mulai, @tanggal_selesai)
      `);

    return res.status(201).json(result.recordset[0]);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal menambahkan aturan diskon.');
  }
});

// PUT /api/diskon/:id — Perbarui aturan diskon
router.put('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const id_batch = parseInt(req.body.id_batch, 10);
    const nama_diskon = String(req.body.nama_diskon || '').trim();
    const persen_diskon = Number(req.body.persen_diskon);
    const tanggal_mulai = String(req.body.tanggal_mulai || '').trim();
    const tanggal_selesai = String(req.body.tanggal_selesai || '').trim();

    if (!Number.isInteger(id) || !Number.isInteger(id_batch) || !nama_diskon || !tanggal_mulai || !tanggal_selesai) {
      return res.status(400).json({ error: 'Data aturan diskon tidak lengkap.' });
    }
    if (Number.isNaN(persen_diskon) || persen_diskon <= 0 || persen_diskon > 100) {
      return res.status(400).json({ error: 'Persentase diskon harus antara 0.01 hingga 100.' });
    }
    if (tanggal_selesai < tanggal_mulai) {
      return res.status(400).json({ error: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .input('id_batch', sql.Int, id_batch)
      .input('nama_diskon', sql.VarChar(100), nama_diskon)
      .input('persen_diskon', sql.Decimal(5, 2), persen_diskon)
      .input('tanggal_mulai', sql.Date, new Date(`${tanggal_mulai}T00:00:00`))
      .input('tanggal_selesai', sql.Date, new Date(`${tanggal_selesai}T00:00:00`))
      .query(`
        UPDATE dbo.aturan_diskon
        SET id_batch = @id_batch,
            nama_diskon = @nama_diskon,
            persen_diskon = @persen_diskon,
            tanggal_mulai = @tanggal_mulai,
            tanggal_selesai = @tanggal_selesai
        OUTPUT inserted.*
        WHERE id_diskon = @id
      `);

    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'Aturan diskon tidak ditemukan.' });
    }
    return res.json(result.recordset[0]);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memperbarui aturan diskon.');
  }
});

// DELETE /api/diskon/:id
router.delete('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID diskon tidak valid.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .query('DELETE FROM dbo.aturan_diskon WHERE id_diskon = @id');

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ error: 'Aturan diskon tidak ditemukan.' });
    }
    return res.json({ message: 'Aturan diskon berhasil dihapus.' });
  } catch (err) {
    return handleSqlError(res, err, 'Gagal menghapus aturan diskon.');
  }
});

module.exports = router;
