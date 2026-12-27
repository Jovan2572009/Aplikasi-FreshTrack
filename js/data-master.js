/**
 * Data Master — terhubung ke API backend tanpa mengubah tampilan HTML asli.
 */
let dmKategori = [];
let dmProduk = [];
let dmSupplier = [];
let dmPelanggan = [];
let dmPengguna = [];
const editIds = {
  kategori: null,
  produk: null,
  supplier: null,
  pelanggan: null,
  pengguna: null,
};

// Override openModal saat dipanggil dari tombol "+ Tambah ..." di header panel
const _origOpenModal = window.openModal;
window.openModal = function (modalId) {
  const key = modalId.replace('modal-', '');
  if (!window._ftEditing && Object.prototype.hasOwnProperty.call(editIds, key)) {
    editIds[key] = null;
    const form = document.querySelector(`#${modalId} form`);
    if (form) form.reset();
    if (key === 'pengguna') {
      const pw = form?.querySelector('[name="password"]');
      if (pw) pw.required = true;
    }
  }
  window._ftEditing = false;
  if (typeof _origOpenModal === 'function') {
    _origOpenModal(modalId);
  } else {
    document.getElementById(modalId)?.classList.add('show');
  }
};

// Override switchTab agar ikut sinkron URL & sidebar active
window.switchTab = function (tabId, event) {
  if (event) event.preventDefault();
  document.querySelectorAll('.tab-btn').forEach((btn) => btn.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));

  document.querySelector(`.tab-btn[data-target="${tabId}"]`)?.classList.add('active');
  document.getElementById(tabId)?.classList.add('active');

  document.querySelectorAll('.sidebar-menu a').forEach((a) => {
    a.classList.remove('active');
    const onclick = a.getAttribute('onclick') || '';
    if (onclick.includes(tabId)) a.classList.add('active');
  });

  window.history.replaceState(null, '', `${window.location.pathname}?tab=${tabId}`);
};

function openEditModal(modalId, fillFn) {
  window._ftEditing = true;
  fillFn();
  window.openModal(modalId);
}

// ==================== KATEGORI ====================
async function loadKategori() {
  dmKategori = await FT.request('/api/master/kategori');
  const tbody = document.querySelector('#tab-kategori tbody');
  tbody.innerHTML = dmKategori.length
    ? dmKategori
        .map(
          (k) => `
      <tr>
        <td>${k.id_kategori}</td>
        <td><strong>${FT.escapeHtml(k.nama_kategori)}</strong></td>
        <td>${FT.escapeHtml(k.deskripsi || '-')}</td>
        <td>
          <div class="action-group">
            <button type="button" class="btn btn-warning btn-sm" onclick="ftEditKategori(${k.id_kategori})">Ubah</button>
            <button type="button" class="btn btn-danger btn-sm" onclick="ftHapusKategori(${k.id_kategori})">Hapus</button>
          </div>
        </td>
      </tr>`
        )
        .join('')
    : '<tr><td colspan="4" class="ft-empty-row">Belum ada kategori produk.</td></tr>';

  const katSelect = document.querySelector('#modal-produk [name="id_kategori"]');
  if (katSelect) {
    katSelect.innerHTML = dmKategori
      .map((k) => `<option value="${k.id_kategori}">${FT.escapeHtml(k.nama_kategori)}</option>`)
      .join('');
  }
}

window.ftEditKategori = function (id) {
  const item = dmKategori.find((x) => x.id_kategori === id);
  if (!item) return;
  openEditModal('modal-kategori', () => {
    editIds.kategori = id;
    const form = document.querySelector('#modal-kategori form');
    form.querySelector('[name="nama_kategori"]').value = item.nama_kategori;
    form.querySelector('[name="deskripsi"]').value = item.deskripsi || '';
  });
};

