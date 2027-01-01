<?php
// Menerjemahkan nilai PHP ke bentuk biner yang dimengerti smart contract, dan sebaliknya.
declare(strict_types=1);

use kornrunner\Keccak;

final class Abi
{
    /** @var array<string, array> fungsi menurut nama */
    public array $fungsi = [];
    private array $galat = [];     // 4 byte pertama => definisi
    private array $peristiwa = []; // topik pertama => definisi

    public function __construct(array $abi)
    {
        foreach ($abi as $d) {
            if ($d['type'] === 'function') $this->fungsi[$d['name']] = $d;
            if ($d['type'] === 'error') $this->galat[substr(self::sidik($d), 0, 8)] = $d;
            if ($d['type'] === 'event') $this->peristiwa['0x' . self::sidik($d)] = $d;
        }
    }

    public static function keccak(string $biner): string
    {
        return Keccak::hash($biner, 256);
    }

    private static function sidik(array $d): string
    {
        return self::keccak($d['name'] . '(' . implode(',', array_map(self::namaTipe(...), $d['inputs'])) . ')');
    }

    private static function namaTipe(array $p): string
    {
        if (!str_starts_with($p['type'], 'tuple')) return $p['type'];
        return '(' . implode(',', array_map(self::namaTipe(...), $p['components'])) . ')' . substr($p['type'], 5);
    }

    public function sandiPanggilan(string $fungsi, array $nilai): string
    {
        $d = $this->fungsi[$fungsi];
        if (count($nilai) !== count($d['inputs'])) throw new InvalidArgumentException("Jumlah isian $fungsi salah");
        return '0x' . substr(self::sidik($d), 0, 8) . self::sandi($d['inputs'], $nilai);
    }

    public function bacaHasil(string $fungsi, string $hex): mixed
    {
        $keluar = $this->fungsi[$fungsi]['outputs'];
        $hasil = array_values(self::baca($keluar, substr($hex, 2)));
        return count($keluar) === 1 ? $hasil[0] : $hasil;
    }

    /** @return array{nama: string, isi: array}|null */
    public function bacaGalat(string $hex): ?array
    {
        $d = $this->galat[substr($hex, 2, 8)] ?? null;
        return $d ? ['nama' => $d['name'], 'isi' => array_values(self::baca($d['inputs'], substr($hex, 10)))] : null;
    }

    public function bacaPeristiwa(array $log): ?array
    {
        $d = $this->peristiwa[$log['topics'][0] ?? ''] ?? null;
        if (!$d) return null;
        $isi = self::baca(array_values(array_filter($d['inputs'], fn($p) => !$p['indexed'])), substr($log['data'], 2));
        foreach (array_values(array_filter($d['inputs'], fn($p) => $p['indexed'])) as $i => $p) $isi[$p['name']] = self::bacaKata($p['type'], substr($log['topics'][$i + 1], 2));
        return ['nama' => $d['name'], 'isi' => $isi];
    }

    // --------------------------------------------------------------- Menulis

    /** Nilai yang panjangnya tetap ditulis langsung. Yang panjangnya berubah-ubah ditaruh di belakang, dan di depan hanya letaknya. */
    public static function sandi(array $tipe, array $nilai): string
    {
        $nilai = array_values($nilai);
        $kepala = $ekor = '';
        $panjang = array_sum(array_map(self::ukuran(...), $tipe));
        foreach ($tipe as $i => $p) {
            $isi = self::sandiSatu($p, $nilai[$i]);
            if (self::berubah($p)) {
                $kepala .= self::kata($panjang + intdiv(strlen($ekor), 2));
                $ekor .= $isi;
            } else $kepala .= $isi;
        }
        return $kepala . $ekor;
    }

