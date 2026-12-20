const express = require('express');
const { sql, getPool, handleSqlError } = require('../config/db');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

// GET /api/laporan/stok — ADMIN, GUDANG, KASIR
router.get('/stok', requireRole('ADMIN', 'GUDANG', 'KASIR'), async (req, res) => {
  try {
    const jenis = String(req.query.jenis || 'SEMUA').trim().toUpperCase();
    const kategori = req.query.kategori ? String(req.query.kategori).trim().toUpperCase() : '';
    const search = req.query.search ? String(req.query.search).trim() : '';

    const pool = await getPool();
    const request = pool.request();
    let where = 'WHERE 1=1';

    if (kategori) {
      request.input('kategori', sql.VarChar(30), kategori);
      where += ' AND k.nama_kategori = @kategori';
    }
    if (search) {
      request.input('search', sql.VarChar(120), `%${search}%`);
      where += ' AND (vs.kode_batch LIKE @search OR vs.nama_produk LIKE @search)';
    }
    if (jenis === 'MENDEKATI') {
      where += " AND vs.status_batch = 'AKTIF' AND vs.sisa_stok > 0 AND dbo.fn_sisa_hari_kedaluwarsa(vs.id_batch) BETWEEN 0 AND 3";
    } else if (jenis === 'KEDALUWARSA') {
      where += " AND vs.sisa_stok > 0 AND (vs.status_batch = 'KEDALUWARSA' OR dbo.fn_sisa_hari_kedaluwarsa(vs.id_batch) < 0)";
    }

    const result = await request.query(`
      SELECT
        vs.id_batch,
        vs.kode_batch,
        vs.nama_produk,
        k.nama_kategori,
        vs.bentuk_produk,
        p.satuan_dasar,
        vs.tanggal_masuk,
        vs.tanggal_kedaluwarsa,
        vs.stok_awal,
        vs.sisa_stok,
        dbo.fn_sisa_hari_kedaluwarsa(vs.id_batch) AS sisa_hari,
        vs.status_batch
      FROM dbo.vw_stok_batch vs
      INNER JOIN dbo.produk p ON vs.id_produk = p.id_produk
      INNER JOIN dbo.kategori_produk k ON p.id_kategori = k.id_kategori
      ${where}
      ORDER BY vs.tanggal_kedaluwarsa ASC, vs.id_batch DESC
    `);

    const rows = result.recordset;
    const summary = {
      total_batch: rows.length,
      aktif: rows.filter((r) => r.status_batch === 'AKTIF').length,
      mendekati_ed: rows.filter((r) => r.status_batch === 'AKTIF' && r.sisa_stok > 0 && r.sisa_hari >= 0 && r.sisa_hari <= 3).length,
      kedaluwarsa: rows.filter((r) => r.sisa_stok > 0 && (r.status_batch === 'KEDALUWARSA' || r.sisa_hari < 0)).length,
    };

    return res.json({ summary, rows });
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat laporan stok.');
  }
});

// GET /api/laporan/pembelian — ADMIN, GUDANG
router.get('/pembelian', requireRole('ADMIN', 'GUDANG'), async (req, res) => {
  try {
    const start = req.query.start ? String(req.query.start).trim() : '';
    const end = req.query.end ? String(req.query.end).trim() : '';
    const id_supplier = req.query.id_supplier ? parseInt(req.query.id_supplier, 10) : null;

    const pool = await getPool();
    const request = pool.request();
    let where = 'WHERE 1=1';

    if (start) {
      request.input('start', sql.Date, new Date(`${start}T00:00:00`));
      where += ' AND CAST(pb.tanggal_pembelian AS DATE) >= @start';
    }
    if (end) {
      request.input('end', sql.Date, new Date(`${end}T00:00:00`));
      where += ' AND CAST(pb.tanggal_pembelian AS DATE) <= @end';
    }
    if (Number.isInteger(id_supplier)) {
      request.input('id_supplier', sql.Int, id_supplier);
      where += ' AND pb.id_supplier = @id_supplier';
    }

    const result = await request.query(`
      SELECT
        pb.id_pembelian,
        pb.tanggal_pembelian,
        s.nama_supplier,
        pg.nama_pengguna,
        pb.total_pembelian,
        (
          SELECT COUNT(*)
          FROM dbo.detail_pembelian dp
          WHERE dp.id_pembelian = pb.id_pembelian
        ) AS jumlah_batch,
        (
          SELECT STRING_AGG(pr.nama_produk + ' (' + CAST(dp.qty_kecil AS VARCHAR(20)) + ' ' + pr.satuan_dasar + ')', ', ')
          FROM dbo.detail_pembelian dp
          INNER JOIN dbo.produk pr ON dp.id_produk = pr.id_produk
          WHERE dp.id_pembelian = pb.id_pembelian
        ) AS rincian_produk
      FROM dbo.pembelian pb
      INNER JOIN dbo.supplier s ON pb.id_supplier = s.id_supplier
      INNER JOIN dbo.pengguna pg ON pb.id_pengguna = pg.id_pengguna
      ${where}
      ORDER BY pb.tanggal_pembelian DESC, pb.id_pembelian DESC
    `);

    const rows = result.recordset;
    const summary = {
      total_transaksi: rows.length,
      total_batch: rows.reduce((acc, r) => acc + Number(r.jumlah_batch || 0), 0),
      total_nilai: rows.reduce((acc, r) => acc + Number(r.total_pembelian || 0), 0),
    };

    return res.json({ summary, rows });
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat laporan pembelian.');
  }
});