window.ftHapusKategori = async function (id) {
  if (!confirm('Yakin ingin menghapus kategori ini?')) return;
  try {
    await FT.request(`/api/master/kategori/${id}`, { method: 'DELETE' });
    FT.toast('Kategori berhasil dihapus.');
    await loadKategori();
  } catch (err) {
    FT.toast(err.message, 'error');
  }
};

// ==================== PRODUK ====================
async function loadProduk() {
  const search = document.querySelector('#tab-produk .search-input')?.value.trim() || '';
  const selects = document.querySelectorAll('#tab-produk .filter-select');
  const kategori = selects[0]?.value || '';
  const bentuk = selects[1]?.value || '';

  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (kategori) params.set('kategori', kategori);
  if (bentuk) params.set('bentuk', bentuk);

  dmProduk = await FT.request(`/api/master/produk?${params.toString()}`);
  const tbody = document.querySelector('#tab-produk tbody');
  tbody.innerHTML = dmProduk.length
    ? dmProduk
        .map(
          (p) => `
      <tr>
        <td><strong>${FT.escapeHtml(p.nama_produk)}</strong></td>
        <td>${FT.escapeHtml(p.nama_kategori)}</td>
        <td><span class="badge badge-bentuk">${FT.escapeHtml(p.bentuk_produk)}</span></td>
        <td>${FT.escapeHtml(p.satuan_dasar)}</td>
        <td>${FT.rupiah(p.harga_eceran)}</td>
        <td>${FT.rupiah(p.harga_grosir)}</td>
        <td>${Number(p.min_qty_grosir).toFixed(2)} ${FT.escapeHtml(p.satuan_dasar)}</td>
        <td>
          <div class="action-group">
            <button type="button" class="btn btn-warning btn-sm" onclick="ftEditProduk(${p.id_produk})">Ubah</button>
            <button type="button" class="btn btn-danger btn-sm" onclick="ftHapusProduk(${p.id_produk})">Hapus</button>
          </div>
        </td>
      </tr>`
        )
        .join('')
    : '<tr><td colspan="8" class="ft-empty-row">Data produk tidak ditemukan.</td></tr>';
}

window.ftEditProduk = function (id) {
  const p = dmProduk.find((x) => x.id_produk === id);
  if (!p) return;
  openEditModal('modal-produk', () => {
    editIds.produk = id;
    const form = document.querySelector('#modal-produk form');
    form.querySelector('[name="nama_produk"]').value = p.nama_produk;
    form.querySelector('[name="id_kategori"]').value = p.id_kategori;
    form.querySelector('[name="bentuk_produk"]').value = p.bentuk_produk;
    form.querySelector('[name="satuan_dasar"]').value = p.satuan_dasar;
    form.querySelector('[name="min_qty_grosir"]').value = p.min_qty_grosir;
    form.querySelector('[name="harga_eceran"]').value = p.harga_eceran;
    form.querySelector('[name="harga_grosir"]').value = p.harga_grosir;
  });
};

window.ftHapusProduk = async function (id) {
  if (!confirm('Yakin ingin menghapus produk ini?')) return;
  try {
    await FT.request(`/api/master/produk/${id}`, { method: 'DELETE' });
    FT.toast('Produk berhasil dihapus.');
    await loadProduk();
  } catch (err) {
    FT.toast(err.message, 'error');
  }
};

// ==================== SUPPLIER ====================
async function loadSupplier() {
  const search = document.querySelector('#tab-supplier .search-input')?.value.trim() || '';
  dmSupplier = await FT.request(`/api/master/supplier${search ? `?search=${encodeURIComponent(search)}` : ''}`);
  const tbody = document.querySelector('#tab-supplier tbody');
  tbody.innerHTML = dmSupplier.length
    ? dmSupplier
        .map(
          (s) => `
      <tr>
        <td><strong>${FT.escapeHtml(s.nama_supplier)}</strong></td>
        <td>${FT.escapeHtml(s.no_telepon || '-')}</td>
        <td>${FT.escapeHtml(s.alamat || '-')}</td>
        <td>
          <div class="action-group">
            <button type="button" class="btn btn-warning btn-sm" onclick="ftEditSupplier(${s.id_supplier})">Ubah</button>
            <button type="button" class="btn btn-danger btn-sm" onclick="ftHapusSupplier(${s.id_supplier})">Hapus</button>
          </div>
        </td>
      </tr>`
        )
        .join('')
    : '<tr><td colspan="4" class="ft-empty-row">Data supplier tidak ditemukan.</td></tr>';
}

