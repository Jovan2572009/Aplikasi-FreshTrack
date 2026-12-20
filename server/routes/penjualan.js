const express = require('express');
const { sql, getPool, handleSqlError } = require('../config/db');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

// Penjualan hanya untuk ADMIN dan KASIR
router.use(requireRole('ADMIN', 'KASIR'));

// GET /api/penjualan/options — Pelanggan & batch AKTIF yang layak jual (beserta diskon berlaku)
router.get('/options', async (req, res) => {
  try {
    const tanggal = req.query.tanggal ? String(req.query.tanggal).trim() : null;
    const pool = await getPool();

    const batchReq = pool.request();
    if (tanggal) {
      batchReq.input('tanggal', sql.Date, new Date(`${tanggal}T00:00:00`));
    } else {
      batchReq.input('tanggal', sql.Date, null);
    }

    const [pelangganResult, batchResult] = await Promise.all([
      pool.request().query(`
        SELECT id_pelanggan, nama_pelanggan
        FROM dbo.pelanggan
        ORDER BY nama_pelanggan ASC
      `),
      batchReq.query(`
        DECLARE @tgl DATE = ISNULL(@tanggal, CAST(GETDATE() AS DATE));
        SELECT
          bs.id_batch,
          bs.kode_batch,
          p.id_produk,
          p.nama_produk,
          p.bentuk_produk,
          p.satuan_dasar,
          p.harga_eceran,
          p.harga_grosir,
          p.min_qty_grosir,
          bs.tanggal_kedaluwarsa,
          bs.sisa_stok,
          ISNULL(ad.persen_diskon, 0) AS persen_diskon,
          ad.nama_diskon
        FROM dbo.batch_stok bs
        INNER JOIN dbo.produk p ON bs.id_produk = p.id_produk
        LEFT JOIN dbo.aturan_diskon ad
          ON bs.id_batch = ad.id_batch
          AND @tgl BETWEEN ad.tanggal_mulai AND ad.tanggal_selesai
        WHERE bs.status_batch = 'AKTIF'
          AND bs.sisa_stok > 0
          AND bs.tanggal_kedaluwarsa >= @tgl
        ORDER BY bs.tanggal_kedaluwarsa ASC, p.nama_produk ASC
      `),
    ]);

    return res.json({
      pelanggan: pelangganResult.recordset,
      batches: batchResult.recordset,
    });
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat opsi transaksi penjualan.');
  }
});

// GET /api/penjualan — Riwayat transaksi penjualan
router.get('/', async (req, res) => {
  try {
    const search = req.query.search ? String(req.query.search).trim() : '';
    const tanggal = req.query.tanggal ? String(req.query.tanggal).trim() : '';
    const metode = req.query.metode ? String(req.query.metode).trim().toUpperCase() : '';

    const pool = await getPool();
    const request = pool.request();
    let where = 'WHERE 1=1';

    if (search) {
      request.input('search', sql.VarChar(120), `%${search}%`);
      where += ' AND (CAST(pj.id_penjualan AS VARCHAR(20)) LIKE @search OR ISNULL(pl.nama_pelanggan, \'Umum\') LIKE @search OR pg.nama_pengguna LIKE @search)';
    }
    if (tanggal) {
      request.input('tanggal', sql.Date, new Date(`${tanggal}T00:00:00`));
      where += ' AND CAST(pj.tanggal_penjualan AS DATE) = @tanggal';
    }
    if (metode) {
      request.input('metode', sql.VarChar(20), metode);
      where += ' AND pj.metode_pembayaran = @metode';
    }

    const result = await request.query(`
      SELECT
        pj.id_penjualan,
        pj.tanggal_penjualan,
        pj.metode_pembayaran,
        pj.total_penjualan,
        pj.total_bayar,
        pj.kembalian,
        pg.nama_pengguna,
        ISNULL(pl.nama_pelanggan, 'Umum / Non-Member') AS nama_pelanggan
      FROM dbo.penjualan pj
      INNER JOIN dbo.pengguna pg ON pj.id_pengguna = pg.id_pengguna
      LEFT JOIN dbo.pelanggan pl ON pj.id_pelanggan = pl.id_pelanggan
      ${where}
      ORDER BY pj.tanggal_penjualan DESC, pj.id_penjualan DESC
    `);

    return res.json(result.recordset);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat riwayat penjualan.');
  }
});

