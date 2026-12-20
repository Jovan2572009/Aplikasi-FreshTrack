/**
 * Operasional Gudang — terhubung penuh ke API & Stored Procedure SQL Server
 * tanpa mengubah desain HTML / CSS asli.
 */
let ogProduk = [];
let ogSupplier = [];
let ogBatches = [];
let ogParcelProduk = [];
let ogParcelBahan = [];
let ogDiskon = [];
let editDiskonId = null;

function produkSelectOptions() {
  return ogProduk
    .filter((p) => p.bentuk_produk !== 'PARCEL')
    .map((p) => `<option value="${p.id_produk}">${FT.escapeHtml(p.nama_produk)} (${FT.escapeHtml(p.satuan_dasar)})</option>`)
    .join('');
}

function bahanSelectOptions() {
  return ogParcelBahan
    .map(
      (b) =>
        `<option value="${b.id_batch}" data-ed="${FT.dateInput(b.tanggal_kedaluwarsa)}" data-stok="${FT.escapeHtml(FT.qty(b.sisa_stok, b.satuan_dasar))}">${FT.escapeHtml(b.kode_batch)} — ${FT.escapeHtml(b.nama_produk)}</option>`
    )
    .join('');
}

// ==================== 1. PEMBELIAN (TVP) ====================
window.hitungTotalBeli = function () {
  let grandTotal = 0;
  document.querySelectorAll('#tbody-beli tr').forEach((row) => {
    const qty = parseFloat(row.querySelector('.qty-kecil')?.value) || 0;
    const harga = parseFloat(row.querySelector('.harga-beli')?.value) || 0;
    const subtotal = qty * harga;
    grandTotal += subtotal;
    const subEl = row.querySelector('.row-subtotal');
    if (subEl) subEl.textContent = FT.rupiah(subtotal);
  });
  const totalEl = document.getElementById('grand-total-beli');
  if (totalEl) totalEl.textContent = FT.rupiah(grandTotal);
};

window.tambahBarisBeli = function () {
  const tbody = document.getElementById('tbody-beli');
  const seq = tbody.rows.length + 1;
  const stamp = FT.today().replace(/-/g, '').slice(2);
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td><select class="form-control" required>${produkSelectOptions()}</select></td>
    <td>
      <select class="form-control" required>
        <option value="DUS">DUS</option>
        <option value="KRAT">KRAT</option>
        <option value="KARUNG">KARUNG</option>
        <option value="PETI">PETI</option>
      </select>
    </td>
    <td><input type="number" step="0.01" min="0.01" class="form-control" value="1" style="width: 85px;" required></td>
    <td><input type="number" step="0.01" min="0.01" class="form-control qty-kecil" value="10" oninput="hitungTotalBeli()" style="width: 100px;" required></td>
    <td><input type="number" min="0" step="0.01" class="form-control harga-beli" value="15000" oninput="hitungTotalBeli()" style="width: 120px;" required></td>
    <td><input type="text" class="form-control" maxlength="30" placeholder="BCH-${stamp}-${String(seq).padStart(3, '0')}" style="width: 145px;" required></td>
    <td><input type="date" class="form-control" value="${FT.today()}" required></td>
    <td><strong class="row-subtotal">Rp 150.000</strong></td>
    <td><button type="button" class="btn btn-danger btn-sm" onclick="hapusBarisBeli(this)">Hapus</button></td>
  `;
  tbody.appendChild(tr);
  window.hitungTotalBeli();
};

window.hapusBarisBeli = function (btn) {
  const tbody = document.getElementById('tbody-beli');
  if (tbody.rows.length > 1) {
    btn.closest('tr').remove();
    window.hitungTotalBeli();
  } else {
    FT.toast('Minimal harus terdapat 1 produk dalam transaksi pembelian.', 'warning');
  }
};

// ==================== 2. RIWAYAT PEMBELIAN ====================
async function loadRiwayatBeli() {
  const search = document.querySelector('#tab-riwayat-beli .search-input')?.value.trim() || '';
  const tanggal = document.querySelector('#tab-riwayat-beli .filter-select')?.value || '';
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (tanggal) params.set('tanggal', tanggal);

  const rows = await FT.request(`/api/pembelian?${params.toString()}`);
  const tbody = document.querySelector('#tab-riwayat-beli tbody');
  tbody.innerHTML = rows.length
    ? rows
        .map(
          (r) => `
      <tr>
        <td><strong>#PB-${r.id_pembelian}</strong></td>
        <td>${FT.formatDate(r.tanggal_pembelian)}</td>
        <td>${FT.escapeHtml(r.nama_supplier)}</td>
        <td>${FT.escapeHtml(r.nama_pengguna)}</td>
        <td>${r.jumlah_item} Produk</td>
        <td><strong>${FT.rupiah(r.total_pembelian)}</strong></td>
        <td><button type="button" class="btn btn-secondary btn-sm" onclick="ftDetailBeli(${r.id_pembelian})">Lihat Detail</button></td>
      </tr>`
        )
        .join('')
    : '<tr><td colspan="7" class="ft-empty-row">Belum ada riwayat pembelian.</td></tr>';
}

window.ftDetailBeli = async function (id) {
  try {
    const data = await FT.request(`/api/pembelian/${id}`);
    document.querySelector('#modal-detail-beli .modal-header h3').textContent = `Rincian Transaksi Pembelian #PB-${data.header.id_pembelian}`;
    document.querySelector('#modal-detail-beli .modal-body p').innerHTML =
      `<strong>Supplier:</strong> ${FT.escapeHtml(data.header.nama_supplier)} &bull; <strong>Tanggal:</strong> ${FT.formatDate(data.header.tanggal_pembelian)} &bull; <strong>Total:</strong> ${FT.rupiah(data.header.total_pembelian)}`;
    document.querySelector('#modal-detail-beli tbody').innerHTML = data.items
      .map(
        (it) => `
      <tr>
        <td>${FT.escapeHtml(it.nama_produk)} (${FT.escapeHtml(it.kode_batch || '-')})</td>
        <td>${FT.qty(it.qty_besar, it.satuan_besar)}</td>
        <td>${FT.qty(it.qty_kecil)}</td>
        <td>${FT.rupiah(it.harga_beli_unit)}</td>
        <td>${FT.rupiah(it.subtotal_pembelian)}</td>
      </tr>`
      )
      .join('');
    openModal('modal-detail-beli');
  } catch (err) {
    FT.toast(err.message, 'error');
  }
};

