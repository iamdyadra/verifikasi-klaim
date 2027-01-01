<?php
// Perjalanan klaim seperti lacak paket: siapa, kapan, dan buktinya, dari yang pertama sampai yang belum terjadi.
require_once __DIR__ . '/bagian.php';
$hitung = fn(string $keadaan) => count(array_filter($dokumen, fn($d) => $d['keadaan'] === $keadaan));
[$berubah, $kurang] = [$hitung('BERUBAH'), $hitung('belum ada')];
$aktif = array_filter($jejak, fn($p) => $p['status'] !== 5);
$terpasang = count(array_filter($aktif, fn($p) => $p['status'] === 4));
$tagihanAkhir = array_find(array_reverse($perjalanan), fn($p) => ($p['langkah']['status'] ?? null) === 6);
$siapa = isset($k[$giliran ?? '']) ? namaPihak($k[$giliran]) : (string) $giliran;

$isi = function (array $l, string $nilai = '') { $d = $l['data']; $nilai = $nilai ?: rincianNilai($d); ?>
<p class="redup"><?= e(namaPihak($l['oleh'])) ?>, <?= waktu($l['waktu']) ?><?= $l['dokumen'] ? ' · ' . keadaanBukti($l['dokumen']) : '' ?></p>
<?php $teks = array_filter(['Nomor SPK' => e($d['nomorSpk'] ?? ''), 'Nomor invoice' => e($d['nomorInvoice'] ?? ''), 'Kerusakan' => e($d['kerusakan'] ?? ''), 'Nilai' => $nilai, 'Catatan' => e($d['catatan'] ?? '')]);
if ($teks): ?><dl><?php foreach ($teks as $label => $t): ?><dt><?= $label ?></dt><dd><?= $t ?></dd><?php endforeach ?></dl><?php endif ?>
<?= fotoBukti($l['dokumen']) ?>
<?php } ?>
<section class="kartu" id="perjalanan"><div class="baris"><h2>Perjalanan klaim</h2>
<?php if ($berubah): ?><span class="berubah"><?= $berubah ?> dari <?= count($dokumen) ?> berkas berubah</span>
<?php elseif ($kurang): ?><span class="redup"><?= $kurang ?> berkas belum diterima dari pihak lain</span>
<?php else: ?><span class="cocok">Semua <?= count($dokumen) ?> berkas asli</span><?php endif ?></div>
<ol class="lacak">
<?php foreach ($perjalanan as $p): ?>
<li class="<?= $p['keadaan'] ?>"<?= $p['keadaan'] === 'kini' ? ' aria-current="step"' : '' ?>>
<h3><?= e($p['judul']) ?></h3>
<?php if ($p['keadaan'] === 'kini'): ?><p class="sekarang">Sekarang: <?= $giliran === $peran ? 'giliran Anda' : 'menunggu ' . e($siapa) ?></p>
<?php elseif ($p['keadaan'] === 'nanti'): ?><p class="redup">oleh <?= e(namaPihak($k[$p['peran']])) ?></p><?php endif ?>
<?php if ($p['langkah']) $isi($p['langkah'], $p === $tagihanAkhir ? rupiah($k['nilai_tagihan']) : '') ?>
<?php if ($p['pekerjaan'] !== null): ?>
<?php if ($jejak): ?>
<p class="<?= $aktif && $terpasang === count($aktif) ? 'cocok' : 'redup' ?>"><?= $aktif ? "$terpasang dari " . count($aktif) . ' terpasang' : 'Semua dibatalkan' ?></p>
<?php foreach ($jejak as $satu) echo tampilan('part', ['p' => $satu]) ?>
<?php endif ?>
<?php foreach (array_filter($p['pekerjaan'], fn($l) => $l['part'] === null) as $l): ?>
<div class="catatan"><h4><?= $l['status'] === 5 ? 'Estimasi tambahan diajukan' : ($l['status'] === 4 ? e($l['data']['keputusan'] ?? 'Tambahan diputuskan') : 'Foto produksi' . (e($l['data']['tahap'] ?? '') === '' ? '' : ': ' . e($l['data']['tahap']))) ?></h4><?php $isi($l) ?></div>
<?php endforeach ?>
<?php endif ?>
</li>
<?php endforeach ?>
</ol></section>
