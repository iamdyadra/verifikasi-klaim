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
function simpan(): Penyimpanan
{
    static $s;
    return $s ??= new Penyimpanan(jaringan()['id'], idSaya());
}
function rantai(): Rantai
{
    static $r;
    return $r ??= new Rantai(jaringan(), idSaya(), rahasiaSaya()['kunci'], simpan()->folder);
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
function waktu(int $detik): string
{
    $bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    return date('j ', $detik) . $bulan[(int) date('n', $detik) - 1] . date(' Y, H.i', $detik);
}

/** Tanggal dari isian form, 2026-12-20 menjadi 20 Des 2026. */
function tanggal(mixed $teks): string
{
    $t = is_string($teks) ? DateTime::createFromFormat('!Y-m-d', $teks) : false;
    return $t ? substr(waktu($t->getTimestamp()), 0, -7) : (is_scalar($teks) ? (string) $teks : '');
}

// --------------------------------------------------------------- Rupiah
// Dihitung dengan gmp, karena nilai di blockchain boleh lebih besar dari yang muat di angka PHP.

function jumlahkan(string|int ...$nilai): string
{
    return gmp_strval(array_reduce($nilai, fn($t, $n) => gmp_add($t, gmp_init((string) $n, 10)), gmp_init(0)));
}
function lebihDari(string $a, string $b): bool
{
    return gmp_cmp(gmp_init($a, 10), gmp_init($b, 10)) > 0;
}

// ------------------------------------------------------------- Isian form

function angka(mixed $teks): string
{
    $isi = preg_replace(['/^\s*Rp/i', '/\s/'], '', is_string($teks) ? $teks : '');
    // Titik cuma boleh memisahkan ribuan. Tanpa cek ini, "4.5" terbaca 45 rupiah.
    if (preg_match('/^\d{1,3}(\.\d{3})+$/D', $isi)) $isi = str_replace('.', '', $isi);
    if (!preg_match('/^[1-9]\d{0,14}$/D', $isi)) throw new Salah('Nilai rupiah harus angka bulat, contoh 4.500.000.');
    return $isi;
}
function teks(string $kunci, bool $wajib = true): string
{
    $isi = is_string($_POST[$kunci] ?? null) ? trim($_POST[$kunci]) : '';
    if (!mb_check_encoding($isi, 'UTF-8')) throw new Salah('Ada huruf yang tidak dikenali di isian.');
    if ($wajib && $isi === '') throw new Salah('Masih ada isian yang kosong.');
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
        $part[] = ['nama' => $n, 'nomor' => $no, 'harga' => angka($h)];
    }
    $jasa = teks('jasa', false) === '' ? '0' : angka($_POST['jasa']);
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
    sinkron()->sinkron();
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
    $k = simpan()->satu('SELECT * FROM klaim WHERE id = ?', $id);
    return bolehLihat(rantai()->alamat, $k) ? $k : null;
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
    return gmp_strval(gmp_sub($k['nilai_disetujui'], $k['nilai_dibatalkan']));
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

/** Menggabungkan status part di blockchain dengan rincian dari berkas SPK, surat jalan, dan foto pasang. */
function jejakPart(array $k): array
{
    $dokumen = dokumenKlaim($k['id']);
    // Nomor baris mengikuti urutan SPK. Kalau satu berkas SPK belum diterima, baris sesudahnya belum bisa dinamai.
    $rincian = [];
    foreach ($dokumen as $d) {
        if ($d['jenis'] !== J::Spk) continue;
        if (!simpan()->infoBerkas($d['hash'])) break;
        array_push($rincian, ...partDari(dataDari($d['hash'])));
    }
    $surat = dataJenis($k['id'], J::SuratJalan);
    $foto = array_map(fn($d) => $d + ['data' => dataDari($d['hash'])], array_filter($dokumen, fn($d) => $d['jenis'] === J::FotoPasang));
    return array_map(function ($p) use ($rincian, $surat, $foto) {
        $pasang = array_find($foto, fn($d) => ($d['data']['baris'] ?? null) === $p['baris']);
        return $p + [
            'rincian' => $rincian[$p['baris']] ?? null,
            'surat' => array_find($surat, fn($s) => ($s['baris'] ?? null) === $p['baris']),
            'namaVendor' => hexdec($p['vendor']) > 0 ? namaPihak($p['vendor']) : null,
            // Foto pasang dicatat dalam transaksi yang sama dengan datanya, jadi waktunya sama.
            'foto' => $pasang ? array_values(array_filter($foto, fn($d) => $d['waktu'] === $pasang['waktu'] && !$d['data'])) : [],
        ];
    }, simpan()->semua('SELECT * FROM part WHERE klaim_id = ? ORDER BY baris', $k['id']));
}

// ---------------------------------------------------------------- Halaman

/** Menjalankan satu berkas di web/tampilan/ dan mengembalikan HTML-nya. */
function tampilan(string $berkas, array $isi = []): string
{
    ob_start();
    try {
        // Fungsi sendiri, supaya nama variabel tampilan tidak bentrok dengan nama di sini.
        (static function () {
            extract(func_get_arg(1));
            require __DIR__ . '/tampilan/' . func_get_arg(0) . '.php';
        })($berkas, $isi);
        return (string) ob_get_clean();
    } catch (Throwable $galat) {
        ob_end_clean();
        throw $galat;
    }
}
/** `kepala: false` dipakai halaman yang membuat judulnya sendiri. `versi` membuat browser memberi tahu kalau ada perubahan. */
function halaman(string $judul, string $isi, int $kode = 200, bool $masuk = true, bool $kepala = true, ?string $pesan = null, ?string $salah = null, ?int $versi = null, string $klaim = ''): never
{
    http_response_code($kode);
    header('Content-Type: text/html; charset=utf-8');
    echo tampilan('kerangka', compact('judul', 'isi', 'masuk', 'kepala', 'pesan', 'salah', 'versi', 'klaim'));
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
