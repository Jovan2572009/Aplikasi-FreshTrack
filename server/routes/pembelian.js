const express = require('express');
const { sql, getPool, handleSqlError } = require('../config/db');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

// Semua endpoint pembelian hanya untuk ADMIN dan GUDANG
router.use(requireRole('ADMIN', 'GUDANG'));

// GET /api/pembelian — Riwayat header pembelian
router.get('/', async (req, res) => {
  try {
    const search = req.query.search ? String(req.query.search).trim() : '';
    const tanggal = req.query.tanggal ? String(req.query.tanggal).trim() : '';

    const pool = await getPool();
    const request = pool.request();
    let where = 'WHERE 1=1';

    if (search) {
      request.input('search', sql.VarChar(120), `%${search}%`);
      where += ' AND (s.nama_supplier LIKE @search OR pg.nama_pengguna LIKE @search OR CAST(pb.id_pembelian AS VARCHAR(20)) LIKE @search)';
    }
    if (tanggal) {
      request.input('tanggal', sql.Date, tanggal);
      where += ' AND CAST(pb.tanggal_pembelian AS DATE) = @tanggal';
    }

    const result = await request.query(`
      SELECT
        pb.id_pembelian,
        pb.tanggal_pembelian,
        pb.id_supplier,
        s.nama_supplier,
        pb.id_pengguna,
        pg.nama_pengguna,
        pb.total_pembelian,
        (SELECT COUNT(*) FROM dbo.detail_pembelian dp WHERE dp.id_pembelian = pb.id_pembelian) AS jumlah_item
      FROM dbo.pembelian pb
      INNER JOIN dbo.supplier s ON pb.id_supplier = s.id_supplier
      INNER JOIN dbo.pengguna pg ON pb.id_pengguna = pg.id_pengguna
      ${where}
      ORDER BY pb.tanggal_pembelian DESC, pb.id_pembelian DESC
    `);

    return res.json(result.recordset);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat riwayat pembelian.');
  }
});

// GET /api/pembelian/:id — Rincian pembelian dari vw_riwayat_pembelian + kode_batch
router.get('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID pembelian tidak valid.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .query(`
        SELECT
          v.*,
          bs.kode_batch,
          bs.tanggal_kedaluwarsa
        FROM dbo.vw_riwayat_pembelian v
        LEFT JOIN dbo.batch_stok bs ON bs.id_detail_pembelian = v.id_detail_pembelian
        WHERE v.id_pembelian = @id
        ORDER BY v.id_detail_pembelian ASC
      `);

    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'Transaksi pembelian tidak ditemukan.' });
    }

    return res.json({
      header: {
        id_pembelian: result.recordset[0].id_pembelian,
        tanggal_pembelian: result.recordset[0].tanggal_pembelian,
        nama_supplier: result.recordset[0].nama_supplier,
        nama_pengguna: result.recordset[0].nama_pengguna,
        total_pembelian: result.recordset[0].total_pembelian,
      },
      items: result.recordset,
    });
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat rincian pembelian.');
  }
});

// POST /api/pembelian — Memanggil Stored Procedure dbo.sp_catat_pembelian dengan TVP
router.post('/', async (req, res) => {
  try {
    const id_supplier = parseInt(req.body.id_supplier, 10);
    const tanggal_pembelian = String(req.body.tanggal_pembelian || '').trim();
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    const id_pengguna = req.session.user.id_pengguna;

    if (!Number.isInteger(id_supplier)) {
      return res.status(400).json({ error: 'Supplier wajib dipilih.' });
    }
    if (!tanggal_pembelian) {
      return res.status(400).json({ error: 'Tanggal pembelian wajib diisi.' });
    }
    if (items.length === 0) {
      return res.status(400).json({ error: 'Minimal harus ada 1 produk pembelian.' });
    }

    const tvp = new sql.Table('dbo.DataPembelian');
    tvp.columns.add('nomor_detail', sql.Int);
    tvp.columns.add('id_produk', sql.Int);
    tvp.columns.add('satuan_besar', sql.VarChar(20));
    tvp.columns.add('qty_besar', sql.Decimal(10, 2));
    tvp.columns.add('qty_kecil', sql.Decimal(10, 2));
    tvp.columns.add('harga_beli_unit', sql.Decimal(12, 2));
    tvp.columns.add('kode_batch', sql.VarChar(30));
    tvp.columns.add('tanggal_kedaluwarsa', sql.Date);

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      const id_produk = parseInt(item.id_produk, 10);
      const satuan_besar = String(item.satuan_besar || '').trim().toUpperCase();
      const qty_besar = Number(item.qty_besar);
      const qty_kecil = Number(item.qty_kecil);
      const harga_beli_unit = Number(item.harga_beli_unit);
      const kode_batch = String(item.kode_batch || '').trim();
      const tanggal_kedaluwarsa = String(item.tanggal_kedaluwarsa || '').trim();

      if (!Number.isInteger(id_produk)) {
        return res.status(400).json({ error: `Produk pada baris ${i + 1} wajib dipilih.` });
      }
      if (!['DUS', 'KRAT', 'KARUNG', 'PETI'].includes(satuan_besar)) {
        return res.status(400).json({ error: `Satuan besar pada baris ${i + 1} tidak valid.` });
      }
      if (Number.isNaN(qty_besar) || qty_besar <= 0 || Number.isNaN(qty_kecil) || qty_kecil <= 0) {
        return res.status(400).json({ error: `Kuantitas pada baris ${i + 1} harus lebih dari 0.` });
      }
      if (Number.isNaN(harga_beli_unit) || harga_beli_unit < 0) {
        return res.status(400).json({ error: `Harga beli pada baris ${i + 1} tidak valid.` });
      }
      if (!kode_batch || !tanggal_kedaluwarsa) {
        return res.status(400).json({ error: `Kode batch dan tanggal kedaluwarsa pada baris ${i + 1} wajib diisi.` });
      }

      tvp.rows.add(
        i + 1,
        id_produk,
        satuan_besar,
        qty_besar,
        qty_kecil,
        harga_beli_unit,
        kode_batch,
        new Date(`${tanggal_kedaluwarsa}T00:00:00`)
      );
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id_supplier', sql.Int, id_supplier)
      .input('id_pengguna', sql.Int, id_pengguna)
      .input('tanggal_pembelian', sql.Date, new Date(`${tanggal_pembelian}T00:00:00`))
      .input('data', tvp)
      .execute('dbo.sp_catat_pembelian');

    return res.status(201).json(result.recordset[0] || { message: 'Pembelian berhasil dicatat.' });
  } catch (err) {
    return handleSqlError(res, err, 'Gagal mencatat transaksi pembelian.');
  }
});

module.exports = router;
