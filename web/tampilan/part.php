<?php
// Satu part seperti satu paket: sudah sampai mana, siapa yang memastikannya, dan fotonya.
require_once __DIR__ . '/bagian.php';
$l = $p['langkah'];
$batal = $p['status'] === 5;
$surat = $l[2]['data'] ?? [];
$keterangan = array_filter([e($p['rincian']['nomor'] ?? ''), e($p['namaVendor'] ?? '')
    , ...array_map(fn($label, $isi) => e($isi) === '' ? '' : "$label " . e($isi), ['pesanan', 'surat jalan', 'seri'], [$l[1]['data']['nomorPo'] ?? '', $surat['nomorSuratJalan'] ?? '', $surat['nomorSeri'] ?? ''])]);
$tahap = [['Disetujui', 'di SPK'], ['Dipesan', 'bengkel'], ['Dikirim', 'tanda tangan vendor'], ['Diterima', 'kode label cocok'], ['Terpasang', 'ada foto']];
// Part yang batal hanya menampilkan langkah yang sempat dilewatinya.
if ($batal) $tahap = array_filter($tahap, fn($i) => $i === 0 || isset($l[$i]), ARRAY_FILTER_USE_KEY);
$bukti = array_merge(...array_column($l, 'dokumen'));
?>
<div class="part">
<div class="baris"><h4><?= $p['baris'] + 1 ?>. <?= e($p['rincian']['nama'] ?? 'Rincian belum diterima') ?></h4><span class="harga<?= $batal ? ' coret' : '' ?>"><?= rupiah($p['harga']) ?></span></div>
<?php if ($keterangan): ?><p class="redup"><?= implode(' · ', $keterangan) ?></p><?php endif ?>
<ol class="jejak"><?php foreach ($tahap as $i => [$nama, $cara]): $sudah = $batal || $i <= $p['status']; ?><li<?= $sudah ? ' class="lewat"' : '' ?>><strong><?= $nama ?></strong><span><?= $cara ?></span><?= isset($l[$i]) ? '<span>' . waktu($l[$i]['waktu'], tahun: false) . '</span>' : '' ?></li><?php endforeach ?>
<?php if ($batal): ?><li class="putus"><strong>Dibatalkan</strong><span>bengkel</span><?= isset($l[5]) ? '<span>' . waktu($l[5]['waktu'], tahun: false) . '</span>' : '' ?></li><?php endif ?></ol>
<?php if ($batal): ?><p>Alasan: <?= e($l[5]['data']['catatan'] ?? 'belum diterima dari bengkel') ?><br>Harganya tidak boleh ditagih.</p><?php endif ?>
<?= in_array('BERUBAH', array_column($bukti, 'keadaan'), true) ? '<p class="berubah">Isi berubah</p>' : '' ?>
<?= fotoBukti($bukti) ?>
</div>
