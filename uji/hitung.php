<?php
// Dipanggil uji/php.js: menghitung dengan kode PHP yang dipakai web, lalu hasilnya dibandingkan di sana.
declare(strict_types=1);
require __DIR__ . '/../web/inti/awal.php';
require __DIR__ . '/../web/inti/fungsi.php';

$m = json_decode(stream_get_contents(STDIN), true, flags: JSON_THROW_ON_ERROR);
$rantai = new Blockchain(['alamat' => ['uji' => $m['alamat']], 'rpc' => ['uji' => $m['rpc']], 'kontrak' => $m['kontrak'], 'mode' => 'besu'], 'uji', $m['kunci'], sys_get_temp_dir());
(new ReflectionProperty($rantai, 'chainId'))->setValue($rantai, $m['chainId']);
/** Foto rebah dengan catatan EXIF "putar 90 derajat", seperti HP yang dipegang tegak. Setelah tegak, merahnya ada di kiri atas. */
function fotoHp(): string
{
    $g = imagecreatetruecolor(1600, 1200);
    imagefilledrectangle($g, 0, 900, 400, 1199, 0xFF0000);
    ob_start();
    imagejpeg($g);
    $exif = "Exif\0\0MM\0*\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01\0\x06\0\0\0\0\0\0";
    return substr_replace(ob_get_clean(), "\xff\xe1" . pack('n', strlen($exif) + 2) . $exif, 2, 0);
}
function kecilkanIsi(string $isi): ?array
{
    file_put_contents($lokasi = tempnam(sys_get_temp_dir(), 'foto'), $isi);
    $kecil = kecilkan($lokasi);
    unlink($lokasi);
    if ($kecil === null) return null;
    $g = imagecreatefromstring($kecil);
    return ['ukuran' => [imagesx($g), imagesy($g)], 'merahDiKiriAtas' => (imagecolorat($g, 9, 9) >> 16) > 200, 'merahDiKiriBawah' => (imagecolorat($g, 9, imagesy($g) - 9) >> 16) > 200];
}

$abi = new Abi(bacaJson('artifacts/contracts/VerifikasiKlaim.sol/VerifikasiKlaim.json')['abi']);

echo json_encode([
    'sandi' => array_map(fn($p) => $abi->sandiPanggilan($p[0], $p[1]), $m['panggilan']),
    'transaksi' => array_map(fn($t) => $rantai->tandaTanganiTransaksi($t['nonce'], $t['hargaGas'], $t['gas'], $m['kontrak'], $t['data']), $m['transaksi']),
    'pesan' => array_map($rantai->tandaTanganiPesan(...), $m['pesan']),
    'pemilik' => array_map(fn($t) => Blockchain::pulihkan($t[0], $t[1]), $m['tandaTangan']),
    'rentang' => Blockchain::potongRentang(1, 12_345),
    'angka' => array_map(function ($t) {
        try {
            return angka($t);
        } catch (Salah) {
            return null;
        }
    }, $m['angka']),
    'titik' => array_map(titik(...), $m['titik']),
    'password' => array_map(fn($p) => passwordCocok($p, $m['simpananPassword']), $m['cobaPassword']),
    'fotoKecil' => array_map(kecilkanIsi(...), [fotoHp(), substr(fotoHp(), 0, 300), '%PDF-1.7', "\x89PNG\r\n\x1a\n\0\0\0\rIHDR" . pack('NN', 30_000, 30_000) . "\x08\x02\0\0\0"]),
    'kirimWaktuPutus' => (function () use ($rantai) {
        try {
            $rantai->kirim('catatProduksi', '0x' . str_repeat('11', 32), []);
            return 'tercatat';
        } catch (Throwable $galat) {
            return $galat::class;
        }
    })(),
], JSON_THROW_ON_ERROR);
