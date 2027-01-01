<?php
// Halaman pilih pihak. Tidak ada data atau kunci yang lewat sini, hanya tautan dan keadaan sistemnya.
declare(strict_types=1);

// Folder ini juga punya alamat otomatis dari Laragon (GSS_blockchain.test). Dari situ diantar ke alamat yang sebenarnya.
if ($_SERVER['SERVER_PORT'] !== '3000') {
    header('Location: http://localhost:3000/');
    exit;
}
if (parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) !== '/') kosong(404, 'Halaman tidak ada');

$pihak = [
    ['bengkel', 3001, '', 'Bengkel', 'Ajukan klaim, pesan dan pasang part, kirim tagihan'],
    ['adjuster', 3004, '', 'Adjuster', 'Survei kendaraan, daftarkan vendor'],
    ['asuransi-a', 3002, '', 'Asuransi A', 'Terbitkan SPK, periksa tagihan'],
    ['asuransi-b', 3003, '', 'Asuransi B', 'Terbitkan SPK, periksa tagihan'],
    ['vendor', 3004, '/vendor', 'Vendor part', 'Tanda tangani pengiriman, cetak label. Tanpa password'],
];

/** Hanya bertanya nomor jaringan: 20261 untuk Besu, yang lain simulasi. */
$nyala = null;
$curl = curl_init('http://127.0.0.1:8545');
curl_setopt_array($curl, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT_MS => 700, CURLOPT_TIMEOUT => 3, CURLOPT_PROXY => '', CURLOPT_HTTPHEADER => ['content-type: application/json'], CURLOPT_POSTFIELDS => '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}']);
$jawab = json_decode((string) curl_exec($curl), true);
if (isset($jawab['result'])) $nyala = hexdec($jawab['result']) === 20261 ? 'besu' : 'belajar';
$dipakai = is_file(AKAR . '/jaringan.json') ? bacaJson('jaringan.json')['mode'] : null;
$database = @fsockopen('127.0.0.1', 3306, timeout: 1) !== false;

$mulai = 'Klik dua kali "Mulai Sistem.bat" di folder project, tunggu sampai selesai, lalu muat ulang halaman ini.';
$masalah = match (true) {
    !SIAP => "Sistem belum disiapkan. $mulai",
    !$nyala => "Blockchain belum menyala. $mulai",
    !$database => "Database MySQL belum menyala. $mulai",
    $nyala !== $dipakai => "Blockchain yang menyala beda dengan yang dipakai web. $mulai",
    default => null,
};

header("Content-Security-Policy: default-src 'none'; style-src 'self'; img-src data:; frame-ancestors 'none'; base-uri 'none'");
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
?>
<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Verifikasi klaim perbaikan kendaraan</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="<?= aset('web.css') ?>">
</head>
<body>
<header class="atas"><div><strong class="merek">Verifikasi Klaim Perbaikan Kendaraan</strong></div></header>
<main>
  <h1>Pilih pihak untuk masuk</h1>
  <?php if ($masalah): ?><p class="pesan salah panjang" role="alert"><?= e($masalah) ?></p>
  <?php else: ?><p class="pengantar" role="status"><span class="cocok">Sistem siap.</span> Blockchain menyala (<?= $nyala === 'besu' ? 'Besu, 4 node' : 'simulasi, satu node' ?>), database menyala (MySQL).</p><?php endif ?>
  <ul class="klaim pintu">
    <?php foreach ($pihak as [$id, $port, $jalur, $judul, $isi]): ?>
    <li data-pihak="<?= $id ?>"><a href="http://localhost:<?= $port . $jalur ?>"><strong><?= $judul ?></strong><span><?= $isi ?></span><span class="ajak"><?= $id === 'vendor' ? 'Buka' : 'Masuk' ?></span></a></li>
    <?php endforeach ?>
  </ul>
  <section class="kartu panjang"><h2>Urutan satu klaim</h2>
  <ol class="alur"><li><strong>Bengkel</strong> mengajukan estimasi dan foto kerusakan.</li><li><strong>Adjuster</strong> menyurvei kendaraan.</li><li><strong>Asuransi</strong> menerbitkan SPK, izin untuk memperbaiki.</li><li><strong>Bengkel</strong> memesan part, <strong>vendor</strong> mengirimnya dengan label.</li><li><strong>Bengkel</strong> memasang part, lalu menagih.</li><li><strong>Asuransi</strong> memeriksa bukti dan memutuskan.</li></ol></section>
  <p class="redup panjang">Tiap pihak punya web, database, dan kuncinya sendiri. Yang menghubungkan mereka hanya blockchain. Ini purwarupa untuk skripsi, jadi semua klaim di dalamnya hanya simulasi.</p>
</main>
</body>
</html>