window.ftEditSupplier = function (id) {
  const s = dmSupplier.find((x) => x.id_supplier === id);
  if (!s) return;
  openEditModal('modal-supplier', () => {
    editIds.supplier = id;
    const form = document.querySelector('#modal-supplier form');
    form.querySelector('[name="nama_supplier"]').value = s.nama_supplier;
    form.querySelector('[name="no_telepon"]').value = s.no_telepon || '';
    form.querySelector('[name="alamat"]').value = s.alamat || '';
  });
};

window.ftHapusSupplier = async function (id) {
  if (!confirm('Yakin ingin menghapus supplier ini?')) return;
  try {
    await FT.request(`/api/master/supplier/${id}`, { method: 'DELETE' });
    FT.toast('Supplier berhasil dihapus.');
    await loadSupplier();
  } catch (err) {
    FT.toast(err.message, 'error');
  }
};

// ==================== PELANGGAN ====================
async function loadPelanggan() {
  const search = document.querySelector('#tab-pelanggan .search-input')?.value.trim() || '';
  dmPelanggan = await FT.request(`/api/master/pelanggan${search ? `?search=${encodeURIComponent(search)}` : ''}`);
  const tbody = document.querySelector('#tab-pelanggan tbody');
  tbody.innerHTML = dmPelanggan.length
    ? dmPelanggan
        .map(
          (p) => `
      <tr>
        <td><strong>${FT.escapeHtml(p.nama_pelanggan)}</strong></td>
        <td>${FT.escapeHtml(p.no_telepon || '-')}</td>
        <td>${FT.escapeHtml(p.alamat || '-')}</td>
        <td>
          <div class="action-group">
            <button type="button" class="btn btn-warning btn-sm" onclick="ftEditPelanggan(${p.id_pelanggan})">Ubah</button>
            <button type="button" class="btn btn-danger btn-sm" onclick="ftHapusPelanggan(${p.id_pelanggan})">Hapus</button>
          </div>
        </td>
      </tr>`
        )
        .join('')
    : '<tr><td colspan="4" class="ft-empty-row">Data pelanggan tidak ditemukan.</td></tr>';
}

window.ftEditPelanggan = function (id) {
  const p = dmPelanggan.find((x) => x.id_pelanggan === id);
  if (!p) return;
  openEditModal('modal-pelanggan', () => {
    editIds.pelanggan = id;
    const form = document.querySelector('#modal-pelanggan form');
    form.querySelector('[name="nama_pelanggan"]').value = p.nama_pelanggan;
    form.querySelector('[name="no_telepon"]').value = p.no_telepon || '';
    form.querySelector('[name="alamat"]').value = p.alamat || '';
  });
};

window.ftHapusPelanggan = async function (id) {
  if (!confirm('Yakin ingin menghapus pelanggan ini?')) return;
  try {
    await FT.request(`/api/master/pelanggan/${id}`, { method: 'DELETE' });
    FT.toast('Pelanggan berhasil dihapus.');
    await loadPelanggan();
  } catch (err) {
    FT.toast(err.message, 'error');
  }
};