// GET /api/penjualan/:id — Rincian penjualan dari vw_riwayat_penjualan
router.get('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID penjualan tidak valid.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .query(`
        SELECT
          v.*,
          p.satuan_dasar,
          dbo.fn_hitung_subtotal_penjualan(v.kuantitas, v.harga_satuan, v.nominal_diskon) AS subtotal
        FROM dbo.vw_riwayat_penjualan v
        INNER JOIN dbo.batch_stok bs ON v.id_batch = bs.id_batch
        INNER JOIN dbo.produk p ON bs.id_produk = p.id_produk
        WHERE v.id_penjualan = @id
        ORDER BY v.id_detail_penjualan ASC
      `);

    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'Transaksi penjualan tidak ditemukan.' });
    }

    const first = result.recordset[0];
    return res.json({
      header: {
        id_penjualan: first.id_penjualan,
        tanggal_penjualan: first.tanggal_penjualan,
        metode_pembayaran: first.metode_pembayaran,
        nama_pengguna: first.nama_pengguna,
        nama_pelanggan: first.nama_pelanggan || 'Umum / Non-Member',
        total_penjualan: first.total_penjualan,
        total_bayar: first.total_bayar,
        kembalian: first.kembalian,
      },
      items: result.recordset,
    });
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat rincian penjualan.');
  }
});

// POST /api/penjualan — Memanggil Stored Procedure dbo.sp_proses_penjualan dengan TVP
router.post('/', async (req, res) => {
  try {
    const id_pengguna = req.session.user.id_pengguna;
    const rawPelanggan = req.body.id_pelanggan;
    const id_pelanggan = rawPelanggan ? parseInt(rawPelanggan, 10) : null;
    const tanggal_penjualan = String(req.body.tanggal_penjualan || '').trim();
    const metode_pembayaran = String(req.body.metode_pembayaran || '').trim().toUpperCase();
    const total_bayar = Number(req.body.total_bayar);
    const items = Array.isArray(req.body.items) ? req.body.items : [];

    if (!tanggal_penjualan) {
      return res.status(400).json({ error: 'Tanggal penjualan wajib diisi.' });
    }
    if (!['TUNAI', 'QRIS', 'TRANSFER', 'DEBIT'].includes(metode_pembayaran)) {
      return res.status(400).json({ error: 'Metode pembayaran tidak valid.' });
    }
    if (Number.isNaN(total_bayar) || total_bayar < 0) {
      return res.status(400).json({ error: 'Jumlah pembayaran tidak valid.' });
    }
    if (rawPelanggan && !Number.isInteger(id_pelanggan)) {
      return res.status(400).json({ error: 'Pelanggan tidak valid.' });
    }
    if (items.length === 0) {
      return res.status(400).json({ error: 'Minimal harus ada 1 item penjualan.' });
    }

    const tvp = new sql.Table('dbo.DataPenjualan');
    tvp.columns.add('nomor_detail', sql.Int);
    tvp.columns.add('id_batch', sql.Int);
    tvp.columns.add('metode_penjualan', sql.VarChar(20));
    tvp.columns.add('kuantitas', sql.Decimal(10, 2));

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      const id_batch = parseInt(item.id_batch, 10);
      const metode_penjualan = String(item.metode_penjualan || '').trim().toUpperCase();
      const kuantitas = Number(item.kuantitas);

      if (!Number.isInteger(id_batch)) {
        return res.status(400).json({ error: `Batch pada baris ${i + 1} wajib dipilih.` });
      }
      if (!['ECERAN', 'GROSIR'].includes(metode_penjualan)) {
        return res.status(400).json({ error: `Metode penjualan pada baris ${i + 1} harus ECERAN atau GROSIR.` });
      }
      if (Number.isNaN(kuantitas) || kuantitas <= 0) {
        return res.status(400).json({ error: `Kuantitas pada baris ${i + 1} harus lebih dari 0.` });
      }

      tvp.rows.add(i + 1, id_batch, metode_penjualan, kuantitas);
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id_pengguna', sql.Int, id_pengguna)
      .input('id_pelanggan', sql.Int, id_pelanggan)
      .input('tanggal_penjualan', sql.Date, new Date(`${tanggal_penjualan}T00:00:00`))
      .input('metode_pembayaran', sql.VarChar(20), metode_pembayaran)
      .input('total_bayar', sql.Decimal(12, 2), total_bayar)
      .input('data', tvp)
      .execute('dbo.sp_proses_penjualan');

    return res.status(201).json(result.recordset[0] || { message: 'Penjualan berhasil dicatat.' });
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memproses transaksi penjualan.');
  }
});

module.exports = router;
