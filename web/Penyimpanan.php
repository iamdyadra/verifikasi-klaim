<?php
// Penyimpanan milik SATU pihak: database SQLite dan folder berkas di komputernya sendiri.
declare(strict_types=1);

function sidikJari(string $isi): string
{
    return '0x' . hash('sha256', $isi);
}

final class Penyimpanan
{
    public readonly PDO $db;
    public readonly string $folder;

    public function __construct(string $idJaringan, string $idAnggota)
    {
        $this->folder = AKAR . "/data/$idJaringan/$idAnggota";
        if (!is_dir("{$this->folder}/berkas")) @mkdir("{$this->folder}/berkas", 0700, true);
        $this->db = new PDO("sqlite:{$this->folder}/lokal.db", options: [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
        $this->db->exec('PRAGMA busy_timeout = 5000');
        if ($this->db->query("SELECT count(*) FROM sqlite_master WHERE name = 'gagal_masuk'")->fetchColumn()) return;
        $this->db->exec('PRAGMA journal_mode = WAL');
        $this->db->exec('
            CREATE TABLE IF NOT EXISTS klaim (
              id TEXT PRIMARY KEY, bengkel TEXT, asuransi TEXT, adjuster TEXT, status INTEGER, jumlah_part INTEGER, part_selesai INTEGER,
              nilai_estimasi TEXT, nilai_disetujui TEXT, nilai_tagihan TEXT, nilai_tambahan TEXT, part_tambahan INTEGER, nilai_dibatalkan TEXT);
            CREATE TABLE IF NOT EXISTS dokumen (
              hash TEXT PRIMARY KEY, klaim_id TEXT, jenis INTEGER, oleh TEXT, waktu INTEGER, urutan INTEGER);
            CREATE TABLE IF NOT EXISTS berkas (hash TEXT PRIMARY KEY, nama TEXT, mime TEXT);
            CREATE TABLE IF NOT EXISTS riwayat (
              kunci TEXT PRIMARY KEY, klaim_id TEXT, isi TEXT, oleh TEXT, waktu INTEGER, blok INTEGER, tx TEXT, urutan INTEGER);
            CREATE TABLE IF NOT EXISTS part (
              klaim_id TEXT, baris INTEGER, vendor TEXT, status INTEGER, unit TEXT, harga TEXT, PRIMARY KEY (klaim_id, baris));
            CREATE TABLE IF NOT EXISTS vendor (alamat TEXT PRIMARY KEY, nama TEXT, status INTEGER);
            CREATE TABLE IF NOT EXISTS pendaftaran (alamat TEXT PRIMARY KEY, nama TEXT, waktu INTEGER);
            CREATE TABLE IF NOT EXISTS penanda (nama TEXT PRIMARY KEY, nilai INTEGER);
            CREATE TABLE IF NOT EXISTS gagal_masuk (waktu INTEGER);');
    }

    public function jalankan(string $sql, mixed ...$isi): PDOStatement
    {
        $p = $this->db->prepare($sql);
        $p->execute($isi);
        return $p;
    }

    public function satu(string $sql, mixed ...$isi): ?array
    {
        return $this->jalankan($sql, ...$isi)->fetch() ?: null;
    }

    public function semua(string $sql, mixed ...$isi): array
    {
        return $this->jalankan($sql, ...$isi)->fetchAll();
    }

    public function nilai(string $sql, mixed ...$isi): mixed
    {
        return $this->jalankan($sql, ...$isi)->fetchColumn();
    }

    /** Hash berasal dari luar, jadi bentuknya dicek sebelum dipakai sebagai nama file. */
    public function lokasi(string $hash): string
    {
        if (!preg_match('/^0x[0-9a-f]{64}$/D', $hash)) throw new RuntimeException('Hash tidak valid');
        return "{$this->folder}/berkas/$hash";
    }

    public function simpanBerkas(string $isi, string $nama, string $mime): string
    {
        $hash = sidikJari($isi);
        $tujuan = $this->lokasi($hash);
        if (!is_file($tujuan)) {
            // Ditulis ke nama sementara dulu, supaya halaman lain tidak membaca berkas yang baru setengah jadi.
            $sementara = "$tujuan." . bin2hex(random_bytes(4));
            if (file_put_contents($sementara, $isi) !== strlen($isi)) throw new RuntimeException('Berkas gagal disimpan');
            if (!@rename($sementara, $tujuan)) @unlink($sementara);
        }
        $this->jalankan('INSERT OR IGNORE INTO berkas VALUES (?, ?, ?)', $hash, $nama, $mime);
        return $hash;
    }

    public function buangBerkas(string $hash): void
    {
        $this->jalankan('DELETE FROM berkas WHERE hash = ?', $hash);
        @unlink($this->lokasi($hash));
    }

    /** Nama dan jenis berkas, atau null kalau berkasnya belum ada di sini. */
    public function infoBerkas(string $hash): ?array
    {
        $info = $this->satu('SELECT * FROM berkas WHERE hash = ?', $hash);
        return $info && is_file($this->lokasi($hash)) ? $info : null;
    }

    public function bacaBerkas(string $hash): ?array
    {
        $info = $this->infoBerkas($hash);
        return $info ? $info + ['isi' => file_get_contents($this->lokasi($hash))] : null;
    }

    /** Dihitung ulang dari isi file setiap kali, bukan percaya catatan lama. */
    public function periksaBerkas(string $hash): string
    {
        if (!is_file($this->lokasi($hash))) return 'belum ada';
        return '0x' . hash_file('sha256', $this->lokasi($hash)) === $hash ? 'cocok' : 'BERUBAH';
    }
}
