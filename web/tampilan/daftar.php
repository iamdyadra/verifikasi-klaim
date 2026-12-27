<?php
// Daftar klaim, dikelompokkan menurut siapa yang harus bergerak.
require_once __DIR__ . '/bagian.php';
$peran = saya()['peran'];
$tugas = [1 => 'Survei kendaraan', 'Putuskan SPK', 'Ajukan ulang estimasi', 'Kerjakan part dan perbaikan', 'Putuskan tambahan', 'Verifikasi tagihan', 'Lengkapi bukti'];
$kelompok = [
    ['Giliran kamu', array_filter($daftar, fn($k) => $k['giliran'] === $peran), 'Tidak ada yang perlu kamu kerjakan sekarang.'],
    ['Menunggu pihak lain', array_filter($daftar, fn($k) => $k['giliran'] && $k['giliran'] !== $peran), ''],
    ['Selesai', array_filter($daftar, fn($k) => !$k['giliran']), ''],
];
?>
<?php if ($beda): ?>
<p class="pesan salah" role="alert"><?= count($beda) ?> klaim di database lokal tidak sama dengan blockchain:
  <?php foreach ($beda as $b): ?><a href="/klaim/<?= e($b['id']) ?>"><?= e(pendek($b['id'])) ?></a> <?php endforeach ?></p>
<?php endif ?>

<?php if ($jumlah === 0): ?>
<div class="kartu"><p>Belum ada klaim.
  <?php if ($peran === 'bengkel'): ?><a href="/klaim/baru">Ajukan klaim pertama</a>.<?php else: ?>Klaim muncul di sini begitu bengkel mengajukannya.<?php endif ?></p></div>
<?php return; endif ?>

<form class="cari" method="get" action="/" role="search">
  <label>Cari nomor polisi, nomor klaim, atau kendaraan<input type="search" name="cari" value="<?= e($cari) ?>"></label>
  <button class="polos">Cari</button><?php if ($cari !== ''): ?><a href="/">Tampilkan semua</a><?php endif ?>
</form>
<?php if ($cari !== '' && !$daftar): ?><p>Tidak ada klaim yang cocok dengan "<?= e($cari) ?>".</p><?php return; endif ?>

<?php foreach ($kelompok as [$judul, $isi, $kosong]): if (!$isi && ($kosong === '' || $cari !== '')) continue; ?>
<section class="kelompok"><h2><?= $judul ?> <span class="redup"><?= count($isi) ?></span></h2>
<?php if (!$isi): ?><p class="redup"><?= $kosong ?></p><?php else: ?>
<ul class="klaim">
<?php foreach ($isi as $k):
    [$jenis, $nilai] = $k['nilai_tagihan'] !== '0' ? ['Tagihan', $k['nilai_tagihan']] : ($k['nilai_disetujui'] !== '0' ? ['Disetujui', $k['nilai_disetujui']] : ['Estimasi', $k['nilai_estimasi']]); ?>
<li><a href="/klaim/<?= e($k['id']) ?>"><?= plat($k['data']) ?>
  <span class="siapa"><strong><?= e($k['data']['kendaraan'] ?? 'Data belum diterima') ?></strong><span class="redup"><?= e(implode(' · ', array_filter([$k['data']['nomorKlaim'] ?? '', $k['namaAsuransi']]))) ?></span></span>
  <span class="uang"><strong><?= rupiah($nilai) ?></strong><span class="redup"><?= $jenis ?></span></span>
  <span class="langkah"><?= lencana($k['status']) ?><span class="redup"><?= e($k['giliran'] === $peran ? $tugas[$k['status']] : ($k['giliran'] ? "Menunggu {$k['giliran']}" : '')) ?></span></span></a></li>
<?php endforeach ?>
</ul>
<?php endif ?>
</section>
<?php endforeach ?>
