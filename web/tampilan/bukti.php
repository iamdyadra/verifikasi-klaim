<?php
// Bukti dikelompokkan per tahap. Yang terbuka cuma yang dibutuhkan untuk langkah sekarang, atau yang isinya berubah.
require_once __DIR__ . '/bagian.php';
$namaIsi = ['nomorKlaim' => 'Nomor klaim', 'nomorSpk' => 'Nomor SPK', 'nomorPo' => 'Nomor PO', 'nomorInvoice' => 'Nomor invoice', 'nomorSuratJalan' => 'Surat jalan', 'plat' => 'Nomor polisi', 'kendaraan' => 'Kendaraan', 'tanggal' => 'Tanggal kejadian', 'kerusakan' => 'Kerusakan', 'keputusan' => 'Keputusan', 'tahap' => 'Tahap', 'namaPart' => 'Part', 'nomorPart' => 'Nomor part', 'nomorSeri' => 'Nomor seri', 'jasa' => 'Jasa', 'catatan' => 'Catatan'];
$tahap = [
    'Pengajuan' => [[J::DataKlaim, J::FotoKerusakan], [1, 2]],
    'Survei' => [[J::HasilSurvei], [2]],
    'SPK dan estimasi tambahan' => [[J::Spk, J::EstimasiTambahan], [3, 5]],
    'Pemesanan dan pemasangan part' => [[J::PesananPart, J::SuratJalan, J::FotoPasang], []],
    'Produksi' => [[J::FotoProduksi], []],
    'Tagihan dan verifikasi' => [[J::BuktiSelesai, J::HasilVerifikasi], [6, 7, 8, 9]],
];
$isiDokumen = fn(array $isi, string $keadaan) => count(array_filter($isi, fn($d) => $d['keadaan'] === $keadaan));
$nilaiIsi = fn(string $kunci, mixed $v) => match ($kunci) { 'jasa' => rupiah($v), 'tanggal' => e(tanggal($v)), default => e($v) };
$berubah = $isiDokumen($dokumen, 'BERUBAH');
$kurang = $isiDokumen($dokumen, 'belum ada');
?>
<div class="baris"><h2>Bukti</h2>
<?php if ($berubah): ?><span class="berubah"><?= $berubah ?> dari <?= count($dokumen) ?> berkas berubah</span>
<?php elseif ($kurang): ?><span class="redup"><?= $kurang ?> berkas belum diterima dari pihak lain</span>
<?php else: ?><span class="cocok">Semua <?= count($dokumen) ?> berkas asli</span><?php endif ?></div>
<?php foreach ($tahap as $judul => [$jenis, $buka]):
    $isiTahap = array_filter($dokumen, fn($d) => in_array($d['jenis'], $jenis, true));
    if (!$isiTahap) continue;
    $kelompok = [];
    foreach ($isiTahap as $d) $kelompok["{$d['jenis']},{$d['waktu']},{$d['oleh']}"][] = $d;
    $rusak = $isiDokumen($isiTahap, 'BERUBAH'); ?>
<details class="tahap"<?= $rusak || in_array($status, $buka, true) ? ' open' : '' ?>><summary><?= $judul ?> <span class="redup"><?= count($kelompok) ?> catatan</span><?php if ($rusak): ?> <span class="berubah">Isi berubah</span><?php endif ?></summary>
<ul class="rapi">
<?php foreach ($kelompok as $isi):
    $d = $isi[0];
    $semuaKeadaan = array_column($isi, 'keadaan');
    [$kelas, $keadaan] = in_array('BERUBAH', $semuaKeadaan, true) ? ['berubah', 'Isi berubah'] : (in_array('belum ada', $semuaKeadaan, true) ? ['redup', 'Belum diterima'] : ['cocok', 'Asli']); ?>
<li><div class="baris"><strong><?= e(JENIS[$d['jenis']]) ?></strong><span class="<?= $kelas ?>"><?= $keadaan ?></span></div>
<div class="redup"><?= $d['jenis'] === J::SuratJalan ? 'Ditandatangani vendor, diteruskan' : 'Oleh' ?> <?= e(namaPihak($d['oleh'])) ?>, <?= waktu($d['waktu']) ?></div>
<?php foreach (array_filter(array_column($isi, 'data')) as $data): ?>
<dl><?php foreach ($namaIsi as $kunci => $label): if (empty($data[$kunci])) continue; ?><dt><?= $label ?></dt><dd><?= $nilaiIsi($kunci, $data[$kunci]) ?></dd><?php endforeach ?>
<?php foreach (partDari($data) as $p): ?><dt>Part</dt><dd><?= e($p['nama']) ?> <?= !empty($p['nomor']) ? '(' . e($p['nomor']) . ')' : '' ?> <?= rupiah($p['harga']) ?></dd><?php endforeach ?></dl>
<?php endforeach ?>
<div class="foto"><?php foreach ($isi as $x) if (!$x['data'] && $x['nama']) echo foto($x['hash'], JENIS[$d['jenis']] . ': ' . $x['nama'], $x['gambar'], $x['keadaan'] === 'BERUBAH' ? '<span class="berubah">Berubah</span>' : '') ?></div></li>
<?php endforeach ?>
</ul>
<details class="hash"><summary>Sidik jari berkas (SHA-256)</summary><?php foreach ($isiTahap as $x): ?><div class="kode"><?= e(JENIS[$x['jenis']]) ?>: <?= e($x['hash']) ?></div><?php endforeach ?></details>
</details>
<?php endforeach ?>
