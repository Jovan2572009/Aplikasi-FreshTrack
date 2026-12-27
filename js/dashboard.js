document.addEventListener('DOMContentLoaded', async () => {
  try {
    const user = await FT.initSession();

    const cta = document.querySelector('.panel-header a.btn');
    if (cta) {
      if (user.role === 'KASIR') {
        cta.href = 'kasir-penjualan.html?tab=tab-transaksi-jual';
        cta.textContent = '+ Transaksi Kasir Baru';
      } else {
        cta.href = 'operasional-gudang.html?tab=tab-pembelian';
      }
    }

    const { kpi, batches } = await FT.request('/api/dashboard');
    const cards = document.querySelectorAll('.kpi-grid .kpi-card');

    if (cards[0]) {
      cards[0].querySelector('.kpi-value').textContent = kpi.total_produk;
    }
    if (cards[1]) {
      cards[1].querySelector('.kpi-value').textContent = `${kpi.batch_aktif} Batch`;
      cards[1].querySelector('.kpi-sub').textContent = `Total sisa: ${FT.qty(kpi.total_sisa_stok)} unit`;
    }
    if (cards[2]) {
      cards[2].querySelector('.kpi-value').textContent = `${kpi.mendekati_ed} Batch`;
    }
    if (cards[3]) {
      cards[3].querySelector('.kpi-value').textContent = `${kpi.sudah_ed} Batch`;
    }
    if (cards[4]) {
      cards[4].querySelector('.kpi-value').textContent = FT.rupiah(kpi.penjualan_hari_ini);
      cards[4].querySelector('.kpi-sub').textContent = `${kpi.transaksi_jual_hari_ini} Transaksi hari ini`;
    }
    if (cards[5]) {
      cards[5].querySelector('.kpi-value').textContent = FT.rupiah(kpi.pembelian_bulan_ini);
      cards[5].querySelector('.kpi-sub').textContent = `${kpi.transaksi_beli_bulan_ini} Transaksi bulan ini`;
    }

    const tbody = document.querySelector('.panel table tbody');
    if (!batches.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="ft-empty-row">Belum ada data batch stok.</td></tr>';
      return;
    }

    tbody.innerHTML = batches
      .map(
        (b) => `
        <tr>
          <td><strong>${FT.escapeHtml(b.kode_batch)}</strong></td>
          <td>${FT.escapeHtml(b.nama_produk)}</td>
          <td><span class="badge badge-bentuk">${FT.escapeHtml(b.bentuk_produk)}</span></td>
          <td>${FT.formatDate(b.tanggal_masuk)}</td>
          <td>${FT.formatDate(b.tanggal_kedaluwarsa)}</td>
          <td>${FT.qty(b.sisa_stok, b.satuan_dasar)}</td>
          <td>${FT.formatSisaHari(b.sisa_hari)}</td>
          <td>${FT.batchBadge(b.status_batch, b.sisa_hari, b.sisa_stok)}</td>
        </tr>`
      )
      .join('');
  } catch (err) {
    FT.toast(err.message, 'error');
  }
});
