<?php
// Menyiapkan database MySQL tiap pihak, dan menjalankan SQL untuk skrip tes. Dipanggil dari skrip/database.js.
declare(strict_types=1);
require __DIR__ . '/../web/inti/awal.php';
require __DIR__ . '/../web/inti/fungsi.php';

function sebagaiRoot(): PDO
{
    try {
        return new PDO('mysql:host=127.0.0.1;charset=utf8mb4', 'root', getenv('MYSQL_ROOT_PASSWORD') ?: '', Database::OPSI);
    } catch (PDOException $galat) {
        throw new Salah($galat->getCode() === 1045
            ? 'Akun root MySQL di Laragon memakai password. Isi dulu MYSQL_ROOT_PASSWORD di terminal, lalu coba lagi.'
            : 'MySQL belum menyala. Buka Laragon, klik Start All, lalu coba lagi.');
    }
}

/** Satu pihak satu database dan satu akun, jadi MySQL sendiri yang melarang pihak lain membukanya. */
function siapkan(): array
{
    ['mode' => $mode, 'id' => $jaringan] = jaringan();
    $mysql = sebagaiRoot();
    $dibuat = [];
    foreach (bacaJson('rahasia/rahasia.json')['anggota'] as $id => $rahasia) {
        $nama = Database::nama($mode, $id);
        $akun = $mysql->quote(Database::akun($id)) . "@'localhost'";
        $sandi = $mysql->quote($rahasia['sandiDatabase']);
        $mysql->exec("CREATE DATABASE IF NOT EXISTS $nama CHARACTER SET utf8mb4");
        $mysql->exec("CREATE USER IF NOT EXISTS $akun IDENTIFIED BY $sandi");
        $mysql->exec("ALTER USER $akun IDENTIFIED BY $sandi");
        // Di GRANT, garis bawah berarti "huruf apa saja". Tanpa ditandai, izinnya melebar ke database lain.
        $mysql->exec('GRANT SELECT, INSERT, UPDATE, DELETE ON `' . str_replace('_', '\_', $nama) . "`.* TO $akun");

        $tabel = $mysql->query("SELECT table_name FROM information_schema.tables WHERE table_schema = '$nama'")->fetchAll(PDO::FETCH_COLUMN);
        if ($tabel && !in_array('penanda', $tabel, true)) throw new Salah("Database $nama sudah ada isinya, dan bukan dari sistem ini. Pindahkan dulu isinya.");
        $lama = $tabel ? $mysql->query("SELECT nilai FROM $nama.penanda WHERE nama = 'jaringan'")->fetchColumn() : null;
        if ($lama === $jaringan) continue;
        if ($tabel) kosongkan($mysql, $nama, $tabel, $lama ?: null, $mode === 'besu');
        $mysql->exec("USE $nama");
        foreach (preg_split('/;\s*$/m', file_get_contents(AKAR . '/web/inti/skema.sql')) as $perintah) if (trim($perintah) !== '') $mysql->exec($perintah);
        $mysql->prepare("INSERT INTO penanda VALUES ('jaringan', ?)")->execute([$jaringan]);
        $dibuat[] = $nama;
    }
    return $dibuat;
}

/** Data simulasi memang hilang bersama blockchain-nya. Data Besu tidak dihapus, tapi dipindah ke database arsip. */
function kosongkan(PDO $mysql, string $nama, array $tabel, ?string $jaringanLama, bool $simpan): void
{
    if ($simpan && $jaringanLama) {
        $arsip = "arsip_{$nama}_" . preg_replace('/\W/', '', substr($jaringanLama, 5));
        $mysql->exec("CREATE DATABASE $arsip CHARACTER SET utf8mb4");
        $mysql->exec('RENAME TABLE ' . implode(', ', array_map(fn($t) => "$nama.$t TO $arsip.$t", $tabel)));
        return;
    }
    $mysql->exec('SET FOREIGN_KEY_CHECKS = 0');
    $mysql->exec('DROP TABLE ' . implode(', ', array_map(fn($t) => "$nama.$t", $tabel)));
    $mysql->exec('SET FOREIGN_KEY_CHECKS = 1');
}

/** Memakai akun database satu pihak, sama seperti yang dipakai webnya. */
function kueri(string $id, string $sql, array $isi): array
{
    $anggota = bacaJson('rahasia/rahasia.json')['anggota'][$id];
    return (new Database(jaringan(), $id, $anggota['sandiDatabase']))->semua($sql, ...$isi);
}

/** Waktu simpan satu baris, dalam milidetik. Tabelnya di database sendiri, dan dihapus lagi setelah selesai. */
function ukur(int $jumlah): array
{
    $mysql = sebagaiRoot();
    $mysql->exec('CREATE DATABASE klaim_uji_kecepatan');
    try {
        $mysql->exec('CREATE TABLE klaim_uji_kecepatan.k (id CHAR(66) PRIMARY KEY, nilai BIGINT, hash CHAR(66)) DEFAULT CHARSET = ascii');
        $isi = $mysql->prepare('INSERT INTO klaim_uji_kecepatan.k VALUES (?, ?, ?)');
        return array_map(function () use ($isi) {
            $baris = ['0x' . bin2hex(random_bytes(32)), 5_000_000, '0x' . bin2hex(random_bytes(32))];
            $mulai = hrtime(true);
            $isi->execute($baris);
            return (hrtime(true) - $mulai) / 1e6;
        }, range(1, $jumlah));
    } finally {
        $mysql->exec('DROP DATABASE klaim_uji_kecepatan');
    }
}

try {
    $m = json_decode(stream_get_contents(STDIN), true, flags: JSON_THROW_ON_ERROR);
    echo json_encode(match ($argv[1] ?? '') {
        'siapkan' => siapkan(),
        'kueri' => kueri($m['id'], $m['sql'], $m['isi']),
        'ukur' => ukur($m),
    }, JSON_THROW_ON_ERROR);
} catch (Throwable $galat) {
    fwrite(STDERR, $galat->getMessage());
    exit(1);
}
