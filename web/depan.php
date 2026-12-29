<?php
// Halaman pilih pihak. Tidak ada data atau kunci yang lewat sini, cuma tautan dan keadaan blockchain.
declare(strict_types=1);

// Folder ini juga punya alamat otomatis dari Laragon (GSS_blockchain.test). Dari situ diantar ke alamat yang sebenarnya.
if ($_SERVER['SERVER_PORT'] !== '3000') {
    header('Location: http://localhost:3000/');
    exit;
}
if (parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) !== '/') kosong(404, 'Halaman tidak ada');

$peran = [
    ['bengkel', 3001, '', 'Bengkel', 'Ajukan klaim, pesan dan pasang part, kirim tagihan'],
    ['adjuster', 3004, '', 'Adjuster', 'Survei kendaraan, daftarkan vendor'],
    ['asuransi', 3002, '', 'Asuransi A', 'Terbitkan SPK, verifikasi tagihan'],
    ['asuransi', 3003, '', 'Asuransi B', 'Terbitkan SPK, verifikasi tagihan'],
    ['vendor', 3004, '/vendor', 'Vendor part', 'Tanda tangani pengiriman, cetak label. Tanpa password'],
];

/** Cuma bertanya nomor jaringan: 20261 untuk Besu, yang lain simulasi. */
$nyala = null;
$curl = curl_init('http://127.0.0.1:8545');
curl_setopt_array($curl, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT_MS => 700, CURLOPT_TIMEOUT => 3, CURLOPT_PROXY => '', CURLOPT_HTTPHEADER => ['content-type: application/json'], CURLOPT_POSTFIELDS => '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}']);
$jawab = json_decode((string) curl_exec($curl), true);
if (isset($jawab['result'])) $nyala = hexdec($jawab['result']) === 20261 ? 'besu' : 'belajar';
$dipakai = is_file(AKAR . '/jaringan.json') ? bacaJson('jaringan.json')['mode'] : null;
$nama = ['besu' => 'Besu, 4 node', 'belajar' => 'simulasi, satu node'];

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
<link rel="stylesheet" href="/aset/web.css">
</head>
<body>
<header class="atas"><div><strong class="pihak">Verifikasi klaim kendaraan</strong></div></header>
<main>
  <h1>Mau masuk sebagai siapa?</h1>
  <p class="pengantar">Satu klaim dikerjakan bergantian oleh beberapa pihak. Pilih salah satu untuk membuka webnya.</p>
  <?php if (!SIAP): ?><p class="pesan salah panjang" role="alert">Sistem belum disiapkan. Klik dua kali "Mulai Sistem.bat" di folder project, lalu muat ulang halaman ini.</p>
  <?php elseif (!$nyala): ?><p class="pesan salah panjang" role="alert">Blockchain belum menyala. Buka Docker Desktop, tunggu sekitar satu menit, lalu muat ulang halaman ini. Kalau tetap mati, klik dua kali "Mulai Sistem.bat".</p>
  <?php elseif ($nyala !== $dipakai): ?><p class="pesan salah panjang" role="alert">Blockchain yang menyala beda dengan yang dipakai web. Klik dua kali "Mulai Sistem.bat" untuk menyamakannya.</p>
  <?php else: ?><p class="pesan panjang" role="status">Blockchain menyala (<?= $nama[$nyala] ?>).</p><?php endif ?>
  <ul class="klaim pintu">
    <?php foreach ($peran as [$p, $port, $jalur, $judul, $isi]): ?>
    <li data-peran="<?= $p ?>"><a href="http://localhost:<?= $port . $jalur ?>"><strong><?= $judul ?></strong><span><?= $isi ?></span></a></li>
    <?php endforeach ?>
  </ul>
  <section class="kartu panjang"><h2>Urutan satu klaim</h2>
  <ol class="alur"><li><strong>Bengkel</strong> mengajukan estimasi dan foto kerusakan.</li><li><strong>Adjuster</strong> menyurvei kendaraan.</li><li><strong>Asuransi</strong> menerbitkan SPK, izin untuk memperbaiki.</li><li><strong>Bengkel</strong> memesan part, <strong>vendor</strong> mengirimnya dengan label.</li><li><strong>Bengkel</strong> memasang part, lalu menagih.</li><li><strong>Asuransi</strong> memeriksa bukti dan memutuskan.</li></ol></section>
  <p class="redup">Tiap pihak punya web, database, dan kuncinya sendiri. Yang menghubungkan mereka cuma blockchain. Password empat web pertama ada di berkas rahasia/password.txt.</p>
</main>
</body>
</html>