    private static function sandiSatu(array $p, mixed $v): string
    {
        $t = $p['type'];
        if (str_ends_with($t, '[]')) return self::kata(count($v)) . self::sandi(array_fill(0, count($v), ['type' => substr($t, 0, -2)] + $p), $v);
        if ($t === 'tuple') return self::sandi($p['components'], array_map(fn($k) => $v[$k['name']], $p['components']));
        if ($t === 'string') return self::kata(strlen($v)) . bin2hex(str_pad($v, (int) (ceil(strlen($v) / 32) * 32), "\0"));
        if ($t === 'bool') return self::kata($v ? 1 : 0);
        if ($t === 'bytes32') return self::hex($v, 64);
        if ($t === 'address') return str_pad(self::hex($v, 40), 64, '0', STR_PAD_LEFT);
        if (str_starts_with($t, 'uint')) return self::kata($v);
        throw new InvalidArgumentException("Tipe $t belum didukung");
    }

    private static function kata(int|string $angka): string
    {
        if (!preg_match('/^\d+$/', (string) $angka)) throw new InvalidArgumentException('Angka tidak sah');
        $hex = gmp_strval(gmp_init((string) $angka, 10), 16);
        if (strlen($hex) > 64) throw new InvalidArgumentException('Angka terlalu besar');
        return str_pad($hex, 64, '0', STR_PAD_LEFT);
    }

    private static function hex(string $v, int $panjang): string
    {
        if (!preg_match('/^0x[0-9a-f]{' . $panjang . '}$/i', $v)) throw new InvalidArgumentException('Nilai hex tidak sah');
        return strtolower(substr($v, 2));
    }

    private static function berubah(array $p): bool
    {
        if ($p['type'] === 'tuple') return (bool) array_filter($p['components'], self::berubah(...));
        return $p['type'] === 'string' || str_ends_with($p['type'], '[]');
    }

    private static function ukuran(array $p): int
    {
        return $p['type'] === 'tuple' && !self::berubah($p) ? array_sum(array_map(self::ukuran(...), $p['components'])) : 32;
    }

    // --------------------------------------------------------------- Membaca

    /** Angka uint256 dikembalikan sebagai teks, karena bisa lebih besar dari yang muat di angka PHP. */
    public static function baca(array $tipe, string $hex, int $awal = 0): array
    {
        $hasil = [];
        $letak = $awal;
        foreach ($tipe as $i => $p) {
            $di = self::berubah($p) ? $awal + self::letak($hex, $letak) : $letak;
            $hasil[$p['name'] ?: $i] = self::bacaSatu($p, $hex, $di);
            $letak += self::ukuran($p);
        }
        return $hasil;
    }

    private static function bacaSatu(array $p, string $hex, int $di): mixed
    {
        $t = $p['type'];
        if (str_ends_with($t, '[]')) {
            $isi = [];
            foreach (range(0, self::letak($hex, $di)) as $i) $isi[] = ['type' => substr($t, 0, -2), 'name' => "n$i"] + $p;
            array_pop($isi);
            return array_values(self::baca($isi, $hex, $di + 32));
        }
        if ($t === 'tuple') return self::baca($p['components'], $hex, $di);
        if ($t === 'string') return (string) hex2bin(substr($hex, ($di + 32) * 2, self::letak($hex, $di) * 2));
        return self::bacaKata($t, substr($hex, $di * 2, 64));
    }

    private static function letak(string $hex, int $di): int
    {
        return (int) hexdec(substr($hex, $di * 2, 64));
    }

    private static function bacaKata(string $t, string $kata): string|int|bool
    {
        if (strlen($kata) !== 64) throw new RuntimeException('Jawaban blockchain tidak lengkap');
        if ($t === 'address') return self::alamat(substr($kata, 24));
        if ($t === 'bytes32') return "0x$kata";
        if ($t === 'bool') return (bool) hexdec($kata);
        return in_array($t, ['uint8', 'uint32'], true) ? (int) hexdec($kata) : gmp_strval(gmp_init($kata, 16));
    }

    /** Huruf besar kecil di alamat adalah kode pengecek salah ketik (EIP-55). */
    public static function alamat(string $hex): string
    {
        static $ingat = [];
        $hex = strtolower(preg_replace('/^0x/', '', $hex));
        if (isset($ingat[$hex])) return $ingat[$hex];
        $cek = self::keccak($hex);
        $hasil = '0x';
        foreach (str_split($hex) as $i => $c) $hasil .= hexdec($cek[$i]) >= 8 ? strtoupper($c) : $c;
        return $ingat[$hex] = $hasil;
    }
}
