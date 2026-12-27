/**
 * FreshTrack Shared API & UI Helper
 * Terhubung ke HTML & style.css asli tanpa mengubah desain UI.
 */

(function injectRuntimeStyles() {
  if (document.getElementById('ft-runtime-style')) return;
  const style = document.createElement('style');
  style.id = 'ft-runtime-style';
  style.textContent = `
    .ft-toast-container {
      position: fixed; top: 20px; right: 20px; z-index: 9999;
      display: flex; flex-direction: column; gap: 10px; max-width: 360px;
    }
    .ft-toast {
      padding: 12px 16px; border-radius: 10px; font-size: 13px; font-weight: 500;
      color: #fff; box-shadow: 0 10px 25px rgba(0, 0, 0, 0.18);
    }
    .ft-toast.success { background: #1b5e20; }
    .ft-toast.error { background: #c62828; }
    .ft-toast.warning { background: #ef6c00; }
    .ft-toast.info { background: #0277bd; }
    .ft-error-inline {
      background: #ffebee; color: #c62828; border: 1px solid #ef9a9a;
      padding: 10px 14px; border-radius: 8px; font-size: 13px; margin-bottom: 16px;
    }
    .ft-empty-row {
      text-align: center; padding: 24px 16px; color: #64748b; font-size: 13px;
    }
    .ft-hidden { display: none !important; }
  `;
  document.head.appendChild(style);
})();

const FT = {
  user: null,

  async request(url, options = {}) {
    const config = {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    };

    if (config.body && typeof config.body !== 'string') {
      config.body = JSON.stringify(config.body);
    }

    const res = await fetch(url, config);
    const data = await res.json().catch(() => ({}));

    if (res.status === 401 && !url.includes('/api/auth/login')) {
      window.location.href = '/login.html';
      throw new Error(data.error || 'Sesi berakhir. Silakan login kembali.');
    }

    if (!res.ok) {
      throw new Error(data.error || `Permintaan gagal (HTTP ${res.status}).`);
    }

    return data;
  },

  toast(message, type = 'success') {
    let container = document.getElementById('ft-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'ft-toast-container';
      container.className = 'ft-toast-container';
      document.body.appendChild(container);
    }
    const el = document.createElement('div');
    el.className = `ft-toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3600);
  },

  rupiah(value) {
    const num = Number(value || 0);
    return 'Rp ' + num.toLocaleString('id-ID', { maximumFractionDigits: 0 });
  },

  qty(value, unit = '') {
    const num = Number(value || 0);
    const formatted = Number.isInteger(num) ? num.toString() : num.toFixed(2).replace(/\.?0+$/, '');
    return unit ? `${formatted} ${unit}` : formatted;
  },

  dateInput(value) {
    if (!value) return '';
    return String(value).slice(0, 10);
  },

  today() {
    const d = new Date();
    const tzOffset = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - tzOffset).toISOString().slice(0, 10);
  },

  formatDate(value) {
    if (!value) return '-';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  },

  escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  formatSisaHari(sisaHari) {
    if (sisaHari === null || sisaHari === undefined) return '-';
    const n = Number(sisaHari);
    if (n < 0) return `<strong style="color: var(--danger);">Lewat ${Math.abs(n)} Hari</strong>`;
    if (n === 0) return `<strong style="color: var(--danger);">Hari Ini</strong>`;
    if (n <= 3) return `<strong style="color: var(--accent);">Sisa ${n} Hari</strong>`;
    return `${n} Hari`;
  },

  batchBadge(status, sisaHari = null, sisaStok = null) {
    if (status === 'DIMUSNAHKAN') return '<span class="badge badge-musnah">DIMUSNAHKAN</span>';
    if (status === 'HABIS') return '<span class="badge badge-habis">HABIS</span>';
    if (status === 'KEDALUWARSA' || (sisaHari !== null && Number(sisaHari) < 0 && Number(sisaStok ?? 1) > 0)) {
      return '<span class="badge badge-expired">KEDALUWARSA</span>';
    }
    if (sisaHari !== null && Number(sisaHari) >= 0 && Number(sisaHari) <= 3 && Number(sisaStok ?? 1) > 0) {
      return '<span class="badge badge-warning">MENDEKATI ED</span>';
    }
    return '<span class="badge badge-aktif">AKTIF</span>';
  },

  async initSession() {
    const data = await this.request('/api/auth/me');
    this.user = data.user;

    const roleBadge = document.querySelector('.role-badge');
    const userName = document.querySelector('.user-name');
    if (roleBadge) roleBadge.textContent = `ROLE: ${this.user.role}`;
    if (userName) userName.textContent = this.user.nama_pengguna;

    const logoutBtn = document.querySelector('.btn-logout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        try {
          await this.request('/api/auth/logout', { method: 'POST' });
        } finally {
          window.location.href = '/login.html';
        }
      });
    }

    this.applyRoleSidebar(this.user.role);

    const params = new URLSearchParams(window.location.search);
    if (params.get('error') === 'forbidden') {
      this.toast('Anda tidak memiliki hak akses ke halaman tersebut.', 'warning');
    }

    return this.user;
  },

  applyRoleSidebar(role) {
    const hideLink = (predicate) => {
      document.querySelectorAll('.sidebar-menu a').forEach((a) => {
        if (predicate(a)) a.closest('li')?.classList.add('ft-hidden');
      });
    };
    const hideSection = (text) => {
      document.querySelectorAll('.sidebar-menu li.menu-section').forEach((li) => {
        if (li.textContent.trim().toLowerCase() === text.toLowerCase()) {
          li.classList.add('ft-hidden');
        }
      });
    };

    if (role === 'GUDANG') {
      hideLink((a) => (a.getAttribute('href') || '').includes('pengguna') || (a.getAttribute('onclick') || '').includes('tab-pengguna'));
      hideLink((a) => (a.getAttribute('href') || '').includes('kasir-penjualan.html'));
      hideSection('Kasir & Transaksi');
      document.querySelectorAll('.tab-btn[data-target="tab-pengguna"]').forEach((el) => el.classList.add('ft-hidden'));
    }

    if (role === 'KASIR') {
      hideLink((a) => (a.getAttribute('href') || '').includes('data-master.html'));
      hideLink((a) => (a.getAttribute('href') || '').includes('operasional-gudang.html'));
      hideLink((a) => (a.getAttribute('href') || '').includes('tab-lap-beli'));
      hideLink((a) => (a.getAttribute('href') || '').includes('tab-lap-musnah'));
      hideSection('Data Master');
      hideSection('Operasional Gudang');
      document.querySelectorAll('.tab-btn[data-target="tab-lap-beli"], .tab-btn[data-target="tab-lap-musnah"]').forEach((el) => el.classList.add('ft-hidden'));
    }
  },
};
