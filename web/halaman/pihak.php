<?php
// Web untuk SATU pihak. Berkas yang sama dipakai empat alamat, tapi database, kunci, dan node-nya beda.
declare(strict_types=1);

$metode = $_SERVER['REQUEST_METHOD'];
$jalur = rawurldecode((string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));

header("Content-Security-Policy: default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');
header('Cache-Control: no-store');
header_remove('X-Powered-By');

if (!SIAP) kosong(503, 'Sistem belum disiapkan. Klik dua kali "Mulai Sistem.bat".');
// Tolak kiriman form yang berasal dari situs lain (CSRF).
if ($metode === 'POST' && isset($_SERVER['HTTP_ORIGIN']) && $_SERVER['HTTP_ORIGIN'] !== "http://{$_SERVER['HTTP_HOST']}") kosong(403, 'Ditolak');

try {
    simpan();
} catch (DatabaseMati $galat) {
    error_log('[' . saya()['nama'] . "] {$galat->getMessage()}");
    $saran = 'Database belum siap. Klik dua kali "Mulai Sistem.bat", lalu muat ulang halaman ini.';
    if (str_starts_with($jalur, '/vendor/api/')) jawabJson(['galat' => $saran], 503);
    halaman('Database belum siap', '', 503, masuk: false, salah: $saran);
}

// ------------------------------------------------- Antar pihak (mesin ke mesin)

if (preg_match('#^/antar-pihak/berkas/(0x[0-9a-f]{64})$#D', $jalur, $cocok)) {
    $waktu = $_SERVER['HTTP_X_WAKTU'] ?? '';
    $peminta = Blockchain::pemilikTandaTangan(pesanAkses($cocok[1], $waktu), $waktu, $_SERVER['HTTP_X_TANDA_TANGAN'] ?? '');
    $klaim = simpan()->satu('SELECT k.* FROM klaim k JOIN dokumen d ON d.klaim_id = k.id WHERE d.hash = ?', $cocok[1]);
    if (!$peminta || !bolehLihat($peminta, $klaim)) kosong(403);
    $info = simpan()->infoBerkas($cocok[1]);
    if (!$info) kosong(404);
    header('Content-Type: application/octet-stream');
    header('x-nama: ' . rawurlencode($info['nama']));
    readfile(simpan()->lokasi($cocok[1]));
    exit;
}

if (saya()['peran'] === 'adjuster' && ($jalur === '/vendor' || str_starts_with($jalur, '/vendor/'))) {
    require __DIR__ . '/portal.php';
    if ($metode === 'POST') apiVendor($jalur);
    if ($jalur === '/vendor') {
        header('Content-Type: text/html; charset=utf-8');
        echo tampilan('vendor');
        exit;
    }
    $berkasPortal = [
        '/vendor/ethers.js' => ['node_modules/ethers/dist/ethers.umd.min.js', 'text/javascript'],
        '/vendor/qrcode.js' => ['node_modules/qrcode-generator/dist/qrcode.js', 'text/javascript'],
    ][$jalur] ?? kosong(404);
    header("Content-Type: $berkasPortal[1]; charset=utf-8");
    readfile(AKAR . "/$berkasPortal[0]");
    exit;
}

// ----------------------------------------------------------------- Masuk/keluar

define('COOKIE', 'sesi_' . saya()['port']); // cookie tidak dipisah per port, jadi namanya yang dibedakan

function segel(string $isi): string
{
    return hash_hmac('sha256', $isi, rahasiaSaya()['kunciSesi']);
}
function sudahMasuk(): bool
{
    $cookie = $_COOKIE[COOKIE] ?? '';
    [$habis, $segel] = is_string($cookie) ? explode('.', $cookie, 2) + [1 => ''] : ['', ''];
    return $segel !== '' && hash_equals(segel($habis), $segel) && (int) $habis > time();
}
function cobaMasuk(): never
{
    // Dicatat di database, karena PHP tidak mengingat apa pun di antara dua halaman.
    simpan()->jalankan('DELETE FROM gagal_masuk WHERE waktu < ?', time() - 60);
    $form = tampilan('masuk', ['ke' => tujuanMasuk($_POST['ke'] ?? null)]);
    if (simpan()->nilai('SELECT count(*) FROM gagal_masuk') >= 10) halaman('Masuk', $form, 429, masuk: false, kepala: false, salah: 'Terlalu banyak percobaan. Tunggu satu menit, lalu coba lagi.');
    if (!passwordCocok(is_string($_POST['password'] ?? null) ? $_POST['password'] : '', rahasiaSaya()['password'])) {
        simpan()->jalankan('INSERT INTO gagal_masuk VALUES (?)', time());
        halaman('Masuk', $form, 401, masuk: false, kepala: false, salah: 'Password salah.');
    }
    $habis = (string) (time() + 8 * 3600);
    setcookie(COOKIE, "$habis." . segel($habis), ['expires' => (int) $habis, 'path' => '/', 'httponly' => true, 'samesite' => 'Strict']);
    alihkan(tujuanMasuk($_POST['ke'] ?? null));
}

if ($jalur === '/masuk') $metode === 'POST' ? cobaMasuk() : halaman('Masuk', tampilan('masuk', ['ke' => tujuanMasuk($_GET['ke'] ?? null)]), masuk: false, kepala: false);
if ($jalur === '/keluar' && $metode === 'POST') {
    setcookie(COOKIE, '', ['expires' => 1, 'path' => '/', 'httponly' => true, 'samesite' => 'Strict']);
    alihkan('/masuk');
}
if (!sudahMasuk()) alihkan('/masuk' . (tujuanMasuk($jalur) === '/' ? '' : "?ke=$jalur"));

require __DIR__ . '/aksi.php';

// ------------------------------------------------------------------- Halaman

/** Nomor catatan terbaru. Browser menanyakannya berkala untuk tahu ada perubahan dari pihak lain. */
function versi(?string $id = null): int
{
    return (int) simpan()->nilai('SELECT MAX(r.urutan) FROM riwayat r JOIN klaim k ON k.id = r.klaim_id WHERE ? IN (k.bengkel, k.asuransi, k.adjuster) AND (? IS NULL OR k.id = ?)', rantai()->alamat, $id, $id);
}

function halamanDaftar(?string $pesan = null): never
{
    $salah = segarkan();
    $beda = $salah ? [] : sinkron()->periksaSemua();
    $daftar = array_map(statusWajar(...), simpan()->semua('SELECT k.*, MAX(r.urutan) AS akhir, MAX(r.waktu) AS terbaru FROM klaim k JOIN riwayat r ON r.klaim_id = k.id WHERE ? IN (k.bengkel, k.asuransi, k.adjuster) GROUP BY k.id ORDER BY akhir DESC', rantai()->alamat));
    $daftar = array_map(fn($k) => $k + ['data' => identitas($k), 'giliran' => giliran($k), 'tugas' => tugasSekarang($k), 'namaAsuransi' => namaPihak($k['asuransi'])], $daftar);
    $cari = is_string($_GET['cari'] ?? null) ? trim($_GET['cari']) : '';
    $polos = fn($t) => preg_replace('/[^a-z0-9]/', '', strtolower(is_scalar($t) ? (string) $t : ''));
    $cocok = $cari === '' ? $daftar : array_filter($daftar, fn($k) => array_any([$k['data']['plat'] ?? '', $k['data']['nomorKlaim'] ?? '', $k['data']['kendaraan'] ?? '', $k['namaAsuransi']], fn($t) => str_contains($polos($t), $polos($cari))));
    halaman('Klaim', tampilan('daftar', ['daftar' => $cocok, 'beda' => $beda, 'cari' => $cari, 'jumlah' => count($daftar)]), kepala: false, pesan: $pesan, salah: $salah, versi: versi());
}

function halamanKlaim(array $k, int $kode = 200, ?string $salah = null, ?string $pesan = null): never
{
    $dokumen = array_map(function ($d) {
        $info = simpan()->infoBerkas($d['hash']);
        $kini = simpan()->sidikSekarang($d['hash']);
        $gambar = $info && str_starts_with((string) jenisBerkas((string) file_get_contents(simpan()->lokasi($d['hash']), length: 16)), 'image/');
        return $d + [
            'keadaan' => match ($kini) { null => 'belum ada', $d['hash'] => 'cocok', default => 'BERUBAH' },
            'data' => dataDari($d['hash']), 'nama' => $info['nama'] ?? null, 'gambar' => $gambar, 'kecil' => $gambar ? simpan()->fotoKecil($d['hash'], $kini) : null,
        ];
    }, dokumenKlaim($k['id']));
    try {
        $beda = sinkron()->periksaKlaim($k['id']);
    } catch (RantaiMati) {
        $beda = null;
    }
    $riwayat = simpan()->semua('SELECT * FROM riwayat WHERE klaim_id = ? ORDER BY urutan', $k['id']);
    $langkah = langkahKlaim($riwayat, $dokumen);
    halaman(judulKlaim($k), tampilan('klaim', [
        'k' => $k, 'dokumen' => $dokumen, 'perjalanan' => perjalanan($k, $langkah), 'jejak' => jejakPart($k, $langkah), 'peran' => saya()['peran'], 'giliran' => giliran($k), 'tugas' => tugasSekarang($k), 'data' => identitas($k), 'batas' => batasTagihan($k), 'beda' => $beda,
        'usulan' => rincianSenilai($k, J::DataKlaim, $k['nilai_estimasi']), 'tambahan' => rincianSenilai($k, J::EstimasiTambahan, $k['nilai_tambahan']),
        'vendor' => simpan()->semua('SELECT * FROM vendor WHERE status = 2 ORDER BY nama'),
        'riwayat' => array_reverse($riwayat),
    ]), $kode, kepala: false, pesan: $pesan, salah: $salah, versi: versi($k['id']), k: $k);
}

function halamanVendor(int $kode = 200, ?string $salah = null, ?string $pesan = null): never
{
    halaman('Vendor part', tampilan('daftar-vendor', [
        'vendor' => simpan()->semua('SELECT * FROM vendor ORDER BY nama'),
        'menunggu' => simpan()->semua('SELECT * FROM pendaftaran WHERE alamat NOT IN (SELECT alamat FROM vendor) ORDER BY waktu'),
        'peran' => saya()['peran'],
    ]), $kode, salah: $salah, pesan: $pesan);
}
function formKlaim(int $kode = 200, ?string $salah = null): never
{
    halaman('Ajukan klaim', tampilan('klaim-baru'), $kode, salah: $salah);
}

function halamanJaringan(): never
{
    $besu = jaringan()['mode'] === 'besu';
    try {
        $blok = rantai()->blokTerakhir();
        $terakhir = array_filter(rantai()->rpcBanyak(array_map(fn($n) => ['eth_getBlockByNumber', ['0x' . dechex($n), false]], range($blok, max(0, $blok - 11)))));
        [$peer, $validator] = $besu ? rantai()->rpcBanyak([['net_peerCount', []], ['qbft_getValidatorsByBlockNumber', ['latest']]]) : ['0x0', []];
    } catch (RantaiMati $galat) {
        error_log($galat->getMessage());
        halaman('Jaringan', '', 502, salah: 'Node milik pihak ini tidak menjawab. Nyalakan jaringannya, lalu muat ulang halaman ini.');
    }
    $pembuat = [];
    foreach (jaringan()['validator'] ?? [] as $id => $alamat) $pembuat[strtolower($alamat)] = ANGGOTA[$id]['nama'];
    halaman('Jaringan', tampilan('jaringan', [
        'besu' => $besu, 'blok' => $blok, 'peer' => (int) hexdec($peer), 'anggota' => anggotaPer(),
        'validator' => array_map(fn($a) => $pembuat[strtolower($a)] ?? 'Tidak dikenal', $validator),
        'terakhir' => array_map(fn($b) => ['nomor' => (int) hexdec($b['number']), 'waktu' => (int) hexdec($b['timestamp']), 'transaksi' => count($b['transactions']), 'pembuat' => $pembuat[strtolower($b['miner'])] ?? 'Simulasi'], $terakhir),
    ]));
}

function kirimBerkas(string $hash): never
{
    $dokumen = simpan()->satu('SELECT * FROM dokumen WHERE hash = ?', $hash);
    $info = $dokumen && klaimSaya($dokumen['klaim_id']) ? simpan()->infoBerkas($hash) : null;
    if (!$info) kosong(404, 'Berkas tidak ada');
    $lokasi = simpan()->lokasi($hash);
    header('Content-Type: ' . (jenisBerkas((string) file_get_contents($lokasi, length: 16)) ?? 'text/plain; charset=utf-8'));
    header('Content-Length: ' . filesize($lokasi));
    header("Content-Disposition: inline; filename*=UTF-8''" . rawurlencode($info['nama']));
    readfile($lokasi);
    exit;
}

function simpanVendor(): never
{
    $alamat = teks('alamat');
    if (!preg_match('/^0x[0-9a-f]{40}$/Di', $alamat)) throw new Salah('Alamat vendor tidak valid.');
    if (saya()['peran'] === 'adjuster') {
        $calon = simpan()->satu('SELECT * FROM pendaftaran WHERE alamat = ?', $alamat) ?? throw new Salah('Pendaftaran vendor itu tidak ditemukan.');
        rantai()->kirim('daftarkanVendor', $alamat, $calon['nama']);
    } else rantai()->kirim('aktifkanVendor', $alamat);
    salinHasilnya();
    alihkan('/daftar-vendor?ok=1');
}

function cekBerkas(): never
{
    $berkas = berkasKiriman()[0] ?? throw new Salah('Pilih berkasnya terlebih dahulu.');
    $hash = sidikJari($berkas['isi']);
    $pemilik = rantai()->panggil('pemilikDokumen', $hash);
    $tercatat = trim($pemilik, '0x') !== '';
    halaman('Cek keaslian berkas', tampilan('cek', ['hash' => $hash, 'tercatat' => $tercatat, 'klaim' => $tercatat ? klaimSaya($pemilik) : null]));
}

// --------------------------------------------------------------- Pilih halaman

/** Sambungan pesan sukses, supaya yang baru mengirim tahu siapa yang bergerak berikutnya. */
function kabarGiliran(array $k): string
{
    $giliran = giliran($k);
    if (!$giliran) return ' Klaim ini sudah selesai.';
    return $giliran === saya()['peran'] ? ' Berikutnya masih giliran Anda.' : ' Berikutnya giliran ' . (isset($k[$giliran]) ? namaPihak($k[$giliran]) : $giliran) . '.';
}

$kabar = match ($_GET['ok'] ?? null) {
    '1' => 'Tersimpan dan sudah tercatat di blockchain.',
    'disalin' => 'Database lokal sudah disalin ulang dari blockchain.',
    default => null,
};
$klaimIni = null;
try {
    if ($metode === 'GET' || $metode === 'HEAD') {
        if ($jalur === '/') halamanDaftar($kabar);
        if ($jalur === '/klaim/baru') formKlaim();
        if ($jalur === '/jaringan') halamanJaringan();
        if ($jalur === '/cek') halaman('Cek keaslian berkas', tampilan('cek', ['hash' => null]));
        if ($jalur === '/panduan') halaman('Panduan', tampilan('panduan', ['peran' => saya()['peran']]));
        if ($jalur === '/daftar-vendor') halamanVendor(salah: segarkan(), pesan: $kabar);
        if ($jalur === '/perubahan') {
            segarkan();
            jawabJson(['versi' => versi(is_string($_GET['klaim'] ?? null) && preg_match('/^0x[0-9a-f]{64}$/D', $_GET['klaim']) ? $_GET['klaim'] : null)]);
        }
        if (preg_match('#^/berkas/(0x[0-9a-f]{64})$#D', $jalur, $cocok)) kirimBerkas($cocok[1]);
        // Setelah kiriman ditolak, alamat di browser masih alamat aksinya. Muat ulang harus kembali ke klaimnya.
        if (preg_match('#^/klaim/(0x[0-9a-f]{64})/[a-z-]+$#D', $jalur, $cocok)) alihkan("/klaim/$cocok[1]");
        if (preg_match('#^/klaim/([^/]+)$#D', $jalur, $cocok)) {
            $salah = segarkan();
            $k = klaimSaya($cocok[1]) ?? halaman('Klaim tidak ditemukan', tampilan('klaim-hilang'), 404, salah: $salah);
            halamanKlaim($k, salah: $salah, pesan: $kabar && $_GET['ok'] === '1' ? $kabar . kabarGiliran($k) : $kabar);
        }
    }
    if ($metode === 'POST') {
        if ($jalur === '/klaim/baru') alihkan('/klaim/' . ajukanKlaim() . '?ok=1');
        if ($jalur === '/daftar-vendor') simpanVendor();
        if ($jalur === '/cek') cekBerkas();
        if ($jalur === '/salin-ulang') {
            sinkron()->salinUlang();
            $asal = tujuanMasuk($_POST['dari'] ?? null);
            alihkan((klaimSaya(substr($asal, 7)) ? $asal : '/') . '?ok=disalin');
        }
        if (preg_match('#^/klaim/(0x[0-9a-f]{64})/([a-z-]+)$#D', $jalur, $cocok)) {
            sinkron()->sinkron();
            $k = klaimSaya($cocok[1]);
            $aksi = daftarAksi()[$cocok[2]] ?? null;
            if (!$k || !$aksi) kosong(404, 'Tidak ada');
            $klaimIni = $k['id'];
            $aksi($k);
            alihkan("/klaim/{$k['id']}?ok=1");
        }
    }
    halaman('Halaman tidak ada', '<p><a href="/">Kembali ke daftar klaim</a></p>', 404);
} catch (Throwable $galat) {
    $pesan = jelaskan($galat);
    if (!$pesan) error_log((string) $galat);
    if ($pesan && $klaimIni) halamanKlaim(klaimSaya($klaimIni), 400, $pesan);
    if ($pesan && $jalur === '/klaim/baru') formKlaim(400, $pesan);
    if ($pesan && $jalur === '/daftar-vendor') halamanVendor(400, $pesan);
    $umum = $galat instanceof RantaiMati ? 'Gagal terhubung ke blockchain. Pastikan jaringannya menyala, lalu coba lagi.' : 'Ada kesalahan di sistem. Rinciannya dicatat di data/web.log.';
    halaman('Belum berhasil', '', $pesan ? 400 : 502, salah: $pesan ?? $umum);
}
