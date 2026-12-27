<?php
// Berkas yang dicatat dalam satu langkah ditampilkan sebagai satu bukti.
$namaIsi = ['nomorKlaim' => 'Nomor klaim', 'nomorSpk' => 'Nomor SPK', 'nomorPo' => 'Nomor PO', 'nomorInvoice' => 'Nomor invoice', 'nomorSuratJalan' => 'Surat jalan', 'plat' => 'Nomor polisi', 'kendaraan' => 'Kendaraan', 'tanggal' => 'Tanggal kejadian', 'kerusakan' => 'Kerusakan', 'keputusan' => 'Keputusan', 'tahap' => 'Tahap', 'namaPart' => 'Part', 'nomorPart' => 'Nomor part', 'nomorSeri' => 'Nomor seri', 'jasa' => 'Jasa', 'catatan' => 'Catatan'];
$kelompok = [];
foreach ($dokumen as $d) $kelompok["{$d['jenis']},{$d['waktu']},{$d['oleh']}"][] = $d;
?>
<ul class="rapi">
<?php foreach ($kelompok as $isi):
    $d = $isi[0];
    $semuaKeadaan = array_column($isi, 'keadaan');
    [$kelas, $keadaan] = in_array('BERUBAH', $semuaKeadaan, true) ? ['berubah', 'Isi berubah'] : (in_array('belum ada', $semuaKeadaan, true) ? ['redup', 'Belum diterima'] : ['cocok', 'Asli']); ?>
<li><div class="baris"><strong><?= e(JENIS[$d['jenis']]) ?></strong><span class="<?= $kelas ?>"><?= $keadaan ?></span></div>
<div class="redup"><?= $d['jenis'] === J::SuratJalan ? 'Ditandatangani vendor, diteruskan' : 'Oleh' ?> <?= e(namaPihak($d['oleh'])) ?>, <?= waktu($d['waktu']) ?></div>
<?php foreach (array_filter(array_column($isi, 'data')) as $data): ?>
<dl><?php foreach ($namaIsi as $kunci => $label): if (empty($data[$kunci])) continue; ?><dt><?= $label ?></dt><dd><?= $kunci === 'jasa' ? rupiah($data[$kunci]) : e($data[$kunci]) ?></dd><?php endforeach ?>
<?php foreach (partDari($data) as $p): ?><dt>Part</dt><dd><?= e($p['nama']) ?> <?= !empty($p['nomor']) ? '(' . e($p['nomor']) . ')' : '' ?> <?= rupiah($p['harga']) ?></dd><?php endforeach ?></dl>
<?php endforeach ?>
<div class="foto"><?php foreach ($isi as $x): if ($x['data'] || !$x['nama']) continue; ?>
<?php if ($x['gambar']): ?><a href="/berkas/<?= e($x['hash']) ?>"><img src="/berkas/<?= e($x['hash']) ?>" alt="<?= e(JENIS[$d['jenis']] . ': ' . $x['nama']) ?>" width="132" height="99" loading="lazy"><?php if ($x['keadaan'] === 'BERUBAH'): ?><span class="berubah">Berubah</span><?php endif ?></a>
<?php else: ?><a class="berkas" href="/berkas/<?= e($x['hash']) ?>"><?= e($x['nama']) ?></a><?php endif ?>
<?php endforeach ?></div>
<details class="hash"><summary>Sidik jari berkas</summary><?php foreach ($isi as $x): ?><div class="kode"><?= e($x['hash']) ?></div><?php endforeach ?></details></li>
<?php endforeach ?>
</ul>
