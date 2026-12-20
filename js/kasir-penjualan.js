/**
 * Kasir & Transaksi Penjualan — terhubung ke API & Stored Procedure SQL Server
 * tanpa mengubah desain HTML / CSS asli.
 */
let kpBatches = [];
let kpPelanggan = [];

function kpBatchOptionsHtml() {
  return kpBatches
    .map((b) => {
      const diskonInfo = Number(b.persen_diskon) > 0 ? ` | Diskon ${Number(b.persen_diskon)}%` : '';
      return `<option value="${b.id_batch}"
        data-eceran="${b.harga_eceran}"
        data-grosir="${b.harga_grosir}"
        data-mingrosir="${b.min_qty_grosir}"
        data-stok="${b.sisa_stok}"
        data-satuan="${FT.escapeHtml(b.satuan_dasar)}"
        data-diskon="${b.persen_diskon}">
        ${FT.escapeHtml(b.kode_batch)} | ${FT.escapeHtml(b.nama_produk)} (Stok: ${FT.qty(b.sisa_stok, b.satuan_dasar)}${diskonInfo})
      </option>`;
    })
    .join('');
}

window.tambahBarisJual = function () {
  if (!kpBatches.length) {
    FT.toast('Tidak ada batch AKTIF yang tersedia untuk dijual.', 'warning');
    return;
  }
  const tbody = document.getElementById('tbody-jual');
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td>
      <select class="form-control batch-select" onchange="ubahBatch(this)" required>${kpBatchOptionsHtml()}</select>
      <small class="info-min-grosir" style="color: var(--text-muted); font-size: 11px;"></small>
    </td>
    <td>
      <select class="form-control metode-jual" onchange="hitungTotalJual()">
        <option value="ECERAN" selected>ECERAN</option>
        <option value="GROSIR">GROSIR</option>
      </select>
    </td>
    <td>
      <input type="number" step="0.01" min="0.01" class="form-control qty-jual" value="1" oninput="hitungTotalJual()" style="width: 85px;" required>
      <small class="peringatan-grosir" style="color: var(--danger); font-size: 11px; display: none;">Kurang dari min. grosir!</small>
    </td>
    <td class="harga-satuan-text">Rp 0</td>
    <td class="diskon-text">-</td>
    <td><strong class="subtotal-jual-text">Rp 0</strong></td>
    <td><button type="button" class="btn btn-danger btn-sm" onclick="hapusBarisJual(this)">Hapus</button></td>
  `;
  tbody.appendChild(tr);
  ubahBatch(tr.querySelector('.batch-select'));
};

async function loadOptions() {
  const tglInput = document.querySelector('#tab-transaksi-jual [name="tanggal_penjualan"]');
  const tgl = tglInput?.value || FT.today();
  const data = await FT.request(`/api/penjualan/options?tanggal=${encodeURIComponent(tgl)}`);
  kpPelanggan = data.pelanggan;
  kpBatches = data.batches;

  const plSelect = document.querySelector('#tab-transaksi-jual [name="id_pelanggan"]');
  if (plSelect) {
    const prev = plSelect.value;
    plSelect.innerHTML =
      '<option value="">-- Umum / Tanpa Pelanggan --</option>' +
      kpPelanggan.map((p) => `<option value="${p.id_pelanggan}">${FT.escapeHtml(p.nama_pelanggan)}</option>`).join('');
    if (prev) plSelect.value = prev;
  }

  const tbody = document.getElementById('tbody-jual');
  tbody.innerHTML = '';
  if (!kpBatches.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="ft-empty-row">Tidak ada batch AKTIF yang layak jual pada tanggal ini.</td></tr>';
    document.getElementById('summary-subtotal').textContent = 'Rp 0';
    document.getElementById('summary-diskon').textContent = '- Rp 0';
    document.getElementById('summary-grand-total').textContent = 'Rp 0';
    return;
  }
  window.tambahBarisJual();
}

async function loadRiwayatJual() {
  const search = document.querySelector('#tab-riwayat-jual .search-input')?.value.trim() || '';
  const filters = document.querySelectorAll('#tab-riwayat-jual .filter-select');
  const tanggal = filters[0]?.value || '';
  const metode = filters[1]?.value || '';

  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (tanggal) params.set('tanggal', tanggal);
  if (metode) params.set('metode', metode);

  const rows = await FT.request(`/api/penjualan?${params.toString()}`);
  const tbody = document.querySelector('#tab-riwayat-jual tbody');
  tbody.innerHTML = rows.length
    ? rows
        .map(
          (r) => `
      <tr>
        <td><strong>#PJ-${r.id_penjualan}</strong></td>
        <td>${FT.formatDate(r.tanggal_penjualan)}</td>
        <td>${FT.escapeHtml(r.nama_pelanggan)}</td>
        <td>${FT.escapeHtml(r.nama_pengguna)}</td>
        <td><span class="badge badge-bentuk">${FT.escapeHtml(r.metode_pembayaran)}</span></td>
        <td><strong>${FT.rupiah(r.total_penjualan)}</strong></td>
        <td>${FT.rupiah(r.total_bayar)}</td>
        <td>${FT.rupiah(r.kembalian)}</td>
        <td><button type="button" class="btn btn-secondary btn-sm" onclick="ftDetailJual(${r.id_penjualan})">Rincian</button></td>
      </tr>`
        )
        .join('')
    : '<tr><td colspan="9" class="ft-empty-row">Belum ada transaksi penjualan.</td></tr>';
}

window.ftDetailJual = async function (id) {
  try {
    const data = await FT.request(`/api/penjualan/${id}`);
    const h = data.header;
    document.querySelector('#modal-detail-jual .modal-header h3').textContent = `Rincian Struk Penjualan #PJ-${h.id_penjualan}`;
    document.querySelector('#modal-detail-jual .modal-body p').innerHTML =
      `<strong>Pelanggan:</strong> ${FT.escapeHtml(h.nama_pelanggan)} &bull; <strong>Kasir:</strong> ${FT.escapeHtml(h.nama_pengguna)} &bull; <strong>Metode:</strong> ${FT.escapeHtml(h.metode_pembayaran)}`;
    document.querySelector('#modal-detail-jual tbody').innerHTML = data.items
      .map(
        (it) => `
      <tr>
        <td><strong>${FT.escapeHtml(it.kode_batch)}</strong></td>
        <td>${FT.escapeHtml(it.nama_produk)}</td>
        <td>${FT.escapeHtml(it.metode_penjualan)}</td>
        <td>${FT.qty(it.kuantitas, it.satuan_dasar)}</td>
        <td>${FT.rupiah(it.harga_satuan)}</td>
        <td>${FT.rupiah(it.nominal_diskon)}</td>
        <td><strong>${FT.rupiah(it.subtotal)}</strong></td>
      </tr>`
      )
      .join('');
    openModal('modal-detail-jual');
  } catch (err) {
    FT.toast(err.message, 'error');
  }
};

