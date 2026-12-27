<?php
// Halaman satu klaim: kepala, langkah, tombol aksi, jejak part, bukti, dan ringkasan di samping.
require_once __DIR__ . '/bagian.php';
$aktif = array_filter($jejak, fn($p) => $p['status'] !== 5);
$terpasang = count(array_filter($aktif, fn($p) => $p['status'] === 4));
$di = $k['status'] === 4 && $k['part_selesai'] === $k['jumlah_part'] ? 4 : [0, 1, 2, 0, 3, 3, 5, 4, 6, 5][$k['status']];
$jenisAlasan = [3 => J::Spk, 7 => J::HasilVerifikasi, 9 => J::HasilVerifikasi][$k['status']] ?? null;
$alasan = $jenisAlasan === null ? '' : array_find(array_reverse($dokumen), fn($d) => $d['jenis'] === $jenisAlasan && $d['data'])['data']['catatan'] ?? '';
$aksi = tampilan('aksi-klaim', compact('k', 'peran', 'usulan', 'tambahan', 'batas'));
?>
<div class="kepala"><?= plat($data) ?><div><h1><?= e($data['kendaraan'] ?? 'Data klaim belum diterima') ?></h1>
<p class="redup"><?= e($data['nomorKlaim'] ?? pendek($k['id'])) ?><?= !empty($data['tanggal']) ? ' · kejadian ' . e($data['tanggal']) : '' ?></p></div><?= lencana($k['status']) ?></div>
<ol class="tahapan"><?php foreach (['Estimasi', 'Survei', 'SPK', 'Part dan perbaikan', 'Tagihan', 'Verifikasi'] as $i => $t): ?><li class="<?= $i < $di ? 'sudah' : ($i === $di ? 'kini' : '') ?>"<?= $i === $di ? ' aria-current="step"' : '' ?>><?= $t ?></li><?php endforeach ?></ol>
<?php if ($alasan): ?><p class="pesan perhatian"><strong>Catatan asuransi:</strong> <?= e($alasan) ?></p><?php endif ?>

<div class="kolom"><div>
<?php if ($giliran && $giliran !== $peran): ?><p class="tunggu">Sekarang menunggu <strong><?= e($giliran) ?></strong>. Belum ada yang perlu kamu lakukan.</p><?php endif ?>
<?php if ($peran === 'bengkel' && $k['status'] === 4 && $giliran === 'bengkel' && $k['part_selesai'] < $k['jumlah_part']): ?><p class="tunggu"><strong>Giliran kamu.</strong> Selesaikan tiap part di bawah. Tagihan baru bisa dikirim setelah semuanya terpasang atau dibatalkan.</p><?php endif ?>
<?= $k['status'] !== 4 ? $aksi : '' ?>
<?php if ($jejak): ?>
<section class="kartu"><div class="baris"><h2>Jejak part</h2><span class="<?= $terpasang === count($aktif) ? 'cocok' : 'redup' ?>"><?= $aktif ? "$terpasang dari " . count($aktif) . ' terpasang' : 'Semua dibatalkan' ?></span></div>
<?php foreach ($jejak as $p) echo tampilan('part', compact('k', 'p', 'peran', 'vendor')) ?>
</section>
<?php endif ?>
<?= $k['status'] === 4 ? $aksi : '' ?>
<section class="kartu"><h2>Bukti</h2><?= tampilan('bukti', ['dokumen' => $dokumen]) ?></section>
</div><aside>
<section class="kartu"><h2>Nilai</h2><dl class="nilai"><dt>Estimasi</dt><dd><?= rupiah($k['nilai_estimasi']) ?></dd><dt>Disetujui</dt><dd><?= rupiah($k['nilai_disetujui']) ?></dd>
<?php if ($k['nilai_dibatalkan'] !== '0'): ?><dt>Part dibatalkan</dt><dd>-<?= rupiah($k['nilai_dibatalkan']) ?></dd><?php endif ?>
<dt>Tagihan</dt><dd><?= rupiah($k['nilai_tagihan']) ?></dd></dl></section>
<section class="kartu"><h2>Pihak</h2><dl><?php foreach (['bengkel', 'asuransi', 'adjuster'] as $p): ?><dt><?= ucfirst($p) ?></dt><dd><?= e(namaPihak($k[$p])) ?></dd><?php endforeach ?></dl></section>
<section class="kartu"><h2>Cocok dengan blockchain?</h2>
<?php if ($beda === null): ?><p class="berubah">Belum bisa dicek, blockchain tidak menjawab.</p>
<?php elseif (!$beda): ?><p class="cocok">Ya. Database lokal sama dengan catatan blockchain.</p>
<?php else: ?><p class="berubah">TIDAK cocok. Database lokal sudah diubah.</p><ul class="rapi"><?php foreach ($beda as $b): ?><li><?= e($b['nama']) ?>: lokal <?= e($b['lokal']) ?>, blockchain <?= e($b['rantai']) ?></li><?php endforeach ?></ul><?php endif ?></section>
<details class="kartu"><summary>Riwayat di blockchain</summary><ul class="rapi"><?php foreach ($riwayat as $r): ?><li><?= e($r['isi']) ?><div class="redup"><?= e(namaPihak($r['oleh'])) ?>, <?= waktu($r['waktu']) ?> · blok <?= e($r['blok']) ?> · <span class="kode"><?= e(pendek($r['tx'])) ?></span></div></li><?php endforeach ?></ul></details>
</aside></div>
