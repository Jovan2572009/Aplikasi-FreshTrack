/**
 * Middleware autentikasi & otorisasi berbasis role (RBAC)
 * Role resmi sesuai database: ADMIN, GUDANG, KASIR
 */

function requireAuth(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({
      error: 'Sesi tidak valid atau telah berakhir. Silakan login terlebih dahulu.',
    });
  }
  return next();
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.session || !req.session.user) {
      return res.status(401).json({
        error: 'Silakan login terlebih dahulu.',
      });
    }
    const userRole = req.session.user.role;
    if (!allowedRoles.includes(userRole)) {
      return res.status(403).json({
        error: `Akses ditolak. Fitur ini hanya untuk role: ${allowedRoles.join(', ')}.`,
      });
    }
    return next();
  };
}

/**
 * Middleware proteksi halaman HTML agar user tidak bisa bypass URL langsung.
 */
function requirePageAuth(allowedRoles = null) {
  return (req, res, next) => {
    if (!req.session || !req.session.user) {
      return res.redirect('/login.html');
    }
    if (allowedRoles && !allowedRoles.includes(req.session.user.role)) {
      return res.redirect('/dashboard.html?error=forbidden');
    }
    return next();
  };
}

module.exports = {
  requireAuth,
  requireRole,
  requirePageAuth,
};
