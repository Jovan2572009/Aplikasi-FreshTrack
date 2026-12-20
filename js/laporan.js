/**
 * Pusat Laporan Operasional — terhubung ke API backend tanpa mengubah HTML / CSS asli.
 */

async function loadLapStok() {
  const jenis = document.getElementById('filter-jenis-stok')?.value || 'SEMUA';
  const kategori = document.querySelectorAll('#tab-lap-stok .filter-select')[1]?.value || '';
  const search = document.querySelector('#tab-lap-stok .search-input')?.value.trim() || '';

  const params = new URLSearchParams({ jenis });
  if (kategori) params.set('kategori', kategori);
  if (search) params.set('search', search);

  const { summary, rows } = await FT.request(`/api/laporan/stok?${params.toString()}`);

  const stats = document.querySelectorAll('#tab-lap-stok .report-stat strong');
  if (stats[0]) stats[0].textContent = `${summary.total_batch} Batch`;
  if (stats[1]) stats[1].textContent = `${summary.aktif} Batch`;
  if (stats[2]) stats[2].textContent = `${summary.mendekati_ed} Batch`;
  if (stats[3]) stats[3].textContent = `${summary.kedaluwarsa} Batch`;

  const tbody = document.querySelector('#tabel-lap-stok tbody');
  tbody.innerHTML = rows.length
    ? rows
        .map(
          (r) => `
      <tr>
        <td><strong>${FT.escapeHtml(r.kode_batch)}</strong></td>
        <td>${FT.escapeHtml(r.nama_produk)}</td>
        <td>${FT.escapeHtml(r.nama_kategori)}</td>
        <td>${FT.formatDate(r.tanggal_masuk)}</td>
        <td>${FT.formatDate(r.tanggal_kedaluwarsa)}</td>
        <td>${FT.qty(r.stok_awal, r.satuan_dasar)}</td>
        <td><strong>${FT.qty(r.sisa_stok, r.satuan_dasar)}</strong></td>
        <td>${FT.formatSisaHari(r.sisa_hari)}</td>
        <td>${FT.batchBadge(r.status_batch, r.sisa_hari, r.sisa_stok)}</td>
      </tr>`
        )
        .join('')
    : '<tr><td colspan="9" class="ft-empty-row">Tidak ada data stok sesuai filter.</td></tr>';
}

window.filterLaporanStok = loadLapStok;

async function loadLapBeli() {
  if (FT.user.role === 'KASIR') return;
  const filters = document.querySelectorAll('#tab-lap-beli .filter-select');
  const start = filters[0]?.value || '';
  const end = filters[1]?.value || '';
  const id_supplier = filters[2]?.value || '';

  const params = new URLSearchParams();
  if (start) params.set('start', start);
  if (end) params.set('end', end);
  if (id_supplier) params.set('id_supplier', id_supplier);

  const { summary, rows } = await FT.request(`/api/laporan/pembelian?${params.toString()}`);

  const stats = document.querySelectorAll('#tab-lap-beli .report-stat strong');
  if (stats[0]) stats[0].textContent = start && end ? `${FT.formatDate(start)} - ${FT.formatDate(end)}` : 'Semua Periode';
  if (stats[1]) stats[1].textContent = `${summary.total_transaksi} Transaksi`;
  if (stats[2]) stats[2].textContent = `${summary.total_batch} Batch`;
  if (stats[3]) stats[3].textContent = FT.rupiah(summary.total_nilai);

  const tbody = document.querySelector('#tab-lap-beli tbody');
  tbody.innerHTML = rows.length
    ? rows
        .map(
          (r) => `
      <tr>
        <td><strong>#PB-${r.id_pembelian}</strong></td>
        <td>${FT.formatDate(r.tanggal_pembelian)}</td>
        <td>${FT.escapeHtml(r.nama_supplier)}</td>
        <td>${FT.escapeHtml(r.nama_pengguna)}</td>
        <td>${FT.escapeHtml(r.rincian_produk || '-')}</td>
        <td><strong>${FT.rupiah(r.total_pembelian)}</strong></td>
      </tr>`
        )
        .join('')
    : '<tr><td colspan="6" class="ft-empty-row">Tidak ada transaksi pembelian pada filter ini.</td></tr>';
}

