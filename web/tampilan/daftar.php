<?php
// Daftar klaim, dikelompokkan menurut siapa yang harus bergerak.
require_once __DIR__ . '/bagian.php';
$peran = saya()['peran'];
$kelompok = [
    ['Giliran Anda', array_filter($daftar, fn($k) => $k['giliran'] === $peran), 'Tidak ada yang perlu Anda kerjakan sekarang.'],
    ['Menunggu pihak lain', array_filter($daftar, fn($k) => $k['giliran'] && $k['giliran'] !== $peran), ''],
    ['Selesai', array_filter($daftar, fn($k) => !$k['giliran']), ''],
];
$satu = function (array $k) use ($peran) {
    [$jenis, $nilai] = match (true) {
        $k['status'] === 8 && $k['nilai_tagihan'] === '0' => ['', 'Tanpa tagihan'],
        $k['nilai_tagihan'] !== '0' => ['Tagihan', rupiah($k['nilai_tagihan'])],
        $k['nilai_disetujui'] !== '0' => ['Disetujui', rupiah($k['nilai_disetujui'])],
        default => ['Estimasi', rupiah($k['nilai_estimasi'])],
    };
    $siapa = isset($k[$k['giliran'] ?? '']) ? namaPihak($k[$k['giliran']]) : ucfirst((string) $k['giliran']); ?>
<li><a href="/klaim/<?= e($k['id']) ?>"><?= plat($k['data']) ?>
  <span class="siapa"><strong><?= e($k['data']['kendaraan'] ?? 'Data belum diterima') ?></strong><span class="redup"><?= implode(', ', array_filter([e($k['data']['nomorKlaim'] ?? ''), e($k['namaAsuransi'])])) ?></span></span>
  <span class="langkah"><?php if ($k['giliran'] === $peran): ?><strong><?= e($k['tugas']) ?></strong><?php elseif ($k['giliran']): ?><strong>Menunggu <?= e($siapa) ?></strong><span><?= e($k['tugas']) ?></span><?php else: ?><?= lencana($k['status']) ?><?php endif ?><span class="redup">Berubah <?= waktu($k['terbaru']) ?></span></span>
  <span class="uang"><strong><?= $nilai ?></strong><span class="redup"><?= $jenis ?></span></span></a></li>
<?php };
const TAMPIL_AWAL = 8;
?>
<div class="judul-halaman"><h1>Klaim</h1><?php if ($peran === 'bengkel'): ?><a class="utama" href="/klaim/baru">Ajukan klaim</a><?php endif ?></div>
<?php if ($beda): ?>
<div class="pesan salah"><p role="alert"><strong><?= count($beda) ?> klaim di database lokal tidak sama dengan blockchain.</strong> Datanya sudah diubah, dan yang benar adalah catatan blockchain. Klaimnya:
  <?php foreach ($beda as $b): ?><a href="/klaim/<?= e($b['id']) ?>"><?= e(array_find($daftar, fn($k) => $k['id'] === $b['id'])['data']['plat'] ?? pendek($b['id'])) ?></a> <?php endforeach ?></p>
<?= tombolSalinUlang() ?></div>
<?php endif ?>

<?php if ($jumlah === 0): ?>
<div class="kartu"><h2>Belum ada klaim</h2>
  <p><?php if ($peran === 'bengkel'): ?>Mulai dengan <a href="/klaim/baru">mengajukan klaim pertama</a>. Siapkan nomor polisi, foto kerusakan, dan daftar part.<?php else: ?>Klaim muncul di sini begitu bengkel mengajukannya.<?php endif ?></p>
  <p>Baru pertama kali? <a href="/panduan">Baca panduan singkatnya</a>.</p></div>
<?php return; endif ?>

<form class="cari" method="get" action="/" role="search">
  <label>Cari nomor polisi, nomor klaim, atau kendaraan<input type="search" name="cari" value="<?= e($cari) ?>"></label>
  <button class="polos">Cari</button><?php if ($cari !== ''): ?><a href="/">Tampilkan semua</a><?php endif ?>
</form>
<?php if ($cari !== '' && !$daftar): ?><p>Tidak ada klaim yang cocok dengan "<?= e($cari) ?>". Coba sebagian nomornya saja, misalnya 1234.</p><?php return; endif ?>

<?php $sudahBerjudul = false; foreach ($kelompok as [$judul, $isi, $kosong]): if (!$isi && ($kosong === '' || $cari !== '')) continue; $sisa = array_slice($isi, TAMPIL_AWAL); ?>
<section class="kelompok<?= $judul === 'Giliran Anda' && $isi ? ' giliranku' : '' ?>"><h2><?= $judul ?> <span class="hitung"><?= count($isi) ?></span></h2>
<?php if (!$isi): ?><p class="redup"><?= $kosong ?></p><?php else: ?>
<?php if (!$sudahBerjudul): $sudahBerjudul = true ?><div class="judul-kolom" aria-hidden="true"><span>Nomor polisi</span><span>Kendaraan</span><span>Status</span><span>Nilai</span></div><?php endif ?>
<ul class="klaim"><?php array_map($satu, array_slice($isi, 0, TAMPIL_AWAL)) ?></ul>
<?php if ($sisa): ?><details class="lagi"><summary>Tampilkan <?= count($sisa) ?> lainnya</summary><ul class="klaim"><?php array_map($satu, $sisa) ?></ul></details><?php endif ?>
<?php endif ?>
</section>
<?php endforeach ?>