// ==================== 3. STOK BATCH ====================
async function loadBatchStok() {
  const search = document.querySelector('#tab-stok-batch .search-input')?.value.trim() || '';
  const status = document.querySelector('#tab-stok-batch .filter-select')?.value || '';
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (status) params.set('status', status);

  ogBatches = await FT.request(`/api/inventaris/batch?${params.toString()}`);
  const tbody = document.querySelector('#tab-stok-batch tbody');
  tbody.innerHTML = ogBatches.length
    ? ogBatches
        .map(
          (b) => `
      <tr>
        <td><strong>${FT.escapeHtml(b.kode_batch)}</strong></td>
        <td>${FT.escapeHtml(b.nama_produk)}</td>
        <td>${FT.formatDate(b.tanggal_masuk)}</td>
        <td>${FT.formatDate(b.tanggal_kedaluwarsa)}</td>
        <td>${FT.rupiah(b.harga_beli_unit)} / ${FT.escapeHtml(b.satuan_dasar)}</td>
        <td>${FT.qty(b.stok_awal, b.satuan_dasar)}</td>
        <td><strong>${FT.qty(b.sisa_stok, b.satuan_dasar)}</strong></td>
        <td>${FT.formatSisaHari(b.sisa_hari)}</td>
        <td>${FT.batchBadge(b.status_batch, b.sisa_hari, b.sisa_stok)}</td>
      </tr>`
        )
        .join('')
    : '<tr><td colspan="9" class="ft-empty-row">Belum ada data batch stok.</td></tr>';

  populateModalBatchDropdowns();
}

function populateModalBatchDropdowns() {
  const diskonSel = document.querySelector('#modal-diskon [name="id_batch"]');
  if (diskonSel) {
    const list = ogBatches.filter((b) => !['HABIS', 'DIMUSNAHKAN'].includes(b.status_batch));
    diskonSel.innerHTML = list
      .map((b) => `<option value="${b.id_batch}">${FT.escapeHtml(b.kode_batch)} — ${FT.escapeHtml(b.nama_produk)} (ED: ${FT.formatDate(b.tanggal_kedaluwarsa)})</option>`)
      .join('');
  }

  const musnahSel = document.querySelector('#modal-pemusnahan [name="id_batch"]');
  if (musnahSel) {
    const list = ogBatches.filter((b) => Number(b.sisa_stok) > 0 && !['HABIS', 'DIMUSNAHKAN'].includes(b.status_batch));
    musnahSel.innerHTML = list.length
      ? list
          .map(
            (b) =>
              `<option value="${b.id_batch}">${FT.escapeHtml(b.kode_batch)} — ${FT.escapeHtml(b.nama_produk)} (Sisa: ${FT.qty(b.sisa_stok, b.satuan_dasar)} | ${FT.escapeHtml(b.status_batch)})</option>`
          )
          .join('')
      : '<option value="">Tidak ada batch dengan sisa stok</option>';
  }
}

