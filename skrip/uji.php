<?php
// Dipanggil skrip/uji-php.js: menghitung dengan kode PHP yang dipakai web, lalu hasilnya dibandingkan di sana.
declare(strict_types=1);
require __DIR__ . '/../web/awal.php';
require __DIR__ . '/../web/bantu.php';

$m = json_decode(stream_get_contents(STDIN), true, flags: JSON_THROW_ON_ERROR);
$rantai = new Rantai(['alamat' => ['uji' => $m['alamat']], 'rpc' => ['uji' => ''], 'kontrak' => $m['kontrak'], 'mode' => 'besu'], 'uji', $m['kunci'], sys_get_temp_dir());
(new ReflectionProperty($rantai, 'chainId'))->setValue($rantai, $m['chainId']);
$abi = new Abi(bacaJson('artifacts/contracts/VerifikasiKlaim.sol/VerifikasiKlaim.json')['abi']);

echo json_encode([
    'sandi' => array_map(fn($p) => $abi->sandiPanggilan($p[0], $p[1]), $m['panggilan']),
    'transaksi' => array_map(fn($t) => $rantai->tandaTanganiTransaksi($t['nonce'], $t['hargaGas'], $t['gas'], $m['kontrak'], $t['data']), $m['transaksi']),
    'pesan' => array_map($rantai->tandaTanganiPesan(...), $m['pesan']),
    'pemilik' => array_map(fn($t) => Rantai::pulihkan($t[0], $t[1]), $m['tandaTangan']),
    'rentang' => Rantai::potongRentang(1, 12_345),
    'angka' => array_map(function ($t) {
        try {
            return angka($t);
        } catch (Salah) {
            return null;
        }
    }, $m['angka']),
    'titik' => array_map(titik(...), $m['titik']),
], JSON_THROW_ON_ERROR);