// Override submit handler simulasi di kasir-penjualan.html
window.prosesSimpanPenjualan = async function (e) {
  e.preventDefault();
  const items = [...document.querySelectorAll('#tbody-jual tr')]
    .filter((row) => row.querySelector('.batch-select'))
    .map((row) => ({
      id_batch: row.querySelector('.batch-select').value,
      metode_penjualan: row.querySelector('.metode-jual').value,
      kuantitas: row.querySelector('.qty-jual').value,
    }));

  if (!items.length) {
    FT.toast('Belum ada item dalam transaksi penjualan.', 'warning');
    return;
  }

  try {
    const res = await FT.request('/api/penjualan', {
      method: 'POST',
      body: {
        id_pelanggan: document.querySelector('#tab-transaksi-jual [name="id_pelanggan"]').value || null,
        tanggal_penjualan: document.querySelector('#tab-transaksi-jual [name="tanggal_penjualan"]').value,
        metode_pembayaran: document.getElementById('metode-pembayaran').value,
        total_bayar: document.getElementById('input-total-bayar').value,
        items,
      },
    });
    FT.toast(`Transaksi #PJ-${res.id_penjualan} berhasil! Total: ${FT.rupiah(res.total_penjualan)}.`);
    document.getElementById('input-total-bayar').value = '0';
    await Promise.all([loadOptions(), loadRiwayatJual()]);
  } catch (err) {
    FT.toast(err.message, 'error');
  }
};

document.addEventListener('DOMContentLoaded', async () => {
  try {
    const user = await FT.initSession();

    const tglInput = document.querySelector('#tab-transaksi-jual [name="tanggal_penjualan"]');
    if (tglInput) {
      tglInput.value = FT.today();
      tglInput.addEventListener('change', loadOptions);
    }

    const kasirInput = document.querySelector('#tab-transaksi-jual input[readonly]');
    if (kasirInput) kasirInput.value = `${user.nama_pengguna} (${user.role})`;

    const filters = document.querySelectorAll('#tab-riwayat-jual .filter-select');
    if (filters[0]) filters[0].value = '';
    document.querySelector('#tab-riwayat-jual .search-input')?.addEventListener('input', loadRiwayatJual);
    filters.forEach((f) => f.addEventListener('change', loadRiwayatJual));

    await Promise.all([loadOptions(), loadRiwayatJual()]);
  } catch (err) {
    FT.toast(err.message, 'error');
  }
});
