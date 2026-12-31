<?php
// Penyimpanan milik SATU pihak: database MySQL dengan akunnya sendiri, dan folder berkas di komputernya sendiri.
declare(strict_types=1);

function sidikJari(string $isi): string
{
    return '0x' . hash('sha256', $isi);
}

/** MySQL tidak menjawab, atau databasenya belum disiapkan untuk jaringan yang sedang dipakai. */
class DatabaseMati extends Exception {}

final class Penyimpanan
{
    public const OPSI = [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false, PDO::ATTR_TIMEOUT => 3];

    public readonly PDO $db;
    public readonly string $folder;

    public function __construct(array $jaringan, string $idAnggota, string $sandi)
    {
        $this->folder = AKAR . "/data/{$jaringan['id']}/$idAnggota";
        if (!is_dir("{$this->folder}/berkas")) @mkdir("{$this->folder}/berkas", 0700, true);
        try {
            $this->db = new PDO('mysql:host=127.0.0.1;charset=utf8mb4;dbname=' . self::nama($jaringan['mode'], $idAnggota), self::akun($idAnggota), $sandi, self::OPSI);
            $siap = $this->nilai("SELECT nilai FROM penanda WHERE nama = 'jaringan'") === $jaringan['id'];
        } catch (PDOException $galat) {
            throw new DatabaseMati($galat->getMessage(), previous: $galat);
        }
        if (!$siap) throw new DatabaseMati("Database $idAnggota belum disiapkan untuk jaringan {$jaringan['id']}");
    }

    /** Simulasi punya database sendiri, supaya data yang tersimpan di Besu tidak tercampur. */
    public static function nama(string $mode, string $idAnggota): string
    {
        return ($mode === 'besu' ? 'klaim_' : 'simulasi_') . strtr($idAnggota, '-', '_');
    }

    public static function akun(string $idAnggota): string
    {
        return self::nama('besu', $idAnggota);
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

    /** Ditulis ke nama sementara dulu, supaya halaman lain tidak membaca berkas yang baru setengah jadi. */
    private function tulisUtuh(string $tujuan, string $isi): void
    {
        $sementara = "$tujuan." . bin2hex(random_bytes(4));
        if (file_put_contents($sementara, $isi) !== strlen($isi)) throw new RuntimeException('Berkas gagal disimpan');
        if (!@rename($sementara, $tujuan)) @unlink($sementara);
    }

    public function simpanBerkas(string $isi, string $nama, string $mime): string
    {
        $hash = sidikJari($isi);
        $tujuan = $this->lokasi($hash);
        if (!is_file($tujuan)) $this->tulisUtuh($tujuan, $isi);
        // Nama berkas datang dari luar. Yang terlalu panjang dipotong, supaya tidak ditolak MySQL.
        $this->jalankan('INSERT IGNORE INTO berkas VALUES (?, ?, ?)', $hash, mb_substr(mb_scrub($nama, 'UTF-8'), 0, 255), $mime);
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

    /** Sidik jari isi berkasnya saat ini. Dihitung ulang setiap kali, bukan percaya catatan lama. Null kalau berkasnya belum ada di sini. */
    public function sidikSekarang(string $hash): ?string
    {
        return is_file($this->lokasi($hash)) ? '0x' . hash_file('sha256', $this->lokasi($hash)) : null;
    }

    /**
     * Foto kecil yang siap ditanam di halaman. Null kalau tidak bisa dikecilkan.
     * Disimpan menurut isi fotonya sekarang, jadi kalau file aslinya diganti orang, gambar kecilnya ikut berubah.
     */
    public function fotoKecil(string $hash, string $sidikSekarang): ?string
    {
        $tujuan = "{$this->folder}/kecil/$sidikSekarang";
        if (!is_file($tujuan)) {
            $kecil = kecilkan($this->lokasi($hash));
            if ($kecil === null) return null;
            if (!is_dir(dirname($tujuan))) @mkdir(dirname($tujuan), 0700, true);
            $this->tulisUtuh($tujuan, $kecil);
        }
        return 'data:image/jpeg;base64,' . base64_encode((string) file_get_contents($tujuan));
    }
}
