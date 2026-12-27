<?php
// Satu part: perjalanannya, dan tombol untuk langkah berikutnya kalau yang membuka bengkel.
require_once __DIR__ . '/bagian.php';
$keterangan = array_filter([$p['rincian']['nomor'] ?? '', $p['namaVendor'], isset($p['surat']['nomorSuratJalan']) ? "Surat jalan {$p['surat']['nomorSuratJalan']}" : '', !empty($p['surat']['nomorSeri']) ? "Seri {$p['surat']['nomorSeri']}" : ''], is_string(...));
$tahap = [['Disetujui', 'asuransi'], ['Dipesan', 'bengkel'], ['Dikirim', 'tanda tangan vendor'], ['Diterima', 'bengkel, label cocok'], ['Terpasang', 'bengkel, ada foto']];
$baris = '<input type="hidden" name="baris" value="' . e($p['baris']) . '">';
?>
<div class="part">
<div class="baris"><h3><?= $p['baris'] + 1 ?>. <?= e($p['rincian']['nama'] ?? 'Rincian belum diterima') ?></h3><span><?= rupiah($p['harga']) ?></span></div>
<div class="redup"><?= e(implode(' · ', array_filter($keterangan))) ?></div>
<?php if ($p['status'] === 5): ?><p class="berubah">Dibatalkan, tidak boleh ditagih.</p><?php else: ?>
<ol class="jejak"><?php foreach ($tahap as $i => [$nama, $siapa]): ?><li class="<?= $i <= $p['status'] ? 'sudah' : '' ?>"><?= $i <= $p['status'] ? '✓ ' : '' ?><?= $nama ?><br><?= $siapa ?></li><?php endforeach ?></ol>
<?php endif ?>
<?php foreach ($p['foto'] as $i => $f): ?><a href="/berkas/<?= e($f['hash']) ?>">Foto pasang <?= count($p['foto']) > 1 ? $i + 1 : '' ?></a> <?php endforeach ?>

<?php if ($peran === 'bengkel' && $k['status'] === 4): ?>
<?php if ($p['status'] === 0 && !$vendor): ?><p class="kecil">Belum ada vendor aktif. Vendor mendaftar di portal adjuster, lalu diaktifkan asuransi.</p><?php endif ?>
<?php if ($p['status'] === 0 && $vendor):
    $daftar = implode('', array_map(fn($v) => '<option value="' . e($v['alamat']) . '">' . e($v['nama']) . '</option>', $vendor));
    echo formAksi($k['id'], 'pesan', $baris . '<div class="dua">' . kolom('Nomor PO', 'nomorPo') . "<label>Vendor<select name=\"vendor\">$daftar</select></label></div>", 'Pesan part', 'kecil');
endif ?>
<?php if ($p['status'] === 1): ?><p class="redup">Menunggu vendor mengonfirmasi pengiriman.</p><?php endif ?>
<?php if ($p['status'] === 2) echo formAksi($k['id'], 'terima', $baris . '<label>Kode di label barang<input name="kode" required maxlength="40" autocomplete="off" placeholder="Pindai QR atau ketik kodenya"></label>', 'Part diterima', 'kecil') ?>
<?php if ($p['status'] === 3) echo formAksi($k['id'], 'pasang', $baris . unggahan('Foto part yang sudah terpasang', true), 'Part terpasang', 'kecil') ?>
<?php if ($p['status'] <= 2): ?>
<details><summary><?= $p['status'] === 2 ? 'Barang tidak sampai atau labelnya hilang?' : 'Batalkan part ini' ?></summary>
<?php if ($p['status'] === 2): ?><p class="kecil">Batalkan part ini supaya klaimnya bisa lanjut. Kalau butuh gantinya, ajukan lewat estimasi tambahan.</p><?php endif ?>
<?= formAksi($k['id'], 'batal', $baris . kolomCatatan('Alasan', true), 'Batalkan part', yakin: 'Part yang dibatalkan tidak bisa dipesan lagi dan harganya tidak bisa ditagih. Lanjutkan?') ?></details>
<?php endif ?>
<?php endif ?>
</div>
