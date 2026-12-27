const express = require('express');
const bcrypt = require('bcryptjs');
const { sql, getPool, handleSqlError } = require('../config/db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');

    if (!username || !password) {
      return res.status(400).json({ error: 'Username dan password wajib diisi.' });
    }

    const pool = await getPool();
    const result = await pool
      .request()
      .input('username', sql.VarChar(50), username)
      .query(`
        SELECT id_pengguna, nama_pengguna, username, password, role
        FROM dbo.pengguna
        WHERE username = @username
      `);

    if (result.recordset.length === 0) {
      return res.status(401).json({ error: 'Username atau password salah.' });
    }

    const user = result.recordset[0];
    const isValid = await bcrypt.compare(password, user.password);

    if (!isValid) {
      return res.status(401).json({ error: 'Username atau password salah.' });
    }

    req.session.user = {
      id_pengguna: user.id_pengguna,
      nama_pengguna: user.nama_pengguna,
      username: user.username,
      role: user.role,
    };

    return res.json({
      message: 'Login berhasil.',
      user: req.session.user,
    });
  } catch (err) {
    return handleSqlError(res, err, 'Gagal memproses login.');
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: 'Gagal logout.' });
    }
    res.clearCookie('freshtrack.sid');
    return res.json({ message: 'Logout berhasil.' });
  });
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  return res.json({ user: req.session.user });
});

module.exports = router;
