<?php
// Halaman satu klaim: kepala, langkah, tombol aksi, jejak part, bukti, dan ringkasan di samping.
require_once __DIR__ . '/bagian.php';
$aktif = array_filter($jejak, fn($p) => $p['status'] !== 5);
$terpasang = count(array_filter($aktif, fn($p) => $p['status'] === 4));
$di = $k['status'] === 4 && $k['part_selesai'] === $k['jumlah_part'] ? 4 : [0, 1, 2, 0, 3, 3, 5, 4, 6, 5][$k['status']];
$jenisAlasan = [3 => J::Spk, 7 => J::HasilVerifikasi, 9 => J::HasilVerifikasi][$k['status']] ?? null;
$alasan = $jenisAlasan === null ? '' : array_find(array_reverse($dokumen), fn($d) => $d['jenis'] === $jenisAlasan && $d['data'])['data']['catatan'] ?? '';
$gambar = array_column(array_filter($dokumen, fn($d) => $d['gambar']), 'hash');
$isiAksi = compact('k', 'peran', 'usulan', 'tambahan', 'batas');
$aksi = fn(bool $lain) => tampilan('aksi-klaim', $isiAksi + ['lain' => $lain]);
$siapa = $giliran && isset($k[$giliran]) ? namaPihak($k[$giliran]) : ucfirst((string) $giliran);
?>
<p class="kembali"><a href="/">Semua klaim</a></p>
<div class="kepala"><?= plat($data) ?><div><h1><?= e($data['kendaraan'] ?? 'Data klaim belum diterima') ?></h1>
<p class="redup"><?= e($data['nomorKlaim'] ?? pendek($k['id'])) ?><?= !empty($data['tanggal']) ? ' · kejadian ' . e(tanggal($data['tanggal'])) : '' ?></p></div><?= lencana($k['status']) ?></div>
<ol class="tahapan"><?php foreach (['Estimasi' => 'bengkel', 'Survei' => 'adjuster', 'SPK' => 'asuransi', 'Part dan perbaikan' => 'bengkel dan vendor', 'Tagihan' => 'bengkel', 'Verifikasi' => 'asuransi'] as $t => $oleh): $i = ($i ?? -1) + 1; ?><li class="<?= $i < $di ? 'sudah' : ($i === $di ? 'kini' : '') ?>"<?= $i === $di ? ' aria-current="step"' : '' ?>><?= $t ?><span><?= $oleh ?></span></li><?php endforeach ?></ol>

<?php if ($giliran === $peran): ?>
<div class="sekarang giliranku"><strong>Giliran kamu</strong><p><?= e($tugas) ?>.<?php if ($k['status'] === 4 && $k['part_selesai'] < $k['jumlah_part']): ?> Tagihan baru bisa dikirim setelah semua part terpasang atau dibatalkan.<?php endif ?></p></div>
<?php elseif ($giliran): ?>
<div class="sekarang"><strong>Menunggu <?= e($siapa) ?></strong><p>Yang ditunggu: <?= e(lcfirst($tugas)) ?>. Belum ada yang perlu kamu lakukan. Halaman ini memberi tahu kalau ada perubahan.</p></div>
<?php else: ?>
<div class="sekarang"><strong><?= $k['status'] === 8 ? 'Klaim selesai' : 'Klaim ditolak asuransi' ?></strong><p><?= $k['status'] === 8 ? ($k['nilai_tagihan'] === '0' ? 'Ditutup tanpa tagihan.' : 'Tagihan ' . rupiah($k['nilai_tagihan']) . ' sudah diverifikasi asuransi.') : 'Klaim ini tidak bisa ditagih lagi.' ?></p></div>
<?php endif ?>
<?php if ($alasan): ?><p class="pesan perhatian"><strong>Catatan asuransi:</strong> <?= e($alasan) ?></p><?php endif ?>

<div class="kolom"><div>
<?= $aksi(false) ?>
<?php if ($jejak): ?>
<section class="kartu" id="part"><div class="baris"><h2>Jejak part</h2><span class="<?= $terpasang === count($aktif) ? 'cocok' : 'redup' ?>"><?= $aktif ? "$terpasang dari " . count($aktif) . ' terpasang' : 'Semua dibatalkan' ?></span></div>
<?php foreach ($jejak as $p) echo tampilan('part', compact('k', 'p', 'peran', 'vendor', 'gambar')) ?>
</section>
<?php endif ?>
<?= $aksi(true) ?>
<section class="kartu" id="bukti"><?= tampilan('bukti', ['dokumen' => $dokumen, 'status' => $k['status']]) ?></section>
</div><aside>
<section class="kartu"><h2>Nilai</h2><dl class="nilai"><dt>Estimasi</dt><dd><?= rupiah($k['nilai_estimasi']) ?></dd><dt>Disetujui<?= lebihDari($k['nilai_disetujui'], $k['nilai_estimasi']) ? '<span class="redup">termasuk tambahan</span>' : '' ?></dt><dd><?= rupiah($k['nilai_disetujui']) ?></dd>
<?php if ($k['nilai_dibatalkan'] !== '0'): ?><dt>Part dibatalkan</dt><dd>-<?= rupiah($k['nilai_dibatalkan']) ?></dd><?php endif ?>
<dt>Tagihan</dt><dd><?= rupiah($k['nilai_tagihan']) ?></dd></dl></section>
<section class="kartu"><h2>Pihak</h2><dl><?php foreach (['bengkel', 'asuransi', 'adjuster'] as $p): ?><dt><?= ucfirst($p) ?></dt><dd><?= e(namaPihak($k[$p])) ?></dd><?php endforeach ?></dl></section>
<section class="kartu"><h2>Cocok dengan blockchain?</h2>
<?php if ($beda === null): ?><p class="berubah">Belum bisa dicek, blockchain tidak menjawab.</p>
<?php elseif (!$beda): ?><p class="cocok">Ya. Database lokal sama dengan catatan blockchain.</p>
<?php else: ?><p class="berubah">TIDAK cocok. Database lokal sudah diubah.</p><ul class="rapi"><?php foreach ($beda as $b): ?><li><?= e($b['nama']) ?>: lokal <?= e($b['lokal']) ?>, blockchain <?= e($b['rantai']) ?></li><?php endforeach ?></ul><?php endif ?></section>
<details class="kartu"><summary>Riwayat di blockchain</summary><ul class="rapi"><?php foreach ($riwayat as $r): ?><li><?= e($r['isi']) ?><div class="redup"><?= e(namaPihak($r['oleh'])) ?>, <?= waktu($r['waktu']) ?> · blok <?= e($r['blok']) ?> · <span class="kode"><?= e(pendek($r['tx'])) ?></span></div></li><?php endforeach ?></ul></details>
</aside></div>