// ==================== PENGGUNA ====================
async function loadPengguna() {
  if (FT.user.role !== 'ADMIN') return;
  dmPengguna = await FT.request('/api/master/pengguna');
  const tbody = document.querySelector('#tab-pengguna tbody');
  tbody.innerHTML = dmPengguna.length
    ? dmPengguna
        .map((u) => {
          const roleClass = u.role === 'ADMIN' ? 'role-admin' : u.role === 'GUDANG' ? 'role-gudang' : 'role-kasir';
          return `
        <tr>
          <td><strong>${FT.escapeHtml(u.nama_pengguna)}</strong></td>
          <td>${FT.escapeHtml(u.username)}</td>
          <td><span class="badge ${roleClass}">${FT.escapeHtml(u.role)}</span></td>
          <td>
            <div class="action-group">
              <button type="button" class="btn btn-warning btn-sm" onclick="ftEditPengguna(${u.id_pengguna})">Ubah</button>
              <button type="button" class="btn btn-danger btn-sm" onclick="ftHapusPengguna(${u.id_pengguna})">Hapus</button>
            </div>
          </td>
        </tr>`;
        })
        .join('')
    : '<tr><td colspan="4" class="ft-empty-row">Belum ada data pengguna.</td></tr>';
}

window.ftEditPengguna = function (id) {
  const u = dmPengguna.find((x) => x.id_pengguna === id);
  if (!u) return;
  openEditModal('modal-pengguna', () => {
    editIds.pengguna = id;
    const form = document.querySelector('#modal-pengguna form');
    form.querySelector('[name="nama_pengguna"]').value = u.nama_pengguna;
    form.querySelector('[name="username"]').value = u.username;
    form.querySelector('[name="role"]').value = u.role;
    const pw = form.querySelector('[name="password"]');
    pw.value = '';
    pw.required = false;
    pw.placeholder = 'Kosongkan jika tidak ingin mengganti password';
  });
};

window.ftHapusPengguna = async function (id) {
  if (!confirm('Yakin ingin menghapus akun pengguna ini?')) return;
  try {
    await FT.request(`/api/master/pengguna/${id}`, { method: 'DELETE' });
    FT.toast('Pengguna berhasil dihapus.');
    await loadPengguna();
  } catch (err) {
    FT.toast(err.message, 'error');
  }
};

function bindCrudForm(modalId, key, endpoint, reloadFn) {
  const form = document.querySelector(`#${modalId} form`);
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(form).entries());
    const id = editIds[key];
    try {
      await FT.request(id ? `${endpoint}/${id}` : endpoint, {
        method: id ? 'PUT' : 'POST',
        body,
      });
      closeModal(modalId);
      editIds[key] = null;
      FT.toast(id ? 'Data berhasil diperbarui.' : 'Data berhasil ditambahkan.');
      await reloadFn();
    } catch (err) {
      FT.toast(err.message, 'error');
    }
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  try {
    const user = await FT.initSession();

    const params = new URLSearchParams(window.location.search);
    const activeTab = params.get('tab');
    if (activeTab && document.getElementById(activeTab)) {
      if (!(user.role === 'GUDANG' && activeTab === 'tab-pengguna')) {
        window.switchTab(activeTab);
      }
    }

    bindCrudForm('modal-kategori', 'kategori', '/api/master/kategori', loadKategori);
    bindCrudForm('modal-produk', 'produk', '/api/master/produk', loadProduk);
    bindCrudForm('modal-supplier', 'supplier', '/api/master/supplier', loadSupplier);
    bindCrudForm('modal-pelanggan', 'pelanggan', '/api/master/pelanggan', loadPelanggan);
    bindCrudForm('modal-pengguna', 'pengguna', '/api/master/pengguna', loadPengguna);

    document.querySelector('#tab-produk .search-input')?.addEventListener('input', loadProduk);
    document.querySelectorAll('#tab-produk .filter-select').forEach((el) => el.addEventListener('change', loadProduk));
    document.querySelector('#tab-supplier .search-input')?.addEventListener('input', loadSupplier);
    document.querySelector('#tab-pelanggan .search-input')?.addEventListener('input', loadPelanggan);

    await Promise.all([loadKategori(), loadProduk(), loadSupplier(), loadPelanggan(), loadPengguna()]);
  } catch (err) {
    FT.toast(err.message, 'error');
  }
});
