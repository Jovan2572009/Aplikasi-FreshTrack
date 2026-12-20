const sql = require('mssql');

const dbConfig = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  server: process.env.DB_SERVER || 'localhost',
  database: process.env.DB_NAME || 'FreshTrackDB',
  options: {
    encrypt: String(process.env.DB_ENCRYPT || 'false').toLowerCase() === 'true',
    trustServerCertificate: String(process.env.DB_TRUST_SERVER_CERT || 'true').toLowerCase() === 'true',
    enableArithAbort: true,
  },
  pool: {
    max: 10,
    min: 0,
    idleTimeoutMillis: 30000,
  },
};

if (process.env.DB_INSTANCE && process.env.DB_INSTANCE.trim() !== '') {
  dbConfig.options.instanceName = process.env.DB_INSTANCE.trim();
} else if (process.env.DB_PORT) {
  dbConfig.port = parseInt(process.env.DB_PORT, 10);
}

let poolPromise = null;

async function getPool() {
  if (!poolPromise) {
    poolPromise = sql.connect(dbConfig).catch((err) => {
      poolPromise = null;
      throw err;
    });
  }
  return poolPromise;
}

/**
 * Mengubah error SQL Server menjadi pesan yang lebih ramah untuk pengguna.
 */
function handleSqlError(res, err, fallbackMessage = 'Terjadi kesalahan pada server.') {
  console.error('[SQL ERROR]', err);

  const sqlNumber = err?.number ?? err?.originalError?.info?.number;
  const sqlMessage = err?.originalError?.info?.message || err?.message || fallbackMessage;

  // Custom THROW errors dari Stored Procedure (50001 - 50099)
  if (sqlNumber >= 50000 && sqlNumber < 51000) {
    return res.status(400).json({ error: sqlMessage });
  }

  // Unique constraint / duplicate key
  if (sqlNumber === 2627 || sqlNumber === 2601) {
    return res.status(409).json({
      error: 'Data duplikat ditemukan (username, kode batch, atau aturan diskon batch sudah terdaftar).',
    });
  }

  // Foreign key constraint (mis. hapus data yang masih dipakai)
  if (sqlNumber === 547) {
    return res.status(409).json({
      error: 'Data tidak dapat dihapus atau disimpan karena masih terhubung dengan data lain / melanggar aturan CHECK constraint.',
    });
  }

  // String truncation
  if (sqlNumber === 8152 || sqlNumber === 2628) {
    return res.status(400).json({
      error: 'Panjang teks melebihi batas kolom pada database.',
    });
  }

  return res.status(500).json({ error: fallbackMessage });
}

module.exports = {
  sql,
  getPool,
  handleSqlError,
};
