<?php
// Halaman satu klaim: siapa yang harus bergerak, lalu perjalanannya dari awal sampai selesai.
require_once __DIR__ . '/bagian.php';
$ini = "/klaim/{$k['id']}";
$nilaiBeda = fn(string $nama, string $isi) => str_starts_with($nama, 'Nilai') || str_starts_with($nama, 'Harga') ? (titik($isi) === '' ? $isi : rupiah($isi)) : (anggotaPer()[$isi]['nama'] ?? $isi);
?>
<p class="kembali"><a href="/">Semua klaim</a></p>
<div class="kepala"><?= plat($data) ?><div><h1><?= e($data['kendaraan'] ?? 'Data klaim belum diterima') ?></h1>
<p class="redup"><?= e($data['nomorKlaim'] ?? pendek($k['id'])) ?><?= !empty($data['tanggal']) ? ', kejadian ' . e(tanggal($data['tanggal'])) : '' ?></p></div><?= lencana($k['status']) ?></div>

<?php if ($beda): ?>
<div class="pesan salah" role="alert"><p><strong>TIDAK cocok dengan blockchain.</strong> Data klaim ini di database lokal sudah diubah. Yang benar adalah catatan blockchain.</p>
<div class="gulir"><table><thead><tr><th>Yang beda</th><th>Database lokal</th><th>Blockchain</th></tr></thead><tbody>
<?php foreach ($beda as $b): ?><tr><td><?= e($b['nama']) ?></td><td><?= e($nilaiBeda($b['nama'], $b['lokal'])) ?></td><td><?= e($nilaiBeda($b['nama'], $b['rantai'])) ?></td></tr><?php endforeach ?>
</tbody></table></div>
<?= tombolSalinUlang($ini) ?></div>
<?php endif ?>

<?= tampilan('tugas', compact('k', 'peran', 'giliran', 'tugas', 'usulan', 'tambahan', 'batas', 'jejak', 'vendor', 'perjalanan', 'dokumen')) ?>

<div class="kolom">
<?= tampilan('perjalanan', compact('k', 'peran', 'giliran', 'perjalanan', 'jejak', 'dokumen')) ?>
<aside class="kartu ringkas">
<section><h2>Biaya</h2><dl class="nilai"><dt>Estimasi</dt><dd><?= rupiah($k['nilai_estimasi']) ?></dd><dt>Disetujui<?= lebihDari($k['nilai_disetujui'], $k['nilai_estimasi']) ? '<span class="redup">termasuk tambahan</span>' : '' ?></dt><dd><?= rupiah($k['nilai_disetujui']) ?></dd>
<?php if ($k['nilai_dibatalkan'] !== '0'): ?><dt>Part dibatalkan</dt><dd>-<?= rupiah($k['nilai_dibatalkan']) ?></dd><?php endif ?>
<dt>Tagihan</dt><dd><?= rupiah($k['nilai_tagihan']) ?></dd></dl></section>
<section><h2>Pihak</h2><dl><?php foreach (['bengkel', 'asuransi', 'adjuster'] as $p): ?><dt><?= ucfirst($p) ?></dt><dd><?= e(namaPihak($k[$p])) ?></dd><?php endforeach ?></dl></section>
<section><h2>Catatan blockchain</h2>
<?php if ($beda === null): ?><p class="berubah">Belum bisa dicocokkan, karena blockchain tidak menjawab.</p>
<?php elseif ($beda): ?><p class="berubah">TIDAK cocok. Bedanya ditulis di atas.</p>
<?php else: ?><p class="cocok">Cocok. Database lokal sama dengan catatan blockchain.</p><?php endif ?>
<details><summary>Riwayat transaksi</summary><ul class="rapi"><?php foreach ($riwayat as $r): ?><li><?= e($r['isi']) ?><div class="redup"><?= e(namaPihak($r['oleh'])) ?>, <?= waktu($r['waktu']) ?></div><div class="kode redup">blok <?= e($r['blok']) ?>, <?= e(pendek($r['tx'])) ?></div></li><?php endforeach ?></ul></details>
<details><summary>Sidik jari berkas (SHA-256)</summary><ul class="rapi"><?php foreach ($dokumen as $d): ?><li><?= e(JENIS[$d['jenis']]) ?><div class="kode redup"><?= e($d['hash']) ?></div></li><?php endforeach ?></ul></details></section>
</aside></div>
