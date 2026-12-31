<?php
// Pekerjaan bengkel untuk tiap part. Yang bisa dikerjakan sekarang langsung terbuka satu.
require_once __DIR__ . '/bagian.php';
$terbuka = false;
?>
<ul class="kerja">
<?php foreach ($jejak as $p):
    if ($p['status'] > 3) continue;
    $nama = $p['baris'] + 1 . '. ' . ($p['rincian']['nama'] ?? 'Rincian belum diterima');
    $baris = '<input type="hidden" name="baris" value="' . e($p['baris']) . '">';
    $bisa = $p['status'] !== 1;
    $buka = $bisa && !$terbuka;
    $terbuka = $terbuka || $buka; ?>
<li><details name="part"<?= $buka ? ' open' : '' ?>><summary><strong><?= e($nama) ?></strong> <span class="<?= $bisa ? 'perlu' : 'redup' ?>"><?= ['Pesan ke vendor', 'Menunggu ' . e($p['namaVendor']), 'Terima barang', 'Pasang'][$p['status']] ?></span></summary>
<?php if ($p['status'] === 0 && !$vendor): ?><p>Belum ada vendor aktif. Vendor mendaftar di portalnya, dicocokkan adjuster, lalu diaktifkan asuransi. <a href="/daftar-vendor">Lihat daftar vendor</a></p>
<?php elseif ($p['status'] === 0): ?>
<?= formAksi($k['id'], 'pesan', $baris . '<div class="dua">' . kolom('Nomor PO', 'nomorPo') . '<label>Vendor<select name="vendor">' . implode('', array_map(fn($v) => '<option value="' . e($v['alamat']) . '">' . e($v['nama']) . '</option>', $vendor)) . '</select></label></div>', 'Pesan part') ?>
<?php elseif ($p['status'] === 1): ?><p>Vendor menandatangani pengirimannya di portal vendor. Setelah itu barangnya bisa diterima di sini.</p>
<?php elseif ($p['status'] === 2): ?>
<?= formAksi($k['id'], 'terima', $baris . '<label>Kode di label barang <span class="redup">16 huruf dan angka di bawah gambar QR. Tanda hubung dan huruf kecil tidak masalah.</span><input class="isian-kode" name="kode" required maxlength="40" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX"></label>', 'Terima part') ?>
<?php else: ?>
<?= formAksi($k['id'], 'pasang', $baris . unggahan('Foto part yang sudah terpasang', true), 'Tandai terpasang') ?>
<?php endif ?>
<?php [$tanya, $saran] = [
    ['Batalkan part ini', ''], ['Batalkan pesanan ini', ''],
    ['Barang tidak sampai atau labelnya hilang?', 'Batalkan part ini supaya klaimnya bisa lanjut. Gantinya diajukan lewat estimasi tambahan.'],
    ['Barangnya rusak atau salah?', 'Foto dulu barangnya, lalu batalkan. Gantinya diajukan lewat estimasi tambahan.'],
][$p['status']]; ?>
<details class="batal"><summary><?= $tanya ?></summary>
<?= formAksi($k['id'], 'batal', $baris . ($saran ? "<p>$saran</p>" : '') . kolomCatatan('Alasan', true) . ($p['status'] === 3 ? unggahan('Foto barangnya', true) : ''), 'Batalkan part', 'bahaya', yakin: 'Part yang dibatalkan tidak bisa dipesan lagi, dan harganya tidak bisa ditagih.', tentang: $nama) ?></details>
</details></li>
<?php endforeach ?>
</ul>
