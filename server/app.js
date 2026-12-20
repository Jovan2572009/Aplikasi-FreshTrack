require('dotenv').config();

const path = require('path');
const express = require('express');
const session = require('express-session');

const { getPool } = require('./config/db');
const { requirePageAuth } = require('./middleware/auth');

const authRoutes = require('./routes/auth');
const dashboardRoutes = require('./routes/dashboard');
const masterRoutes = require('./routes/master');
const pembelianRoutes = require('./routes/pembelian');
const inventarisRoutes = require('./routes/inventaris');
const parcelRoutes = require('./routes/parcel');
const diskonRoutes = require('./routes/diskon');
const penjualanRoutes = require('./routes/penjualan');
const pemusnahanRoutes = require('./routes/pemusnahan');
const laporanRoutes = require('./routes/laporan');

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);
const ROOT_DIR = path.join(__dirname, '..');

// Middleware parsing JSON & form
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Konfigurasi session (cookie HTTP-only)
app.use(
  session({
    name: 'freshtrack.sid',
    secret: process.env.SESSION_SECRET || 'freshtrack-dev-secret-change-in-production',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: false, // Ubah ke true jika sudah memakai HTTPS
      maxAge: 1000 * 60 * 60 * 8, // 8 jam
    },
  })
);

// Endpoint cek kesehatan server & koneksi database
app.get('/api/health', async (req, res) => {
  try {
    const pool = await getPool();
    await pool.request().query('SELECT 1 AS ok');
    return res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    return res.status(503).json({
      status: 'error',
      database: 'disconnected',
      message: err.message,
    });
  }
});

// REST API Routes
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/master', masterRoutes);
app.use('/api/pembelian', pembelianRoutes);
app.use('/api/inventaris', inventarisRoutes);
app.use('/api/parcel', parcelRoutes);
app.use('/api/diskon', diskonRoutes);
app.use('/api/penjualan', penjualanRoutes);
app.use('/api/pemusnahan', pemusnahanRoutes);
app.use('/api/laporan', laporanRoutes);

// Proteksi halaman HTML berdasarkan login & role (file UI asli di folder root)
app.get('/', (req, res) => {
  if (req.session && req.session.user) {
    return res.redirect('/dashboard.html');
  }
  return res.redirect('/login.html');
});

app.get('/login.html', (req, res) => {
  res.sendFile(path.join(ROOT_DIR, 'login.html'));
});

app.get('/style.css', (req, res) => {
  res.sendFile(path.join(ROOT_DIR, 'style.css'));
});

app.get('/dashboard.html', requirePageAuth(['ADMIN', 'GUDANG', 'KASIR']), (req, res) => {
  res.sendFile(path.join(ROOT_DIR, 'dashboard.html'));
});

app.get('/data-master.html', requirePageAuth(['ADMIN', 'GUDANG']), (req, res) => {
  res.sendFile(path.join(ROOT_DIR, 'data-master.html'));
});

app.get('/operasional-gudang.html', requirePageAuth(['ADMIN', 'GUDANG']), (req, res) => {
  res.sendFile(path.join(ROOT_DIR, 'operasional-gudang.html'));
});

app.get('/kasir-penjualan.html', requirePageAuth(['ADMIN', 'KASIR']), (req, res) => {
  res.sendFile(path.join(ROOT_DIR, 'kasir-penjualan.html'));
});

app.get('/laporan.html', requirePageAuth(['ADMIN', 'GUDANG', 'KASIR']), (req, res) => {
  res.sendFile(path.join(ROOT_DIR, 'laporan.html'));
});

// Hanya expose folder /js untuk client scripts (server/, database/, .env tetap tertutup)
app.use('/js', express.static(path.join(ROOT_DIR, 'js')));

// Fallback 404 untuk endpoint /api/*
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('[SERVER ERROR]', err);
  res.status(500).json({ error: 'Terjadi kesalahan internal pada server.' });
});

app.listen(PORT, async () => {
  console.log(`FreshTrack berjalan di http://localhost:${PORT}`);
  try {
    await getPool();
    console.log('Koneksi Microsoft SQL Server berhasil.');
  } catch (err) {
    console.warn('Peringatan: Belum terhubung ke SQL Server ->', err.message);
    console.warn('Pastikan file .env sudah diisi dan database FreshTrackDB sudah dibuat.');
  }
});
