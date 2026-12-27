const express = require('express');
const bcrypt = require('bcryptjs');
const { sql, getPool, handleSqlError } = require('../config/db');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

// =====================================================================
// KATEGORI PRODUK (ADMIN, GUDANG)
// =====================================================================
router.get('/kategori', requireRole('ADMIN', 'GUDANG'), async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT id_kategori, nama_kategori, deskripsi
      FROM dbo.kategori_produk
      ORDER BY id_kategori ASC
    `);
    return res.json(result.recordset);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat kategori produk.');
  }
});

router.post('/kategori', requireRole('ADMIN', 'GUDANG'), async (req, res) => {
  try {
    const nama_kategori = String(req.body.nama_kategori || '').trim().toUpperCase();
    const deskripsi = req.body.deskripsi ? String(req.body.deskripsi).trim() : null;

    if (!['BUAH', 'SAYUR'].includes(nama_kategori)) {
      return res.status(400).json({ error: 'Nama kategori harus BUAH atau SAYUR.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('nama_kategori', sql.VarChar(30), nama_kategori)
      .input('deskripsi', sql.NVarChar(sql.MAX), deskripsi)
      .query(`
        INSERT INTO dbo.kategori_produk (nama_kategori, deskripsi)
        OUTPUT inserted.id_kategori, inserted.nama_kategori, inserted.deskripsi
        VALUES (@nama_kategori, @deskripsi)
      `);

    return res.status(201).json(result.recordset[0]);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal menambahkan kategori produk.');
  }
});

router.put('/kategori/:id', requireRole('ADMIN', 'GUDANG'), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const nama_kategori = String(req.body.nama_kategori || '').trim().toUpperCase();
    const deskripsi = req.body.deskripsi ? String(req.body.deskripsi).trim() : null;

    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID kategori tidak valid.' });
    }
    if (!['BUAH', 'SAYUR'].includes(nama_kategori)) {
      return res.status(400).json({ error: 'Nama kategori harus BUAH atau SAYUR.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .input('nama_kategori', sql.VarChar(30), nama_kategori)
      .input('deskripsi', sql.NVarChar(sql.MAX), deskripsi)
      .query(`
        UPDATE dbo.kategori_produk
        SET nama_kategori = @nama_kategori, deskripsi = @deskripsi
        OUTPUT inserted.id_kategori, inserted.nama_kategori, inserted.deskripsi
        WHERE id_kategori = @id
      `);

    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'Kategori tidak ditemukan.' });
    }
    return res.json(result.recordset[0]);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memperbarui kategori produk.');
  }
});

router.delete('/kategori/:id', requireRole('ADMIN', 'GUDANG'), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID kategori tidak valid.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .query('DELETE FROM dbo.kategori_produk WHERE id_kategori = @id');

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ error: 'Kategori tidak ditemukan.' });
    }
    return res.json({ message: 'Kategori berhasil dihapus.' });
  } catch (err) {
    return handleSqlError(res, err, 'Gagal menghapus kategori produk.');
  }
});

// =====================================================================
// PRODUK (ADMIN, GUDANG)
// =====================================================================
router.get('/produk', requireRole('ADMIN', 'GUDANG'), async (req, res) => {
  try {
    const search = req.query.search ? String(req.query.search).trim() : '';
    const kategori = req.query.kategori ? String(req.query.kategori).trim().toUpperCase() : '';
    const bentuk = req.query.bentuk ? String(req.query.bentuk).trim().toUpperCase() : '';

    const pool = await getPool();
    const request = pool.request();
    let where = 'WHERE 1=1';

    if (search) {
      request.input('search', sql.VarChar(120), `%${search}%`);
      where += ' AND p.nama_produk LIKE @search';
    }
    if (kategori) {
      request.input('kategori', sql.VarChar(30), kategori);
      where += ' AND k.nama_kategori = @kategori';
    }
    if (bentuk) {
      request.input('bentuk', sql.VarChar(20), bentuk);
      where += ' AND p.bentuk_produk = @bentuk';
    }

    const result = await request.query(`
      SELECT
        p.id_produk,
        p.id_kategori,
        k.nama_kategori,
        p.nama_produk,
        p.bentuk_produk,
        p.satuan_dasar,
        p.harga_eceran,
        p.harga_grosir,
        p.min_qty_grosir
      FROM dbo.produk p
      INNER JOIN dbo.kategori_produk k ON p.id_kategori = k.id_kategori
      ${where}
      ORDER BY p.id_produk ASC
    `);
    return res.json(result.recordset);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat data produk.');
  }
});

router.post('/produk', requireRole('ADMIN', 'GUDANG'), async (req, res) => {
  try {
    const id_kategori = parseInt(req.body.id_kategori, 10);
    const nama_produk = String(req.body.nama_produk || '').trim();
    const bentuk_produk = String(req.body.bentuk_produk || '').trim().toUpperCase();
    const satuan_dasar = String(req.body.satuan_dasar || '').trim().toUpperCase();
    const harga_eceran = Number(req.body.harga_eceran);
    const harga_grosir = Number(req.body.harga_grosir);
    const min_qty_grosir = Number(req.body.min_qty_grosir ?? 1);

    if (!Number.isInteger(id_kategori) || !nama_produk) {
      return res.status(400).json({ error: 'Kategori dan nama produk wajib diisi.' });
    }
    if (!['SEGAR', 'KUPAS', 'PARCEL'].includes(bentuk_produk)) {
      return res.status(400).json({ error: 'Bentuk produk harus SEGAR, KUPAS, atau PARCEL.' });
    }
    if (!['KG', 'BUAH', 'IKAT', 'PACK'].includes(satuan_dasar)) {
      return res.status(400).json({ error: 'Satuan dasar harus KG, BUAH, IKAT, atau PACK.' });
    }
    if (Number.isNaN(harga_eceran) || harga_eceran < 0 || Number.isNaN(harga_grosir) || harga_grosir < 0) {
      return res.status(400).json({ error: 'Harga eceran dan grosir harus bernilai valid.' });
    }
    if (Number.isNaN(min_qty_grosir) || min_qty_grosir <= 0) {
      return res.status(400).json({ error: 'Minimal kuantitas grosir harus lebih dari 0.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id_kategori', sql.Int, id_kategori)
      .input('nama_produk', sql.VarChar(100), nama_produk)
      .input('bentuk_produk', sql.VarChar(20), bentuk_produk)
      .input('satuan_dasar', sql.VarChar(20), satuan_dasar)
      .input('harga_eceran', sql.Decimal(12, 2), harga_eceran)
      .input('harga_grosir', sql.Decimal(12, 2), harga_grosir)
      .input('min_qty_grosir', sql.Decimal(10, 2), min_qty_grosir)
      .query(`
        INSERT INTO dbo.produk
          (id_kategori, nama_produk, bentuk_produk, satuan_dasar, harga_eceran, harga_grosir, min_qty_grosir)
        OUTPUT inserted.*
        VALUES
          (@id_kategori, @nama_produk, @bentuk_produk, @satuan_dasar, @harga_eceran, @harga_grosir, @min_qty_grosir)
      `);

    return res.status(201).json(result.recordset[0]);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal menambahkan produk.');
  }
});

router.put('/produk/:id', requireRole('ADMIN', 'GUDANG'), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const id_kategori = parseInt(req.body.id_kategori, 10);
    const nama_produk = String(req.body.nama_produk || '').trim();
    const bentuk_produk = String(req.body.bentuk_produk || '').trim().toUpperCase();
    const satuan_dasar = String(req.body.satuan_dasar || '').trim().toUpperCase();
    const harga_eceran = Number(req.body.harga_eceran);
    const harga_grosir = Number(req.body.harga_grosir);
    const min_qty_grosir = Number(req.body.min_qty_grosir ?? 1);

    if (!Number.isInteger(id) || !Number.isInteger(id_kategori) || !nama_produk) {
      return res.status(400).json({ error: 'Data produk tidak lengkap atau tidak valid.' });
    }
    if (!['SEGAR', 'KUPAS', 'PARCEL'].includes(bentuk_produk)) {
      return res.status(400).json({ error: 'Bentuk produk tidak valid.' });
    }
    if (!['KG', 'BUAH', 'IKAT', 'PACK'].includes(satuan_dasar)) {
      return res.status(400).json({ error: 'Satuan dasar tidak valid.' });
    }
    if (Number.isNaN(harga_eceran) || harga_eceran < 0 || Number.isNaN(harga_grosir) || harga_grosir < 0) {
      return res.status(400).json({ error: 'Harga harus berupa angka >= 0.' });
    }
    if (Number.isNaN(min_qty_grosir) || min_qty_grosir <= 0) {
      return res.status(400).json({ error: 'Min. qty grosir harus > 0.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .input('id_kategori', sql.Int, id_kategori)
      .input('nama_produk', sql.VarChar(100), nama_produk)
      .input('bentuk_produk', sql.VarChar(20), bentuk_produk)
      .input('satuan_dasar', sql.VarChar(20), satuan_dasar)
      .input('harga_eceran', sql.Decimal(12, 2), harga_eceran)
      .input('harga_grosir', sql.Decimal(12, 2), harga_grosir)
      .input('min_qty_grosir', sql.Decimal(10, 2), min_qty_grosir)
      .query(`
        UPDATE dbo.produk
        SET id_kategori = @id_kategori,
            nama_produk = @nama_produk,
            bentuk_produk = @bentuk_produk,
            satuan_dasar = @satuan_dasar,
            harga_eceran = @harga_eceran,
            harga_grosir = @harga_grosir,
            min_qty_grosir = @min_qty_grosir
        OUTPUT inserted.*
        WHERE id_produk = @id
      `);

    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'Produk tidak ditemukan.' });
    }
    return res.json(result.recordset[0]);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memperbarui produk.');
  }
});

router.delete('/produk/:id', requireRole('ADMIN', 'GUDANG'), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID produk tidak valid.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .query('DELETE FROM dbo.produk WHERE id_produk = @id');

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ error: 'Produk tidak ditemukan.' });
    }
    return res.json({ message: 'Produk berhasil dihapus.' });
  } catch (err) {
    return handleSqlError(res, err, 'Gagal menghapus produk.');
  }
});

// =====================================================================
// SUPPLIER (ADMIN, GUDANG)
// =====================================================================
router.get('/supplier', requireRole('ADMIN', 'GUDANG'), async (req, res) => {
  try {
    const search = req.query.search ? String(req.query.search).trim() : '';
    const pool = await getPool();
    const request = pool.request();
    let where = '';
    if (search) {
      request.input('search', sql.VarChar(120), `%${search}%`);
      where = 'WHERE nama_supplier LIKE @search OR no_telepon LIKE @search';
    }
    const result = await request.query(`
      SELECT id_supplier, nama_supplier, no_telepon, alamat
      FROM dbo.supplier
      ${where}
      ORDER BY id_supplier ASC
    `);
    return res.json(result.recordset);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat data supplier.');
  }
});

router.post('/supplier', requireRole('ADMIN', 'GUDANG'), async (req, res) => {
  try {
    const nama_supplier = String(req.body.nama_supplier || '').trim();
    const no_telepon = req.body.no_telepon ? String(req.body.no_telepon).trim() : null;
    const alamat = req.body.alamat ? String(req.body.alamat).trim() : null;

    if (!nama_supplier) {
      return res.status(400).json({ error: 'Nama supplier wajib diisi.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('nama_supplier', sql.VarChar(100), nama_supplier)
      .input('no_telepon', sql.VarChar(20), no_telepon)
      .input('alamat', sql.NVarChar(sql.MAX), alamat)
      .query(`
        INSERT INTO dbo.supplier (nama_supplier, no_telepon, alamat)
        OUTPUT inserted.*
        VALUES (@nama_supplier, @no_telepon, @alamat)
      `);
    return res.status(201).json(result.recordset[0]);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal menambahkan supplier.');
  }
});

router.put('/supplier/:id', requireRole('ADMIN', 'GUDANG'), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const nama_supplier = String(req.body.nama_supplier || '').trim();
    const no_telepon = req.body.no_telepon ? String(req.body.no_telepon).trim() : null;
    const alamat = req.body.alamat ? String(req.body.alamat).trim() : null;

    if (!Number.isInteger(id) || !nama_supplier) {
      return res.status(400).json({ error: 'ID dan nama supplier wajib valid.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .input('nama_supplier', sql.VarChar(100), nama_supplier)
      .input('no_telepon', sql.VarChar(20), no_telepon)
      .input('alamat', sql.NVarChar(sql.MAX), alamat)
      .query(`
        UPDATE dbo.supplier
        SET nama_supplier = @nama_supplier, no_telepon = @no_telepon, alamat = @alamat
        OUTPUT inserted.*
        WHERE id_supplier = @id
      `);

    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'Supplier tidak ditemukan.' });
    }
    return res.json(result.recordset[0]);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memperbarui supplier.');
  }
});

router.delete('/supplier/:id', requireRole('ADMIN', 'GUDANG'), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID supplier tidak valid.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .query('DELETE FROM dbo.supplier WHERE id_supplier = @id');

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ error: 'Supplier tidak ditemukan.' });
    }
    return res.json({ message: 'Supplier berhasil dihapus.' });
  } catch (err) {
    return handleSqlError(res, err, 'Gagal menghapus supplier.');
  }
});

// =====================================================================
// PELANGGAN (ADMIN, GUDANG)
// =====================================================================
router.get('/pelanggan', requireRole('ADMIN', 'GUDANG'), async (req, res) => {
  try {
    const search = req.query.search ? String(req.query.search).trim() : '';
    const pool = await getPool();
    const request = pool.request();
    let where = '';
    if (search) {
      request.input('search', sql.VarChar(120), `%${search}%`);
      where = 'WHERE nama_pelanggan LIKE @search OR no_telepon LIKE @search';
    }
    const result = await request.query(`
      SELECT id_pelanggan, nama_pelanggan, no_telepon, alamat
      FROM dbo.pelanggan
      ${where}
      ORDER BY id_pelanggan ASC
    `);
    return res.json(result.recordset);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat data pelanggan.');
  }
});

router.post('/pelanggan', requireRole('ADMIN', 'GUDANG'), async (req, res) => {
  try {
    const nama_pelanggan = String(req.body.nama_pelanggan || '').trim();
    const no_telepon = req.body.no_telepon ? String(req.body.no_telepon).trim() : null;
    const alamat = req.body.alamat ? String(req.body.alamat).trim() : null;

    if (!nama_pelanggan) {
      return res.status(400).json({ error: 'Nama pelanggan wajib diisi.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('nama_pelanggan', sql.VarChar(100), nama_pelanggan)
      .input('no_telepon', sql.VarChar(20), no_telepon)
      .input('alamat', sql.NVarChar(sql.MAX), alamat)
      .query(`
        INSERT INTO dbo.pelanggan (nama_pelanggan, no_telepon, alamat)
        OUTPUT inserted.*
        VALUES (@nama_pelanggan, @no_telepon, @alamat)
      `);
    return res.status(201).json(result.recordset[0]);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal menambahkan pelanggan.');
  }
});

router.put('/pelanggan/:id', requireRole('ADMIN', 'GUDANG'), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const nama_pelanggan = String(req.body.nama_pelanggan || '').trim();
    const no_telepon = req.body.no_telepon ? String(req.body.no_telepon).trim() : null;
    const alamat = req.body.alamat ? String(req.body.alamat).trim() : null;

    if (!Number.isInteger(id) || !nama_pelanggan) {
      return res.status(400).json({ error: 'ID dan nama pelanggan wajib valid.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .input('nama_pelanggan', sql.VarChar(100), nama_pelanggan)
      .input('no_telepon', sql.VarChar(20), no_telepon)
      .input('alamat', sql.NVarChar(sql.MAX), alamat)
      .query(`
        UPDATE dbo.pelanggan
        SET nama_pelanggan = @nama_pelanggan, no_telepon = @no_telepon, alamat = @alamat
        OUTPUT inserted.*
        WHERE id_pelanggan = @id
      `);

    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    }
    return res.json(result.recordset[0]);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memperbarui pelanggan.');
  }
});

router.delete('/pelanggan/:id', requireRole('ADMIN', 'GUDANG'), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID pelanggan tidak valid.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .query('DELETE FROM dbo.pelanggan WHERE id_pelanggan = @id');

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    }
    return res.json({ message: 'Pelanggan berhasil dihapus.' });
  } catch (err) {
    return handleSqlError(res, err, 'Gagal menghapus pelanggan.');
  }
});

// =====================================================================
// PENGGUNA (KHUSUS ADMIN)
// =====================================================================
router.get('/pengguna', requireRole('ADMIN'), async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT id_pengguna, nama_pengguna, username, role
      FROM dbo.pengguna
      ORDER BY id_pengguna ASC
    `);
    return res.json(result.recordset);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memuat data pengguna.');
  }
});