// ==================== 4. PEMANTAUAN KEDALUWARSA ====================
async function loadKedaluwarsa() {
  const rows = await FT.request('/api/inventaris/kedaluwarsa');
  const tbody = document.querySelector('#tab-kedaluwarsa tbody');
  const list = rows.filter((r) => Number(r.sisa_hari) <= 7 || r.status_batch === 'KEDALUWARSA');

  tbody.innerHTML = list.length
    ? list
        .map((r) => {
          const lewat = Number(r.sisa_hari) < 0 || r.status_batch === 'KEDALUWARSA';
          const bg = lewat ? '#fff5f5' : Number(r.sisa_hari) <= 3 ? '#fffaf0' : '';
          const prio = lewat
            ? '<span class="badge badge-expired">LEWAT ED</span>'
            : Number(r.sisa_hari) <= 3
            ? '<span class="badge badge-warning">SEGERA ED</span>'
            : '<span class="badge badge-aktif">PANTAU</span>';
          const action = lewat
            ? `<button type="button" class="btn btn-danger btn-sm" onclick="ftBukaMusnah(${r.id_batch})">Musnahkan Stok</button>`
            : `<button type="button" class="btn btn-warning btn-sm" onclick="ftBukaDiskon(${r.id_batch})">Pasang Diskon</button>`;

          return `
        <tr style="background-color: ${bg};">
          <td>${prio}</td>
          <td><strong>${FT.escapeHtml(r.kode_batch)}</strong></td>
          <td>${FT.escapeHtml(r.nama_produk)}</td>
          <td>${FT.formatDate(r.tanggal_kedaluwarsa)}</td>
          <td>${FT.formatSisaHari(r.sisa_hari)}</td>
          <td>${FT.qty(r.sisa_stok, r.satuan_dasar)}</td>
          <td>${FT.batchBadge(r.status_batch, r.sisa_hari, r.sisa_stok)}</td>
          <td>${action}</td>
        </tr>`;
        })
        .join('')
    : '<tr><td colspan="8" class="ft-empty-row">Tidak ada batch mendekati atau melewati kedaluwarsa.</td></tr>';
}

window.ftBukaMusnah = function (idBatch) {
  switchTab('tab-pemusnahan');
  populateModalBatchDropdowns();
  const sel = document.querySelector('#modal-pemusnahan [name="id_batch"]');
  if (sel) sel.value = String(idBatch);
  openModal('modal-pemusnahan');
};

window.ftBukaDiskon = function (idBatch) {
  switchTab('tab-diskon');
  const existing = ogDiskon.find((d) => d.id_batch === idBatch);
  if (existing) {
    window.ftEditDiskon(existing.id_diskon);
    return;
  }
  editDiskonId = null;
  document.querySelector('#modal-diskon form')?.reset();
  populateModalBatchDropdowns();
  const sel = document.querySelector('#modal-diskon [name="id_batch"]');
  if (sel) sel.value = String(idBatch);
  openModal('modal-diskon');
};

// ==================== 5. PERAKITAN PARCEL ====================
function hitungEdParcelTerawal() {
  const selects = document.querySelectorAll('#tab-parcel tbody select');
  let minEd = null;
  selects.forEach((sel) => {
    const opt = sel.options[sel.selectedIndex];
    const ed = opt?.getAttribute('data-ed');
    if (ed && (!minEd || ed < minEd)) minEd = ed;
  });

  const infoEl = document.getElementById('ed-bahan-terawal');
  const edInput = document.querySelector('#tab-parcel form input[type="date"][max], #tab-parcel .form-row input[type="date"]');
  if (minEd) {
    if (infoEl) infoEl.value = FT.formatDate(minEd);
    if (edInput) {
      edInput.max = minEd;
      if (!edInput.value || edInput.value > minEd) edInput.value = minEd;
    }
  } else if (infoEl) {
    infoEl.value = '-';
  }
}

