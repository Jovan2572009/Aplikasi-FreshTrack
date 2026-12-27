const express = require('express');
const { sql, getPool, handleSqlError } = require('../config/db');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireRole('ADMIN', 'GUDANG'));

// GET /api/parcel/options — Produk berbentuk PARCEL & batch bahan aktif
router.get('/options', async (req, res) => {
  try {
    const pool = await getPool();
    const [produkParcel, batchBahan] = await Promise.all([
      pool.request().query(`
        SELECT id_produk, nama_produk, satuan_dasar
        FROM dbo.produk
        WHERE bentuk_produk = 'PARCEL'
        ORDER BY nama_produk ASC
      `),
      pool.request().query(`
        SELECT
          bs.id_batch,
          bs.kode_batch,
          p.nama_produk,
          p.bentuk_produk,
          p.satuan_dasar,
          bs.tanggal_kedaluwarsa,
          bs.sisa_stok,
          bs.harga_beli_unit
        FROM dbo.batch_stok bs
        INNER JOIN dbo.produk p ON bs.id_produk = p.id_produk
        WHERE bs.status_batch = 'AKTIF'
          AND bs.sisa_stok > 0
          AND bs.tanggal_kedaluwarsa >= CAST(GETDATE() AS DATE)
          AND p.bentuk_produk <> 'PARCEL'
        ORDER BY bs.tanggal_kedaluwarsa ASC
      `),
    ]);

    return res.json({
      produk_parcel: produkParcel.recordset,
      batch_bahan: batchBahan.recordset,
    });
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat opsi perakitan parcel.');
  }
});

// GET /api/parcel — Riwayat perakitan parcel
router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT
        pp.id_perakitan,
        pp.tanggal_rakit,
        pp.jumlah_parcel,
        pr.nama_produk AS nama_produk_parcel,
        bsh.kode_batch AS kode_batch_hasil,
        bsh.tanggal_kedaluwarsa AS ed_hasil,
        bsh.harga_beli_unit AS harga_pokok,
        bsh.sisa_stok AS sisa_stok_hasil,
        bsh.status_batch,
        (
          SELECT STRING_AGG(bsb.kode_batch + ' (' + CAST(dpp.jumlah_diambil AS VARCHAR(20)) + ')', ', ')
          FROM dbo.detail_perakitan_parcel dpp
          INNER JOIN dbo.batch_stok bsb ON dpp.id_batch_bahan = bsb.id_batch
          WHERE dpp.id_perakitan = pp.id_perakitan
        ) AS ringkasan_bahan
      FROM dbo.perakitan_parcel pp
      INNER JOIN dbo.produk pr ON pp.id_produk_parcel = pr.id_produk
      INNER JOIN dbo.batch_stok bsh ON pp.id_batch_hasil = bsh.id_batch
      ORDER BY pp.tanggal_rakit DESC, pp.id_perakitan DESC
    `);

    return res.json(result.recordset);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat riwayat perakitan parcel.');
  }
});

// POST /api/parcel — Memanggil Stored Procedure dbo.sp_rakit_parcel dengan TVP
router.post('/', async (req, res) => {
  try {
    const id_produk_parcel = parseInt(req.body.id_produk_parcel, 10);
    const tanggal_rakit = String(req.body.tanggal_rakit || '').trim();
    const kode_batch_hasil = String(req.body.kode_batch_hasil || '').trim();
    const tanggal_kedaluwarsa = String(req.body.tanggal_kedaluwarsa || '').trim();
    const jumlah_parcel = parseInt(req.body.jumlah_parcel, 10);
    const bahan = Array.isArray(req.body.bahan) ? req.body.bahan : [];

    if (!Number.isInteger(id_produk_parcel)) {
      return res.status(400).json({ error: 'Produk parcel wajib dipilih.' });
    }
    if (!tanggal_rakit || !kode_batch_hasil || !tanggal_kedaluwarsa) {
      return res.status(400).json({ error: 'Tanggal rakit, kode batch hasil, dan tanggal kedaluwarsa wajib diisi.' });
    }
    if (!Number.isInteger(jumlah_parcel) || jumlah_parcel <= 0) {
      return res.status(400).json({ error: 'Jumlah parcel harus bilangan bulat lebih dari 0.' });
    }
    if (bahan.length === 0) {
      return res.status(400).json({ error: 'Minimal pilih 1 batch bahan baku.' });
    }

    // Gabungkan jika user memilih id_batch yang sama (karena PK TVP id_batch unik)
    const mergedMap = new Map();
    for (let i = 0; i < bahan.length; i += 1) {
      const id_batch = parseInt(bahan[i].id_batch, 10);
      const jumlah_diambil = Number(bahan[i].jumlah_diambil);

      if (!Number.isInteger(id_batch) || Number.isNaN(jumlah_diambil) || jumlah_diambil <= 0) {
        return res.status(400).json({ error: `Data bahan baris ${i + 1} tidak valid.` });
      }
      mergedMap.set(id_batch, (mergedMap.get(id_batch) || 0) + jumlah_diambil);
    }

    const tvp = new sql.Table('dbo.DataBahanParcel');
    tvp.columns.add('id_batch', sql.Int);
    tvp.columns.add('jumlah_diambil', sql.Decimal(10, 2));

    for (const [id_batch, jumlah_diambil] of mergedMap.entries()) {
      tvp.rows.add(id_batch, jumlah_diambil);
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id_produk_parcel', sql.Int, id_produk_parcel)
      .input('tanggal_rakit', sql.Date, new Date(`${tanggal_rakit}T00:00:00`))
      .input('kode_batch_hasil', sql.VarChar(30), kode_batch_hasil)
      .input('tanggal_kedaluwarsa', sql.Date, new Date(`${tanggal_kedaluwarsa}T00:00:00`))
      .input('jumlah_parcel', sql.Int, jumlah_parcel)
      .input('data', tvp)
      .execute('dbo.sp_rakit_parcel');

    return res.status(201).json(
      result.recordset?.[0] || { message: 'Perakitan parcel berhasil dicatat.' }
    );
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memproses perakitan parcel.');
  }
});

module.exports = router;
