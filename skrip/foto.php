<?php
// Menggambar foto pengganti untuk klaim contoh, karena foto kerusakan sungguhan tidak ada. Dipanggil dari skrip/klien.js.
declare(strict_types=1);

const LEBAR = 960;
const TINGGI = 720; // 4:3, sama dengan kotak foto di halaman klaim
const HALUS = 2; // digambar dua kali lebih besar lalu dikecilkan, supaya tepinya tidak bergerigi

const BADAN = [150, 470, 146, 400, 185, 360, 285, 270, 330, 255, 535, 255, 655, 353, 775, 377, 812, 407, 812, 470];
const JENDELA = [[232, 357, 305, 285, 408, 281, 408, 357], [424, 281, 528, 281, 622, 357, 424, 357]];
const TITIK = ['bemper' => [800, 443], 'lampu' => [785, 399], 'spion' => [630, 345], 'pintu' => [515, 415]];

function gambar(array $f): string
{
    $g = imagecreatetruecolor(LEBAR * HALUS, TINGGI * HALUS);
    $warna = fn(int $hex) => imagecolorallocate($g, $hex >> 16, $hex >> 8 & 255, $hex & 255);
    $bentuk = fn(array $titik, int $hex) => imagefilledpolygon($g, array_map(fn($n) => $n * HALUS, $titik), $warna($hex));
    $lingkaran = fn(int $x, int $y, int $garisTengah, int $hex) => imagefilledellipse($g, $x * HALUS, $y * HALUS, $garisTengah * HALUS, $garisTengah * HALUS, $warna($hex));
    $tulis = fn(string $teks, int $x, int $y, int $ukuran, int $hex, string $huruf = 'segoeui') => imagettftext($g, $ukuran * HALUS, 0, $x * HALUS, $y * HALUS, $warna($hex), getenv('WINDIR') . "/Fonts/$huruf.ttf", $teks);

    imagefill($g, 0, 0, $warna(0xE4E7EA));
    $bentuk([0, 540, LEBAR, 540, LEBAR, TINGGI, 0, TINGGI], 0xFFFFFF);
    $bentuk(BADAN, $f['mobil']);
    foreach (JENDELA as $kaca) $bentuk($kaca, 0xF4F6F8);
    foreach ([285, 675] as $x) {
        $lingkaran($x, 467, 112, 0x22282E);
        $lingkaran($x, 467, 50, 0xAEB6BD);
    }
    $bentuk([772, 385, 806, 403, 806, 417, 768, 407], 0xFFF1C2);

    [$x, $y] = TITIK[$f['titik']];
    imagesetthickness($g, 7 * HALUS);
    imagearc($g, $x * HALUS, $y * HALUS, 116 * HALUS, 116 * HALUS, 0, 360, $warna($f['tanda']));

    $tulis('FOTO SIMULASI', 40, 74, 28, 0x4A545E, 'segoeuib');
    $tulis($f['judul'], 40, 615, 36, 0x1C2127, 'segoeuib');
    $tulis($f['keterangan'], 40, 672, 24, 0x4A545E);

    $jadi = imagescale($g, LEBAR, TINGGI, IMG_BICUBIC);
    ob_start();
    imagejpeg($jadi, null, 88);
    return ob_get_clean();
}

echo json_encode(array_map(fn($f) => base64_encode(gambar($f)), json_decode(stream_get_contents(STDIN), true, flags: JSON_THROW_ON_ERROR)), JSON_THROW_ON_ERROR);