function addBahanParcelRow() {
  if (!ogParcelBahan.length) {
    FT.toast('Tidak ada batch bahan baku aktif yang tersedia.', 'warning');
    return;
  }
  const tbody = document.querySelector('#tab-parcel tbody');
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td><select class="form-control" required>${bahanSelectOptions()}</select></td>
    <td class="ft-ed">-</td>
    <td class="ft-stok">-</td>
    <td><input type="number" step="0.01" min="0.01" class="form-control" value="1" style="width: 110px;" required></td>
    <td><button type="button" class="btn btn-danger btn-sm">Hapus</button></td>
  `;
  tbody.appendChild(tr);

  const sel = tr.querySelector('select');
  const updateRow = () => {
    const opt = sel.options[sel.selectedIndex];
    tr.querySelector('.ft-ed').textContent = opt ? FT.formatDate(opt.getAttribute('data-ed')) : '-';
    tr.querySelector('.ft-stok').textContent = opt ? opt.getAttribute('data-stok') : '-';
    hitungEdParcelTerawal();
  };
  sel.addEventListener('change', updateRow);
  tr.querySelector('button').addEventListener('click', () => {
    if (tbody.rows.length > 1) {
      tr.remove();
      hitungEdParcelTerawal();
    } else {
      FT.toast('Minimal harus ada 1 bahan baku.', 'warning');
    }
  });
  updateRow();
}

async function loadParcel() {
  const options = await FT.request('/api/parcel/options');
  ogParcelProduk = options.produk_parcel;
  ogParcelBahan = options.batch_bahan;

  const prodSel = document.querySelector('#tab-parcel form select');
  if (prodSel) {
    prodSel.innerHTML = ogParcelProduk.length
      ? ogParcelProduk.map((p) => `<option value="${p.id_produk}">${FT.escapeHtml(p.nama_produk)} (${FT.escapeHtml(p.satuan_dasar)})</option>`).join('')
      : '<option value="">Belum ada produk PARCEL</option>';
  }

  const tbody = document.querySelector('#tab-parcel tbody');
  tbody.innerHTML = '';
  if (ogParcelBahan.length > 0) addBahanParcelRow();
  hitungEdParcelTerawal();
}

// ==================== 6. ATURAN DISKON ====================
async function loadDiskon() {
  ogDiskon = await FT.request('/api/diskon');
  const tbody = document.querySelector('#tab-diskon tbody');
  tbody.innerHTML = ogDiskon.length
    ? ogDiskon
        .map((d) => {
          const badgeCls = d.status_diskon === 'BERLAKU' ? 'badge-aktif' : 'badge-habis';
          return `
        <tr>
          <td><strong>${FT.escapeHtml(d.kode_batch)}</strong></td>
          <td>${FT.escapeHtml(d.nama_produk)}</td>
          <td>${FT.escapeHtml(d.nama_diskon)}</td>
          <td><strong style="color: var(--danger);">${Number(d.persen_diskon).toFixed(2)} %</strong></td>
          <td>${FT.formatDate(d.tanggal_mulai)} s/d ${FT.formatDate(d.tanggal_selesai)}</td>
          <td><span class="badge ${badgeCls}">${FT.escapeHtml(d.status_diskon)}</span></td>
          <td>
            <div class="action-group">
              <button type="button" class="btn btn-warning btn-sm" onclick="ftEditDiskon(${d.id_diskon})">Ubah</button>
              <button type="button" class="btn btn-danger btn-sm" onclick="ftHapusDiskon(${d.id_diskon})">Hapus</button>
            </div>
          </td>
        </tr>`;
        })
        .join('')
    : '<tr><td colspan="7" class="ft-empty-row">Belum ada aturan diskon.</td></tr>';
}

window.ftEditDiskon = function (id) {
  const d = ogDiskon.find((x) => x.id_diskon === id);
  if (!d) return;
  editDiskonId = id;
  populateModalBatchDropdowns();
  const form = document.querySelector('#modal-diskon form');
  const sel = form.querySelector('[name="id_batch"]');
  if (![...sel.options].some((o) => Number(o.value) === d.id_batch)) {
    const opt = document.createElement('option');
    opt.value = d.id_batch;
    opt.textContent = `${d.kode_batch} — ${d.nama_produk}`;
    sel.appendChild(opt);
  }
  sel.value = String(d.id_batch);
  form.querySelector('[name="nama_diskon"]').value = d.nama_diskon;
  form.querySelector('[name="persen_diskon"]').value = d.persen_diskon;
  form.querySelector('[name="tanggal_mulai"]').value = FT.dateInput(d.tanggal_mulai);
  form.querySelector('[name="tanggal_selesai"]').value = FT.dateInput(d.tanggal_selesai);
  openModal('modal-diskon');
};

window.ftHapusDiskon = async function (id) {
  if (!confirm('Yakin ingin menghapus aturan diskon ini?')) return;
  try {
    await FT.request(`/api/diskon/${id}`, { method: 'DELETE' });
    FT.toast('Aturan diskon berhasil dihapus.');
    await loadDiskon();
  } catch (err) {
    FT.toast(err.message, 'error');
  }
};

// ==================== 7. PEMUSNAHAN STOK ====================
async function loadPemusnahan() {
  const rows = await FT.request('/api/pemusnahan');
  const tbody = document.querySelector('#tab-pemusnahan tbody');
  tbody.innerHTML = rows.length
    ? rows
        .map(
          (r) => `
      <tr>
        <td>${FT.formatDate(r.tanggal_musnah)}</td>
        <td><strong>${FT.escapeHtml(r.kode_batch)}</strong></td>
        <td>${FT.escapeHtml(r.nama_produk)}</td>
        <td><strong>${FT.qty(r.jumlah_musnah, r.satuan_dasar)}</strong></td>
        <td>${FT.escapeHtml(r.alasan)}</td>
        <td>${FT.batchBadge(r.status_batch)} ${r.sisa_stok > 0 ? `(Sisa ${FT.qty(r.sisa_stok, r.satuan_dasar)})` : ''}</td>
      </tr>`
        )
        .join('')
    : '<tr><td colspan="6" class="ft-empty-row">Belum ada riwayat pemusnahan stok.</td></tr>';
}

async function refreshAllInventory() {
  await loadBatchStok();
  await Promise.all([loadKedaluwarsa(), loadParcel(), loadDiskon(), loadPemusnahan()]);
}

// ==================== INIT ====================
document.addEventListener('DOMContentLoaded', async () => {
  try {
    const user = await FT.initSession();

    const params = new URLSearchParams(window.location.search);
    const activeTab = params.get('tab');
    if (activeTab && document.getElementById(activeTab)) {
      switchTab(activeTab);
    }

    // Load master data untuk dropdown pembelian
    [ogProduk, ogSupplier] = await Promise.all([
      FT.request('/api/master/produk'),
      FT.request('/api/master/supplier'),
    ]);

    const beliForm = document.querySelector('#tab-pembelian form');
    beliForm.onsubmit = null;
    beliForm.querySelector('[name="id_supplier"]').innerHTML =
      '<option value="">-- Pilih Supplier --</option>' +
      ogSupplier.map((s) => `<option value="${s.id_supplier}">${FT.escapeHtml(s.nama_supplier)}</option>`).join('');
    beliForm.querySelector('[name="tanggal_pembelian"]').value = FT.today();
    const petugasInput = beliForm.querySelector('input[readonly]');
    if (petugasInput) petugasInput.value = `${user.nama_pengguna} (${user.role})`;

    const tbodyBeli = document.getElementById('tbody-beli');
    tbodyBeli.innerHTML = '';
    window.tambahBarisBeli();

    beliForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const items = [...tbodyBeli.querySelectorAll('tr')].map((tr) => {
        const selects = tr.querySelectorAll('select');
        const inputs = tr.querySelectorAll('input');
        return {
          id_produk: selects[0].value,
          satuan_besar: selects[1].value,
          qty_besar: inputs[0].value,
          qty_kecil: inputs[1].value,
          harga_beli_unit: inputs[2].value,
          kode_batch: inputs[3].value.trim(),
          tanggal_kedaluwarsa: inputs[4].value,
        };
      });
      try {
        const res = await FT.request('/api/pembelian', {
          method: 'POST',
          body: {
            id_supplier: beliForm.querySelector('[name="id_supplier"]').value,
            tanggal_pembelian: beliForm.querySelector('[name="tanggal_pembelian"]').value,
            items,
          },
        });
        FT.toast(`Pembelian #PB-${res.id_pembelian} berhasil disimpan & batch baru terbentuk!`);
        tbodyBeli.innerHTML = '';
        window.tambahBarisBeli();
        await Promise.all([loadRiwayatBeli(), refreshAllInventory()]);
      } catch (err) {
        FT.toast(err.message, 'error');
      }
    });

    // Clear default date filter pada riwayat beli agar semua data tampil
    const tglRiwayatBeli = document.querySelector('#tab-riwayat-beli .filter-select');
    if (tglRiwayatBeli) tglRiwayatBeli.value = '';
    document.querySelector('#tab-riwayat-beli .search-input')?.addEventListener('input', loadRiwayatBeli);
    tglRiwayatBeli?.addEventListener('change', loadRiwayatBeli);

    // Filter stok batch
    document.querySelector('#tab-stok-batch .search-input')?.addEventListener('input', loadBatchStok);
    document.querySelector('#tab-stok-batch .filter-select')?.addEventListener('change', loadBatchStok);

    // Form perakitan parcel
    const parcelForm = document.querySelector('#tab-parcel form');
    parcelForm.onsubmit = null;
    const parcelGridInputs = parcelForm.querySelectorAll('.grid-4 input');
    if (parcelGridInputs[0]) parcelGridInputs[0].value = FT.today();
    if (parcelGridInputs[1]) parcelGridInputs[1].value = '';

    const addBahanBtn = parcelForm.querySelector('.form-section-title button');
    if (addBahanBtn) addBahanBtn.addEventListener('click', addBahanParcelRow);

    parcelForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const prodSel = parcelForm.querySelector('.grid-4 select');
      const gridInputs = parcelForm.querySelectorAll('.grid-4 input');
      const edHasil = parcelForm.querySelector('.form-row input[type="date"]');
      const bahan = [...parcelForm.querySelectorAll('tbody tr')].map((tr) => ({
        id_batch: tr.querySelector('select').value,
        jumlah_diambil: tr.querySelector('input').value,
      }));
      try {
        await FT.request('/api/parcel', {
          method: 'POST',
          body: {
            id_produk_parcel: prodSel.value,
            tanggal_rakit: gridInputs[0].value,
            kode_batch_hasil: gridInputs[1].value.trim(),
            jumlah_parcel: gridInputs[2].value,
            tanggal_kedaluwarsa: edHasil.value,
            bahan,
          },
        });
        FT.toast('Perakitan parcel berhasil! Stok bahan berkurang & batch parcel baru terbentuk.');
        if (gridInputs[1]) gridInputs[1].value = '';
        await refreshAllInventory();
      } catch (err) {
        FT.toast(err.message, 'error');
      }
    });

    // Tombol "+ Tambah Aturan Diskon" reset edit mode
    document.querySelector('#tab-diskon .panel-header button')?.addEventListener('click', () => {
      editDiskonId = null;
      const df = document.querySelector('#modal-diskon form');
      df?.reset();
      const mulai = df?.querySelector('[name="tanggal_mulai"]');
      if (mulai) mulai.value = FT.today();
      populateModalBatchDropdowns();
    });

    // Form aturan diskon
    const diskonForm = document.querySelector('#modal-diskon form');
    diskonForm.onsubmit = null;
    diskonForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(diskonForm).entries());
      try {
        await FT.request(editDiskonId ? `/api/diskon/${editDiskonId}` : '/api/diskon', {
          method: editDiskonId ? 'PUT' : 'POST',
          body,
        });
        closeModal('modal-diskon');
        editDiskonId = null;
        FT.toast('Aturan diskon berhasil disimpan.');
        await loadDiskon();
      } catch (err) {
        FT.toast(err.message, 'error');
      }
    });

    // Tombol "+ Catat Pemusnahan Stok"
    document.querySelector('#tab-pemusnahan .panel-header button')?.addEventListener('click', () => {
      const mf = document.querySelector('#modal-pemusnahan form');
      mf?.reset();
      const tgl = mf?.querySelector('[name="tanggal_musnah"]');
      if (tgl) tgl.value = FT.today();
      populateModalBatchDropdowns();
    });

    // Form pemusnahan stok
    const musnahForm = document.querySelector('#modal-pemusnahan form');
    musnahForm.onsubmit = null;
    const alasanField = musnahForm.querySelector('[name="alasan"]');
    if (alasanField) alasanField.maxLength = 100;
    musnahForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(musnahForm).entries());
      try {
        await FT.request('/api/pemusnahan', { method: 'POST', body });
        closeModal('modal-pemusnahan');
        FT.toast('Pemusnahan stok berhasil dicatat & sisa stok batch diperbarui.');
        await refreshAllInventory();
      } catch (err) {
        FT.toast(err.message, 'error');
      }
    });

    await Promise.all([loadRiwayatBeli(), refreshAllInventory()]);
  } catch (err) {
    FT.toast(err.message, 'error');
  }
});