// GET /api/laporan/penjualan — ADMIN, GUDANG, KASIR
router.get('/penjualan', requireRole('ADMIN', 'GUDANG', 'KASIR'), async (req, res) => {
  try {
    const start = req.query.start ? String(req.query.start).trim() : '';
    const end = req.query.end ? String(req.query.end).trim() : '';
    const metode = req.query.metode ? String(req.query.metode).trim().toUpperCase() : '';

    const pool = await getPool();
    const request = pool.request();
    let where = 'WHERE 1=1';

    if (start) {
      request.input('start', sql.Date, new Date(`${start}T00:00:00`));
      where += ' AND CAST(pj.tanggal_penjualan AS DATE) >= @start';
    }
    if (end) {
      request.input('end', sql.Date, new Date(`${end}T00:00:00`));
      where += ' AND CAST(pj.tanggal_penjualan AS DATE) <= @end';
    }
    if (metode) {
      request.input('metode', sql.VarChar(20), metode);
      where += ' AND pj.metode_pembayaran = @metode';
    }

    const result = await request.query(`
      SELECT
        pj.id_penjualan,
        pj.tanggal_penjualan,
        ISNULL(pl.nama_pelanggan, 'Umum / Non-Member') AS nama_pelanggan,
        pg.nama_pengguna,
        pj.metode_pembayaran,
        pj.total_penjualan,
        ISNULL((SELECT SUM(dp.nominal_diskon) FROM dbo.detail_penjualan dp WHERE dp.id_penjualan = pj.id_penjualan), 0) AS total_diskon
      FROM dbo.penjualan pj
      INNER JOIN dbo.pengguna pg ON pj.id_pengguna = pg.id_pengguna
      LEFT JOIN dbo.pelanggan pl ON pj.id_pelanggan = pl.id_pelanggan
      ${where}
      ORDER BY pj.tanggal_penjualan DESC, pj.id_penjualan DESC
    `);

    const rows = result.recordset;
    const summary = {
      jumlah_transaksi: rows.length,
      total_diskon: rows.reduce((acc, r) => acc + Number(r.total_diskon || 0), 0),
      total_omzet: rows.reduce((acc, r) => acc + Number(r.total_penjualan || 0), 0),
    };

    return res.json({ summary, rows });
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat laporan penjualan.');
  }
});

// GET /api/laporan/pemusnahan — ADMIN, GUDANG
router.get('/pemusnahan', requireRole('ADMIN', 'GUDANG'), async (req, res) => {
  try {
    const start = req.query.start ? String(req.query.start).trim() : '';
    const end = req.query.end ? String(req.query.end).trim() : '';
    const search = req.query.search ? String(req.query.search).trim() : '';

    const pool = await getPool();
    const request = pool.request();
    let where = 'WHERE 1=1';

    if (start) {
      request.input('start', sql.Date, new Date(`${start}T00:00:00`));
      where += ' AND v.tanggal_musnah >= @start';
    }
    if (end) {
      request.input('end', sql.Date, new Date(`${end}T00:00:00`));
      where += ' AND v.tanggal_musnah <= @end';
    }
    if (search) {
      request.input('search', sql.VarChar(120), `%${search}%`);
      where += ' AND (v.kode_batch LIKE @search OR v.nama_produk LIKE @search OR v.alasan LIKE @search)';
    }

    const result = await request.query(`
      SELECT
        v.id_pemusnahan,
        v.tanggal_musnah,
        v.kode_batch,
        v.nama_produk,
        p.satuan_dasar,
        v.jumlah_musnah,
        v.alasan,
        bs.sisa_stok,
        bs.status_batch,
        (v.jumlah_musnah * bs.harga_beli_unit) AS estimasi_kerugian
      FROM dbo.vw_laporan_pemusnahan v
      INNER JOIN dbo.batch_stok bs ON v.id_batch = bs.id_batch
      INNER JOIN dbo.produk p ON v.id_produk = p.id_produk
      ${where}
      ORDER BY v.tanggal_musnah DESC, v.id_pemusnahan DESC
    `);

    const rows = result.recordset;
    const summary = {
      total_kejadian: rows.length,
      estimasi_kerugian: rows.reduce((acc, r) => acc + Number(r.estimasi_kerugian || 0), 0),
    };

    return res.json({ summary, rows });
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat laporan pemusnahan.');
  }
});

module.exports = router;
