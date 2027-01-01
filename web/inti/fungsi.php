<?php
// Alat bantu yang dipakai halaman, aksi, dan tampilan.
declare(strict_types=1);

// ------------------------------------------------------------- Milik siapa
// Apache menentukan pihaknya lewat SetEnv di laragon/klaim.conf. Satu alamat web, satu pihak.

function idSaya(): string
{
    return (string) ($_SERVER['PIHAK'] ?? '');
}
function saya(): array
{
    return ANGGOTA[idSaya()];
}
function rahasiaSaya(): array
{
    static $r;
    return $r ??= bacaJson('rahasia/rahasia.json')['anggota'][idSaya()];
}
function jaringan(): array
{
    static $j;
    return $j ??= bacaJson('jaringan.json');
}
function simpan(): Database
{
    static $s;
    return $s ??= new Database(jaringan(), idSaya(), rahasiaSaya()['sandiDatabase'] ?? '');
}
function rantai(): Blockchain
{
    static $r;
    return $r ??= new Blockchain(jaringan(), idSaya(), rahasiaSaya()['kunci'], simpan()->folder);
}
function sinkron(): Sinkron
{
    static $s;
    return $s ??= new Sinkron(rantai(), simpan());
}

/** @return array<string, array> alamat blockchain => data anggota */
function anggotaPer(): array
{
    static $a;
    if ($a === null) foreach (jaringan()['alamat'] as $id => $alamat) $a[$alamat] = ANGGOTA[$id] + ['alamat' => $alamat];
    return $a;
}
function denganPeran(string $peran): array
{
    return array_filter(anggotaPer(), fn($a) => $a['peran'] === $peran);
}
function vendorDari(string $alamat): ?array
{
    return simpan()->satu('SELECT * FROM vendor WHERE alamat = ?', $alamat);
}
function namaPihak(string $alamat): string
{
    return anggotaPer()[$alamat]['nama'] ?? vendorDari($alamat)['nama'] ?? $alamat;
}

// ------------------------------------------------------------------ Teks