async function loadLapJual() {
  const filters = document.querySelectorAll('#tab-lap-jual .filter-select');
  const start = filters[0]?.value || '';
  const end = filters[1]?.value || '';
  const metode = filters[2]?.value || '';

  const params = new URLSearchParams();
  if (start) params.set('start', start);
  if (end) params.set('end', end);
  if (metode) params.set('metode', metode);

  const { summary, rows } = await FT.request(`/api/laporan/penjualan?${params.toString()}`);

  const stats = document.querySelectorAll('#tab-lap-jual .report-stat strong');
  if (stats[0]) stats[0].textContent = start && end ? `${FT.formatDate(start)} - ${FT.formatDate(end)}` : 'Semua Periode';
  if (stats[1]) stats[1].textContent = `${summary.jumlah_transaksi} Transaksi`;
  if (stats[2]) stats[2].textContent = FT.rupiah(summary.total_diskon);
  if (stats[3]) stats[3].textContent = FT.rupiah(summary.total_omzet);

  const tbody = document.querySelector('#tab-lap-jual tbody');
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
      </tr>`
        )
        .join('')
    : '<tr><td colspan="6" class="ft-empty-row">Tidak ada transaksi penjualan pada filter ini.</td></tr>';
}

async function loadLapMusnah() {
  if (FT.user.role === 'KASIR') return;
  const filters = document.querySelectorAll('#tab-lap-musnah .filter-select');
  const start = filters[0]?.value || '';
  const end = filters[1]?.value || '';
  const search = document.querySelector('#tab-lap-musnah .search-input')?.value.trim() || '';

  const params = new URLSearchParams();
  if (start) params.set('start', start);
  if (end) params.set('end', end);
  if (search) params.set('search', search);

  const { summary, rows } = await FT.request(`/api/laporan/pemusnahan?${params.toString()}`);

  const stats = document.querySelectorAll('#tab-lap-musnah .report-stat strong');
  if (stats[0]) stats[0].textContent = start && end ? `${FT.formatDate(start)} - ${FT.formatDate(end)}` : 'Semua Periode';
  if (stats[1]) stats[1].textContent = `${summary.total_kejadian} Catatan`;
  if (stats[2]) stats[2].textContent = FT.rupiah(summary.estimasi_kerugian);

  const tbody = document.querySelector('#tab-lap-musnah tbody');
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
    : '<tr><td colspan="6" class="ft-empty-row">Tidak ada data pemusnahan pada filter ini.</td></tr>';
}

document.addEventListener('DOMContentLoaded', async () => {
  try {
    const user = await FT.initSession();

    const params = new URLSearchParams(window.location.search);
    const activeTab = params.get('tab');
    if (user.role === 'KASIR' && ['tab-lap-beli', 'tab-lap-musnah'].includes(activeTab)) {
      switchTab('tab-lap-stok');
    }

    // Kosongkan default tanggal filter agar seluruh riwayat langsung tampil
    document.querySelectorAll('#tab-lap-beli input[type="date"], #tab-lap-jual input[type="date"], #tab-lap-musnah input[type="date"]').forEach((el) => {
      el.value = '';
    });

    if (user.role !== 'KASIR') {
      const suppliers = await FT.request('/api/master/supplier');
      const supSel = document.querySelectorAll('#tab-lap-beli .filter-select')[2];
      if (supSel) {
        supSel.innerHTML =
          '<option value="">Semua Supplier</option>' +
          suppliers.map((s) => `<option value="${s.id_supplier}">${FT.escapeHtml(s.nama_supplier)}</option>`).join('');
      }
    }

    document.querySelectorAll('#tab-lap-stok .filter-select')[1]?.addEventListener('change', loadLapStok);
    document.querySelector('#tab-lap-stok .search-input')?.addEventListener('input', loadLapStok);
    document.querySelector('#tab-lap-beli .table-toolbar button')?.addEventListener('click', loadLapBeli);
    document.querySelector('#tab-lap-jual .table-toolbar button')?.addEventListener('click', loadLapJual);
    document.querySelector('#tab-lap-musnah .table-toolbar button')?.addEventListener('click', loadLapMusnah);

    await Promise.all([loadLapStok(), loadLapBeli(), loadLapJual(), loadLapMusnah()]);
  } catch (err) {
    FT.toast(err.message, 'error');
  }
});