router.post('/pengguna', requireRole('ADMIN'), async (req, res) => {
  try {
    const nama_pengguna = String(req.body.nama_pengguna || '').trim();
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');
    const role = String(req.body.role || '').trim().toUpperCase();

    if (!nama_pengguna || !username || !password) {
      return res.status(400).json({ error: 'Nama pengguna, username, dan password wajib diisi.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password minimal 6 karakter.' });
    }
    if (!['ADMIN', 'GUDANG', 'KASIR'].includes(role)) {
      return res.status(400).json({ error: 'Role harus ADMIN, GUDANG, atau KASIR.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const pool = await getPool();
    const result = await pool
      .request()
      .input('nama_pengguna', sql.VarChar(100), nama_pengguna)
      .input('username', sql.VarChar(50), username)
      .input('password', sql.VarChar(255), hashedPassword)
      .input('role', sql.VarChar(20), role)
      .query(`
        INSERT INTO dbo.pengguna (nama_pengguna, username, password, role)
        OUTPUT inserted.id_pengguna, inserted.nama_pengguna, inserted.username, inserted.role
        VALUES (@nama_pengguna, @username, @password, @role)
      `);

    return res.status(201).json(result.recordset[0]);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal menambahkan pengguna.');
  }
});

router.put('/pengguna/:id', requireRole('ADMIN'), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const nama_pengguna = String(req.body.nama_pengguna || '').trim();
    const username = String(req.body.username || '').trim();
    const password = req.body.password ? String(req.body.password) : '';
    const role = String(req.body.role || '').trim().toUpperCase();

    if (!Number.isInteger(id) || !nama_pengguna || !username) {
      return res.status(400).json({ error: 'Data pengguna tidak valid.' });
    }
    if (!['ADMIN', 'GUDANG', 'KASIR'].includes(role)) {
      return res.status(400).json({ error: 'Role harus ADMIN, GUDANG, atau KASIR.' });
    }
    if (password && password.length < 6) {
      return res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
    }

    const pool = await getPool();
    const request = pool
      .request()
      .input('id', sql.Int, id)
      .input('nama_pengguna', sql.VarChar(100), nama_pengguna)
      .input('username', sql.VarChar(50), username)
      .input('role', sql.VarChar(20), role);

    let query;
    if (password) {
      const hashedPassword = await bcrypt.hash(password, 10);
      request.input('password', sql.VarChar(255), hashedPassword);
      query = `
        UPDATE dbo.pengguna
        SET nama_pengguna = @nama_pengguna, username = @username, password = @password, role = @role
        OUTPUT inserted.id_pengguna, inserted.nama_pengguna, inserted.username, inserted.role
        WHERE id_pengguna = @id
      `;
    } else {
      query = `
        UPDATE dbo.pengguna
        SET nama_pengguna = @nama_pengguna, username = @username, role = @role
        OUTPUT inserted.id_pengguna, inserted.nama_pengguna, inserted.username, inserted.role
        WHERE id_pengguna = @id
      `;
    }

    const result = await request.query(query);
    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
    }
    return res.json(result.recordset[0]);
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memperbarui pengguna.');
  }
});

router.delete('/pengguna/:id', requireRole('ADMIN'), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID pengguna tidak valid.' });
    }
    if (req.session.user.id_pengguna === id) {
      return res.status(400).json({ error: 'Tidak dapat menghapus akun yang sedang login.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.Int, id)
      .query('DELETE FROM dbo.pengguna WHERE id_pengguna = @id');

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
    }
    return res.json({ message: 'Pengguna berhasil dihapus.' });
  } catch (err) {
    return handleSqlError(res, err, 'Gagal menghapus pengguna.');
  }
});

module.exports = router;