/** Mengamankan teks sebelum ditulis ke HTML (anti XSS). SEMUA data di tampilan harus lewat sini. */
function e(mixed $teks): string
{
    return is_scalar($teks) ? htmlspecialchars((string) $teks, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') : '';
}
function titik(mixed $angka): string
{
    return is_scalar($angka) && preg_match('/^\d+$/', (string) $angka) ? preg_replace('/\B(?=(\d{3})+$)/', '.', ltrim((string) $angka, '0')) : '';
}
function rupiah(mixed $angka): string
{
    $t = titik($angka);
    return $t === '' ? '-' : "Rp$t";
}
function waktu(int $detik, bool $tahun = true): string
{
    $bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    return date('j ', $detik) . $bulan[(int) date('n', $detik) - 1] . date($tahun ? ' Y, H.i' : ', H.i', $detik);
}

/** Tanggal dari isian form, 2026-12-20 menjadi 20 Des 2026. */
function tanggal(mixed $teks): string
{
    $t = is_string($teks) ? DateTime::createFromFormat('!Y-m-d', $teks) : false;
    return $t ? substr(waktu($t->getTimestamp()), 0, -7) : (is_scalar($teks) ? (string) $teks : '');
}

// --------------------------------------------------------------- Rupiah
// Dihitung dengan gmp, karena nilai di blockchain boleh lebih besar dari yang muat di angka PHP.

/** Yang bukan angka dihitung nol, supaya halamannya tetap terbuka walau isi database lokal dirusak orang. */
function bulat(mixed $angka): GMP
{
    return gmp_init(is_scalar($angka) && preg_match('/^\d+$/D', (string) $angka) ? (string) $angka : '0', 10);
}
function jumlahkan(mixed ...$nilai): string
{
    return gmp_strval(array_reduce($nilai, fn($t, $n) => gmp_add($t, bulat($n)), gmp_init(0)));
}
function lebihDari(string $a, string $b): bool
{
    return gmp_cmp(bulat($a), bulat($b)) > 0;
}

// ------------------------------------------------------------- Isian form

function angka(mixed $teks, string $label = 'Nilai rupiah'): string
{
    $isi = preg_replace(['/^\s*Rp/i', '/\s/'], '', is_string($teks) ? $teks : '');
    // Titik hanya boleh memisahkan ribuan. Tanpa cek ini, "4.5" terbaca 45 rupiah.
    if (preg_match('/^\d{1,3}(\.\d{3})+$/D', $isi)) $isi = str_replace('.', '', $isi);
    if (!preg_match('/^[1-9]\d{0,14}$/D', $isi)) throw new Salah("$label harus angka bulat, contoh 4.500.000.");
    return $isi;
}
function teks(string $kunci, bool $wajib = true): string
{
    $isi = is_string($_POST[$kunci] ?? null) ? trim($_POST[$kunci]) : '';
    if (!mb_check_encoding($isi, 'UTF-8')) throw new Salah('Ada huruf yang tidak dikenali di isian.');
    if ($wajib && $isi === '') throw new Salah('Masih ada isian yang kosong.');
    return $isi;
}
/** Browser sudah membatasi tanggalnya, tapi batas di browser bisa dilewati. */
function tanggalKejadian(): string
{
    $isi = teks('tanggal');
    $t = DateTimeImmutable::createFromFormat('!Y-m-d', $isi);
    if (!$t || $t->format('Y-m-d') !== $isi) throw new Salah('Tanggal kejadian tidak ada di kalender. Pilih lagi tanggalnya.');
    if ($isi > date('Y-m-d')) throw new Salah('Tanggal kejadian tidak boleh lewat dari hari ini.');
    return $isi;
}
function catatan(): string
{
    return teks('catatan', false);
}
function nomorBaris(): int
{
    if (!preg_match('/^\d{1,3}$/D', teks('baris', false))) throw new Salah('Part tidak dikenal.');
    return (int) $_POST['baris'];
}

/** Daftar part dan biaya dari form. Baris yang kosong dilewati. */
function rincianBiaya(): array
{
    $kolom = fn(string $k) => array_map(fn($v) => is_string($v) && mb_check_encoding($v, 'UTF-8') ? trim($v) : '', array_values((array) ($_POST[$k] ?? [])));
    [$nama, $nomor, $harga] = array_map($kolom, ['partNama', 'partNomor', 'partHarga']);
    $part = [];
    foreach ($nama as $i => $n) {
        [$no, $h] = [strtoupper($nomor[$i] ?? ''), $harga[$i] ?? ''];
        if ("$n$no$h" === '') continue;
        if ($n === '') throw new Salah('Ada part yang belum diberi nama.');
        $part[] = ['nama' => $n, 'nomor' => $no, 'harga' => angka($h, "Harga part \"$n\"")];
    }
    $jasa = teks('jasa', false) === '' ? '0' : angka($_POST['jasa'], 'Biaya jasa');
    $total = jumlahkan($jasa, ...array_column($part, 'harga'));
    if ($total === '0') throw new Salah('Isi biaya jasa atau minimal satu part.');
    return ['part' => $part, 'jasa' => $jasa, 'total' => $total];
}

// ----------------------------------------------------------------- Berkas

const JSON_MIME = 'application/json';

/** Jenis file dilihat dari isinya, bukan dari nama atau pengakuan browser. */
function jenisBerkas(string $awal): ?string
{
    return match (true) {
        str_starts_with($awal, "\xff\xd8\xff") => 'image/jpeg',
        str_starts_with($awal, "\x89PNG\r\n\x1a\n") => 'image/png',
        str_starts_with($awal, 'RIFF') && substr($awal, 8, 4) === 'WEBP' => 'image/webp',
        str_starts_with($awal, '%PDF-') => 'application/pdf',
        default => null,
    };
}

/** Foto dari kamera HP bisa 12 juta titik, padahal di halaman hanya jadi kotak kecil. Null kalau gambarnya tidak bisa dikecilkan. */
function kecilkan(string $lokasi): ?string
{
    [$lebar, $tinggi] = @getimagesize($lokasi) ?: [0, 0];
    // Membuka gambar perlu 4 byte memori per titik, jadi yang raksasa ditolak sebelum dibuka.
    if (!$lebar || $lebar * $tinggi > 60_000_000) return null;
    $asli = @imagecreatefromstring((string) file_get_contents($lokasi));
    if (!$asli) return null;
    $skala = min(1, 264 / min($lebar, $tinggi)); // dua kali ukuran kotaknya, supaya tetap tajam di layar HP
    [$l, $t] = [(int) ceil($lebar * $skala), (int) ceil($tinggi * $skala)];
    // Dikecilkan kasar dulu, baru dihaluskan. Kalau langsung dihaluskan, satu foto 12 juta titik makan setengah detik.
    if ($lebar > $l * 4) $asli = imagescale($asli, $l * 4, $t * 4, IMG_NEAREST_NEIGHBOUR);
    $kecil = imagecreatetruecolor($l, $t);
    imagefill($kecil, 0, 0, 0xFFFFFF); // bagian PNG yang tembus pandang jadi putih
    imagecopyresampled($kecil, $asli, 0, 0, 0, 0, $l, $t, imagesx($asli), imagesy($asli));
    // Kamera HP menyimpan foto rebah, lalu mencatat arah tegaknya di EXIF.
    $putar = [3 => 180, 6 => 270, 8 => 90][(@exif_read_data($lokasi) ?: [])['Orientation'] ?? 1] ?? 0;
    if ($putar) $kecil = imagerotate($kecil, $putar, 0);
    ob_start();
    imagejpeg($kecil, null, 78);
    return ob_get_clean();
}

/** @return array<array{nama: string, isi: string}> */
function berkasKiriman(): array
{
    $f = $_FILES['berkas'] ?? null;
    $hasil = [];
    foreach ((array) ($f['error'] ?? []) as $i => $galat) {
        if ($galat === UPLOAD_ERR_NO_FILE) continue;
        $ukuran = ((array) $f['size'])[$i];
        if ($galat !== UPLOAD_ERR_OK || $ukuran > 10 * 1024 * 1024 || count($hasil) >= 10) throw new Salah('Berkas terlalu besar atau terlalu banyak. Maksimal 10 berkas, 10 MB per berkas.');
        $hasil[] = ['nama' => mb_scrub(basename(((array) $f['name'])[$i]), 'UTF-8'), 'isi' => (string) file_get_contents(((array) $f['tmp_name'])[$i])];
    }
    return $hasil;
}

function dariUnggahan(int $jenis): array
{
    return array_map(function ($b) use ($jenis) {
        $mime = jenisBerkas(substr($b['isi'], 0, 16));
        if (!$mime) throw new Salah("\"{$b['nama']}\" bukan JPG, PNG, WEBP, atau PDF.");
        return $b + ['jenis' => $jenis, 'mime' => $mime];
    }, berkasKiriman());
}
function wajibUnggah(int $jenis, string $pesan): array
{
    return dariUnggahan($jenis) ?: throw new Salah($pesan);
}

/** Data teks juga dijadikan berkas. Garam acak membuat isinya (misalnya plat) tidak bisa ditebak dari hash. */
function dariData(int $jenis, array $data): array
{
    $isi = json_encode($data + ['garam' => bin2hex(random_bytes(16))], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    return ['jenis' => $jenis, 'nama' => 'data.json', 'mime' => JSON_MIME, 'isi' => $isi];
}

/** Simpan berkas di sini, catat hash-nya di blockchain. Kalau blockchain menolak, berkas barunya dibuang. */
function catat(array $berkas, callable $kirim): void
{
    $baru = $dokumen = [];
    foreach ($berkas as $b) {
        $hash = sidikJari($b['isi']);
        if (isset($dokumen[$hash])) continue;
        if (!simpan()->infoBerkas($hash)) $baru[] = $hash;
        simpan()->simpanBerkas($b['isi'], $b['nama'], $b['mime']);
        $dokumen[$hash] = ['hash' => $hash, 'jenis' => $b['jenis']];
    }
    try {
        $kirim(array_values($dokumen));
    } catch (Ditolak $galat) {
        array_map(simpan()->buangBerkas(...), $baru);
        throw $galat;
    }
    salinHasilnya();
}

/** Catatannya sudah aman di blockchain. Kalau node putus tepat setelah itu, jangan sampai pengguna mengira kirimannya gagal. */
function salinHasilnya(): void
{
    try {
        sinkron()->sinkron();
    } catch (RantaiMati $galat) {
        error_log('[' . saya()['nama'] . "] sudah tercatat, tapi belum tersalin: {$galat->getMessage()}");
    }
}

function dataDari(string $hash): ?array
{
    $info = simpan()->infoBerkas($hash);
    if (!$info || ($info['mime'] !== JSON_MIME && $info['nama'] !== 'data.json')) return null;
    $data = json_decode((string) file_get_contents(simpan()->lokasi($hash)), true);
    return is_array($data) ? $data : null;
}

// ------------------------------------------------------------------ Klaim

function klaimSaya(string $id): ?array
{
    $k = preg_match('/^0x[0-9a-f]{64}$/D', $id) ? simpan()->satu('SELECT * FROM klaim WHERE id = ?', $id) : null;
    return bolehLihat(rantai()->alamat, $k) ? statusWajar($k) : null;
}
/** Status yang tidak dikenal hanya muncul kalau database lokal diubah orang. Bedanya dengan blockchain tetap dilaporkan di halaman klaim. */
function statusWajar(array $k): array
{
    return ['status' => isset(STATUS[$k['status']]) ? $k['status'] : 0] + $k;
}
function dokumenKlaim(string $id): array
{
    return simpan()->semua('SELECT * FROM dokumen WHERE klaim_id = ? ORDER BY urutan', $id);
}
function dataJenis(string $id, int $jenis): array
{
    $dokumen = array_filter(dokumenKlaim($id), fn($d) => $d['jenis'] === $jenis);
    return array_values(array_filter(array_map(fn($d) => dataDari($d['hash']), $dokumen)));
}
function identitas(array $k): ?array
{
    return array_find(dataJenis($k['id'], J::DataKlaim), fn($d) => !empty($d['kendaraan']));
}
function judulKlaim(array $k): string
{
    $data = identitas($k);
    return $data ? implode(' · ', array_filter([$data['nomorKlaim'] ?? '', $data['kendaraan'], $data['plat'] ?? ''])) : 'Klaim ' . substr($k['id'], 0, 10);
}
function pesananPart(array $p): ?array
{
    return array_find(dataJenis($p['klaim_id'], J::PesananPart), fn($d) => ($d['baris'] ?? null) === $p['baris'] && ($d['vendor'] ?? null) === $p['vendor']);
}

/** Daftar part dari berkas pihak lain. Yang bentuknya aneh dianggap tidak ada. */
function partDari(?array $data): array
{
    return array_values(array_filter((array) ($data['part'] ?? []), fn($p) => is_array($p) && isset($p['nama'], $p['harga']) && titik($p['harga']) !== ''));
}
/** Rincian terakhir yang totalnya sama dengan nilai di blockchain. Yang lama atau belum lengkap tidak dipakai. */
function rincianSenilai(array $k, int $jenis, string $nilai): ?array
{
    foreach (array_reverse(dataJenis($k['id'], $jenis)) as $d) {
        if (!is_scalar($d['jasa'] ?? null) || !preg_match('/^\d+$/', (string) $d['jasa'])) continue;
        if (jumlahkan($d['jasa'], ...array_column(partDari($d), 'harga')) === $nilai) return ['part' => partDari($d)] + $d;
    }
    return null;
}
/** Nilai SPK dikurangi part yang dibatalkan. Kontrak menghitung batas yang sama dan menolak tagihan di atasnya. */
function batasTagihan(array $k): string
{
    return gmp_strval(gmp_sub(bulat($k['nilai_disetujui']), bulat($k['nilai_dibatalkan'])));
}

/** Peran yang ditunggu langkahnya, atau null kalau klaimnya sudah selesai. */
function giliran(array $k): ?string
{
    if ($k['status'] !== 4) return [null, 'adjuster', 'asuransi', 'bengkel', null, 'asuransi', 'asuransi', 'bengkel', null, null][$k['status']];
    $sisa = array_column(simpan()->semua('SELECT status FROM part WHERE klaim_id = ? AND status NOT IN (4, 5)', $k['id']), 'status');
    return $sisa && array_unique($sisa) === [1] ? 'vendor' : 'bengkel';
}

/** Yang harus dikerjakan sekarang, dalam kalimat perintah. Kosong kalau klaimnya sudah selesai. */
function tugasSekarang(array $k): string
{
    if ($k['status'] !== 4) return ['', 'Survei kendaraan dan unggah fotonya', 'Terbitkan SPK atau tolak estimasinya', 'Perbaiki estimasi, lalu ajukan ulang', '', 'Setujui atau tolak biaya tambahan', 'Periksa bukti, lalu putuskan tagihannya', 'Lengkapi bukti yang diminta, lalu tagih ulang', '', ''][$k['status']];
    $jumlah = array_count_values(array_column(simpan()->semua('SELECT status FROM part WHERE klaim_id = ?', $k['id']), 'status'));
    if (giliran($k) === 'vendor') return "Kirim {$jumlah[1]} part yang sudah dipesan";
    $tugas = [];
    foreach ([3 => 'pasang', 2 => 'terima', 0 => 'pesan'] as $status => $kerja) if (!empty($jumlah[$status])) $tugas[] = "$kerja {$jumlah[$status]} part";
    return $tugas ? ucfirst(implode(', ', $tugas)) : 'Lapor selesai dan kirim tagihan';
}

/** Nama, nomor, dan harga part menurut berkas SPK. Urutannya sama dengan nomor baris di blockchain. */
function rincianPart(string $id): array
{
    $rincian = [];
    foreach (dokumenKlaim($id) as $d) {
        if ($d['jenis'] !== J::Spk) continue;
        // Kalau satu berkas SPK belum diterima, baris sesudahnya belum bisa dinamai.
        if (!simpan()->infoBerkas($d['hash'])) break;
        array_push($rincian, ...partDari(dataDari($d['hash'])));
    }
    return $rincian;
}

// ------------------------------------------------------ Perjalanan klaim

/** Satu transaksi di blockchain adalah satu langkah: siapa, kapan, apa yang berubah, dan berkas buktinya. */
function langkahKlaim(array $riwayat, array $dokumen): array
{
    $langkah = $punya = [];
    foreach ($riwayat as $r) {
        $langkah[$r['tx']] ??= ['oleh' => $r['oleh'], 'waktu' => $r['waktu'], 'status' => null, 'baris' => null, 'part' => null, 'data' => [], 'dokumen' => []];
        if ($r['status'] === null) $punya[$r['urutan']] = $r['tx'];
        elseif ($r['baris'] === null) $langkah[$r['tx']]['status'] = $r['status'];
        // Pengiriman diteruskan portal, tapi yang menandatangani vendornya.
        else $langkah[$r['tx']] = ['oleh' => $r['oleh'], 'baris' => $r['baris'], 'part' => $r['status']] + $langkah[$r['tx']];
    }
    foreach ($dokumen as $d) {
        $tx = $punya[$d['urutan']] ?? null;
        if ($tx === null) continue;
        $langkah[$tx]['dokumen'][] = $d;
        $langkah[$tx]['data'] += $d['data'] ?? [];
    }
    return array_values($langkah);
}

/** Langkah satu klaim yang lancar, dan siapa yang mengerjakannya. */
const LANGKAH_BERIKUT = ['Kendaraan disurvei' => 'adjuster', 'SPK diterbitkan' => 'asuransi', 'Part datang dan dipasang' => 'bengkel', 'Tagihan dikirim' => 'bengkel', 'Terverifikasi' => 'asuransi'];

/**
 * Urutan seperti lacak paket: yang sudah terjadi, yang sekarang, lalu yang belum.
 * Estimasi yang ditolak dan tagihan yang direvisi jadi langkah sendiri, karena catatan di blockchain memang tidak bisa dihapus.
 * @return array<array{judul: string, keadaan: string, langkah: ?array, pekerjaan: ?array, peran: ?string}> `pekerjaan` hanya ada di langkah part
 */
function perjalanan(array $k, array $langkah): array
{
    $hasil = $pernah = [];
    [$part, $lalu] = [null, 0];
    foreach ($langkah as $l) {
        $ke = $l['status'];
        if ($ke === null || $ke === 5 || ($ke === 4 && $lalu === 5)) {
            if ($part !== null) $hasil[$part]['pekerjaan'][] = $l;
        } else {
            $judul = [1 => 'Klaim diajukan', 2 => 'Kendaraan disurvei', 3 => 'Estimasi ditolak', 4 => 'SPK diterbitkan', 6 => 'Tagihan dikirim', 7 => 'Diminta revisi', 8 => 'Terverifikasi', 9 => 'Klaim ditolak'][$ke] ?? 'Status tidak dikenal';
            if (isset($pernah[$ke])) $judul = [1 => 'Estimasi diajukan ulang', 6 => 'Tagihan dikirim ulang'][$ke] ?? $judul;
            $pernah[$ke] = true;
            $hasil[] = ['judul' => $judul, 'keadaan' => in_array($ke, [3, 7, 9], true) ? 'gagal' : 'sudah', 'langkah' => $l, 'pekerjaan' => null, 'peran' => null];
            if ($ke === 4) {
                $part = count($hasil);
                $hasil[] = ['judul' => $k['jumlah_part'] ? 'Part datang dan dipasang' : 'Perbaikan', 'keadaan' => 'sudah', 'langkah' => null, 'pekerjaan' => [], 'peran' => null];
            }
        }
        $lalu = $ke ?? $lalu;
    }
    $sisa = match ($k['status']) {
        1 => LANGKAH_BERIKUT,
        2 => array_slice(LANGKAH_BERIKUT, 1),
        3 => ['Estimasi diajukan ulang' => 'bengkel'] + LANGKAH_BERIKUT,
        4, 5 => array_slice(LANGKAH_BERIKUT, 3),
        6 => array_slice(LANGKAH_BERIKUT, 4),
        7 => ['Tagihan dikirim ulang' => 'bengkel', 'Terverifikasi' => 'asuransi'],
        default => [],
    };
    $diPart = $part !== null && ($k['status'] === 5 || ($k['status'] === 4 && ($k['part_selesai'] < $k['jumlah_part'] || !$k['jumlah_part'])));
    if ($diPart) $hasil[$part]['keadaan'] = 'kini';
    foreach ($sisa as $judul => $peran) $hasil[] = ['judul' => $judul, 'keadaan' => !$diPart && $judul === array_key_first($sisa) ? 'kini' : 'nanti', 'langkah' => null, 'pekerjaan' => null, 'peran' => $peran];
    return $hasil;
}

/** Tiap part di SPK, lengkap dengan langkah yang sudah dilewatinya: nomor status => langkah. */
function jejakPart(array $k, array $langkah): array
{
    $rincian = rincianPart($k['id']);
    return array_map(fn($p) => $p + [
        'rincian' => $rincian[$p['baris']] ?? null,
        'namaVendor' => hexdec($p['vendor']) > 0 ? namaPihak($p['vendor']) : null,
        'langkah' => array_column(array_filter($langkah, fn($l) => $l['baris'] === $p['baris']), null, 'part'),
    ], simpan()->semua('SELECT * FROM part WHERE klaim_id = ? ORDER BY baris', $k['id']));
}

// ---------------------------------------------------------------- Halaman

/**
 * Semua web di purwarupa ini, untuk menu "Pindah pihak".
 * Dari halaman klaim, pihak yang ikut di klaim itu langsung dibukakan klaim yang sama.
 */
function semuaPintu(?array $k = null, bool $portal = false): array
{
    $giliran = $k ? giliran($k) : null;
    $pintu = [];
    foreach (jaringan()['alamat'] as $id => $alamat) {
        $ikut = bolehLihat($alamat, $k);
        $pintu[] = ['nama' => ANGGOTA[$id]['nama'], 'alamat' => 'http://localhost:' . ANGGOTA[$id]['port'] . ($ikut ? "/klaim/{$k['id']}" : '/'), 'ini' => $id === idSaya() && !$portal, 'giliran' => $ikut && ANGGOTA[$id]['peran'] === $giliran];
    }
    $pintu[] = ['nama' => 'Vendor part', 'alamat' => 'http://localhost:' . ANGGOTA['adjuster']['port'] . '/vendor', 'ini' => $portal, 'giliran' => $giliran === 'vendor'];
    return $pintu;
}

/** Halaman yang dituju setelah masuk. Hanya halaman di web ini sendiri, supaya tidak bisa dipakai mengarahkan orang ke situs lain. */
function tujuanMasuk(mixed $ke): string
{
    return is_string($ke) && preg_match('#^/(klaim/0x[0-9a-f]{64}|klaim/baru|daftar-vendor|cek|jaringan|panduan)$#D', $ke) ? $ke : '/';
}

/** Alamat berkas tampilan. Angka di belakangnya berubah kalau berkasnya berubah, supaya browser tidak memakai yang lama. */
function aset(string $nama): string
{
    return "/aset/$nama?" . filemtime(AKAR . "/public/aset/$nama");
}

/** Menjalankan satu berkas di web/tampilan/ dan mengembalikan HTML-nya. */
function tampilan(string $berkas, array $isi = []): string
{
    ob_start();
    try {
        // Fungsi sendiri, supaya nama variabel tampilan tidak bentrok dengan nama di sini.
        (static function () {
            extract(func_get_arg(1));
            require __DIR__ . '/../tampilan/' . func_get_arg(0) . '.php';
        })($berkas, $isi);
        return (string) ob_get_clean();
    } catch (Throwable $galat) {
        ob_end_clean();
        throw $galat;
    }
}
/** `kepala: false` dipakai halaman yang membuat judulnya sendiri. `versi` membuat browser memberi tahu kalau ada perubahan. */
function halaman(string $judul, string $isi, int $kode = 200, bool $masuk = true, bool $kepala = true, ?string $pesan = null, ?string $salah = null, ?int $versi = null, ?array $k = null): never
{
    http_response_code($kode);
    header('Content-Type: text/html; charset=utf-8');
    echo tampilan('kerangka', compact('judul', 'isi', 'masuk', 'kepala', 'pesan', 'salah', 'versi', 'k'));
    exit;
}
function alihkan(string $ke): never
{
    header("Location: $ke", true, 302);
    exit;
}
function jawabJson(array $isi, int $kode = 200): never
{
    http_response_code($kode);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($isi, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    exit;
}
function kosong(int $kode, string $teks = ''): never
{
    http_response_code($kode);
    header('Content-Type: text/plain; charset=utf-8');
    echo $teks;
    exit;
}

function passwordCocok(string $coba, array $simpanan): bool
{
    return hash_equals($simpanan['pbkdf2'], hash_pbkdf2('sha256', $coba, $simpanan['garam'], $simpanan['putaran'], 64));
}

/** Kalau blockchain mati, halaman tetap terbuka dari salinan lokal, dengan peringatan. */
function segarkan(): ?string
{
    try {
        sinkron()->sinkron();
        return null;
    } catch (RantaiMati $galat) {
        error_log('[' . saya()['nama'] . "] {$galat->getMessage()}");
        return 'Blockchain tidak bisa dihubungi. Yang tampil adalah salinan terakhir di komputer ini, dan belum bisa dicocokkan.';
    }
}
