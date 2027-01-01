<?php
// Penghubung ke blockchain. Tiap pihak punya kunci sendiri dan node sendiri.
declare(strict_types=1);

use Elliptic\EC;

/** Node tidak menjawab. */
class RantaiMati extends Exception {}
/** Sudah dikirim, tapi belum masuk blok. */
class BelumTercatat extends Exception {}
/** Kontrak menolak. Namanya sama dengan "error" di VerifikasiKlaim.sol. */
class Ditolak extends Exception
{
    public function __construct(public readonly string $nama, public readonly array $isi = [])
    {
        parent::__construct($nama);
    }
}

final class Blockchain
{
    // Besu menolak pencarian catatan yang rentangnya lebih dari 5.000 blok, jadi dicari sepotong-sepotong.
    private const RENTANG = 4000;

    public readonly string $alamat;
    private readonly Abi $abi;
    private ?CurlHandle $curl = null;
    private ?int $chainId = null;

    public function __construct(public readonly array $jaringan, string $id, private readonly string $kunci, private readonly string $folder)
    {
        $this->alamat = $jaringan['alamat'][$id];
        $this->rpcUrl = $jaringan['rpc'][$id];
        $this->abi = new Abi(bacaJson('artifacts/contracts/VerifikasiKlaim.sol/VerifikasiKlaim.json')['abi']);
    }
    private readonly string $rpcUrl;

    // ------------------------------------------------------------ JSON-RPC

    public function rpc(string $metode, array $isi = []): mixed
    {
        return $this->rpcBanyak([[$metode, $isi]])[0];
    }

    /** Banyak pertanyaan dalam satu kiriman, supaya halaman daftar klaim tetap cepat. */
    public function rpcBanyak(array $daftar): array
    {
        $hasil = [];
        foreach (array_chunk($daftar, 200) as $potong) {
            $kirim = array_map(fn($d, $i) => ['jsonrpc' => '2.0', 'id' => $i, 'method' => $d[0], 'params' => $d[1]], $potong, array_keys($potong));
            $jawab = $this->pos(count($kirim) === 1 ? $kirim[0] : $kirim);
            if (count($kirim) === 1) $jawab = [$jawab];
            $urut = array_column($jawab, null, 'id');
            foreach ($potong as $i => $_) {
                if (!isset($urut[$i])) throw new RantaiMati('Jawaban node tidak lengkap');
                if (isset($urut[$i]['error'])) $this->tolak($urut[$i]['error']);
                $hasil[] = $urut[$i]['result'] ?? null;
            }
        }
        return $hasil;
    }

    private function pos(array $isi): array
    {
        $this->curl ??= curl_init($this->rpcUrl);
        curl_setopt_array($this->curl, [
            CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 3, CURLOPT_TIMEOUT => 30,
            CURLOPT_HTTPHEADER => ['content-type: application/json'], CURLOPT_POSTFIELDS => json_encode($isi, JSON_THROW_ON_ERROR), CURLOPT_PROXY => '',
        ]);
        $jawab = curl_exec($this->curl);
        $data = is_string($jawab) ? json_decode($jawab, true) : null;
        if (!is_array($data)) throw new RantaiMati(curl_error($this->curl) ?: 'Jawaban node tidak bisa dibaca');
        return $data;
    }

    private function tolak(array $galat): never
    {
        $data = $galat['data'] ?? null;
        if (is_array($data)) $data = $data['data'] ?? null;
        $tolak = is_string($data) && str_starts_with($data, '0x') ? $this->abi->bacaGalat($data) : null;
        if ($tolak) throw new Ditolak($tolak['nama'], $tolak['isi']);
        throw new RantaiMati((string) ($galat['message'] ?? 'Node menolak permintaan'));
    }

    // -------------------------------------------------------------- Membaca

    public function panggil(string $fungsi, mixed ...$isi): mixed
    {
        return $this->panggilBanyak([[$fungsi, $isi]])[0];
    }

    /** @param array<array{0: string, 1: array}> $daftar */
    public function panggilBanyak(array $daftar): array
    {
        $jawab = $this->rpcBanyak(array_map(fn($d) => ['eth_call', [['to' => $this->jaringan['kontrak'], 'data' => $this->abi->sandiPanggilan($d[0], $d[1])], 'latest']], $daftar));
        return array_map(fn($d, $hex) => $this->abi->bacaHasil($d[0], $hex), $daftar, $jawab);
    }

    public function blokTerakhir(): int
    {
        return (int) hexdec($this->rpc('eth_blockNumber'));
    }

    public function chainId(): int
    {
        return $this->chainId ??= (int) hexdec($this->rpc('eth_chainId'));
    }

    /** @return array<array{0: int, 1: int}> */
    public static function potongRentang(int $dari, int $sampai): array
    {
        $hasil = [];
        for ($awal = $dari; $awal <= $sampai; $awal += self::RENTANG) $hasil[] = [$awal, min($awal + self::RENTANG - 1, $sampai)];
        return $hasil;
    }

    /** Semua catatan kontrak di rentang blok itu, urut dari yang terlama. */
    public function peristiwa(int $dari, int $sampai): array
    {
        $tanya = array_map(fn($r) => ['eth_getLogs', [['address' => $this->jaringan['kontrak'], 'fromBlock' => '0x' . dechex($r[0]), 'toBlock' => '0x' . dechex($r[1])]]], self::potongRentang($dari, $sampai));
        $hasil = [];
        foreach ($tanya ? array_merge(...$this->rpcBanyak($tanya)) : [] as $log) {
            $p = $this->abi->bacaPeristiwa($log);
            if ($p) $hasil[] = $p + ['blok' => (int) hexdec($log['blockNumber']), 'urutan' => (int) hexdec($log['logIndex']), 'tx' => $log['transactionHash']];
        }
        return $hasil;
    }

    // --------------------------------------------------------------- Mengirim

    /** Transaksi satu pihak dikirim bergantian, supaya nomor urutnya (nonce) tidak bentrok. */
    public function kirim(string $fungsi, mixed ...$isi): void
    {
        $kunci = fopen("{$this->folder}/kirim.lock", 'c');
        flock($kunci, LOCK_EX);
        try {
            $tx = ['from' => $this->alamat, 'to' => $this->jaringan['kontrak'], 'data' => $this->abi->sandiPanggilan($fungsi, $isi)];
            // Cek dulu tanpa mengirim, supaya alasan penolakan kontrak kelihatan jelas.
            $this->rpc('eth_call', [$tx, 'latest']);
            [$gas, $nonce, $harga] = $this->rpcBanyak([['eth_estimateGas', [$tx]], ['eth_getTransactionCount', [$this->alamat, 'pending']], ['eth_gasPrice', []]]);
            // Di jaringan Besu ini gas gratis, jadi tidak ada crypto yang dipakai.
            $hargaGas = $this->jaringan['mode'] === 'besu' ? 0 : (int) hexdec($harga) * 2;
            $hash = $this->rpc('eth_sendRawTransaction', [$this->tandaTanganiTransaksi((int) hexdec($nonce), $hargaGas, (int) (hexdec($gas) * 1.3), $tx['to'], $tx['data'])]);
            $this->tungguTercatat($hash);
        } finally {
            flock($kunci, LOCK_UN);
            fclose($kunci);
        }
    }

    private function tungguTercatat(string $hash): void
    {
        for ($batas = microtime(true) + 60; microtime(true) < $batas; usleep(200_000)) {
            try {
                $struk = $this->rpc('eth_getTransactionReceipt', [$hash]);
            } catch (RantaiMati) {
                continue; // transaksinya sudah diterima node, jadi ditunggu sampai menjawab lagi, bukan dianggap gagal
            }
            if (!$struk) continue;
            if (hexdec($struk['status']) !== 1) throw new Ditolak('TransaksiGagal');
            return;
        }
        throw new BelumTercatat($hash);
    }

    public function tandaTanganiTransaksi(int $nonce, int $hargaGas, int $gas, string $ke, string $data): string
    {
        $angka = fn(int $n) => $n === 0 ? '' : hex2bin(strlen($h = dechex($n)) % 2 ? "0$h" : $h);
        $isi = [$angka($nonce), $angka($hargaGas), $angka($gas), hex2bin(substr($ke, 2)), '', hex2bin(substr($data, 2))];
        // Nomor jaringan ikut ditandatangani (EIP-155), jadi transaksinya tidak bisa diputar ulang di jaringan lain.
        $ttd = (new EC('secp256k1'))->sign(Abi::keccak(self::rlp([...$isi, $angka($this->chainId()), '', ''])), substr($this->kunci, 2), ['canonical' => true]);
        $biner = fn($n) => hex2bin(strlen($h = $n->toString(16)) % 2 ? "0$h" : $h);
        return '0x' . bin2hex(self::rlp([...$isi, $angka($this->chainId() * 2 + 35 + $ttd->recoveryParam), $biner($ttd->r), $biner($ttd->s)]));
    }

    /** Bentuk baku transaksi Ethereum sebelum dikirim. */
    private static function rlp(string|array $isi): string
    {
        if (is_string($isi) && strlen($isi) === 1 && ord($isi) < 128) return $isi;
        $dasar = is_array($isi) ? 192 : 128;
        $badan = is_array($isi) ? implode('', array_map(self::rlp(...), $isi)) : $isi;
        if (strlen($badan) < 56) return chr($dasar + strlen($badan)) . $badan;
        $panjang = ltrim(pack('J', strlen($badan)), "\0");
        return chr($dasar + 55 + strlen($panjang)) . $panjang . $badan;
    }

    public function tandaTanganiPesan(string $pesan): string
    {
        $ttd = (new EC('secp256k1'))->sign(self::hashPesan($pesan), substr($this->kunci, 2), ['canonical' => true]);
        return '0x' . str_pad($ttd->r->toString(16), 64, '0', STR_PAD_LEFT) . str_pad($ttd->s->toString(16), 64, '0', STR_PAD_LEFT) . dechex(27 + $ttd->recoveryParam);
    }

    private static function hashPesan(string $pesan): string
    {
        return Abi::keccak("\x19Ethereum Signed Message:\n" . strlen($pesan) . $pesan);
    }

    /** Alamat yang menandatangani pesan, atau null kalau tanda tangannya rusak atau sudah lewat satu menit. */
    public static function pemilikTandaTangan(string $pesan, string $waktu, string $ttd): ?string
    {
        if (!preg_match('/^\d{1,15}$/', $waktu) || abs(microtime(true) * 1000 - (int) $waktu) >= 60_000) return null;
        return self::pulihkan($pesan, $ttd);
    }

    public static function pulihkan(string $pesan, string $ttd): ?string
    {
        if (!$bagian = self::uraiTandaTangan($ttd)) return null;
        try {
            $titik = (new EC('secp256k1'))->recoverPubKey(self::hashPesan($pesan), ['r' => substr($bagian['r'], 2), 's' => substr($bagian['s'], 2)], $bagian['v'] - 27);
            return Abi::alamat(substr(Abi::keccak(hex2bin(substr($titik->encode('hex'), 2))), 24));
        } catch (Throwable) {
            return null;
        }
    }

    /** @return array{r: string, s: string, v: int}|null */
    public static function uraiTandaTangan(mixed $ttd): ?array
    {
        if (!is_string($ttd) || !preg_match('/^0x([0-9a-f]{64})([0-9a-f]{64})(1b|1c)$/i', $ttd, $b)) return null;
        return ['r' => "0x$b[1]", 's' => "0x$b[2]", 'v' => (int) hexdec($b[3])];
    }
}

const PESAN_DITOLAK = [
    'BukanPihakBerwenang' => 'Pihak ini tidak berhak melakukan langkah itu.',
    'StatusTidakSesuai' => 'Langkah ini belum bisa atau sudah lewat untuk status klaim sekarang.',
    'StatusPartTidakSesuai' => 'Langkah ini belum bisa atau sudah lewat untuk part itu.',
    'NilaiTidakValid' => 'Nilainya tidak sah. SPK tidak boleh melebihi estimasi, dan tagihan tidak boleh melebihi SPK dikurangi part yang dibatalkan.',
    'KlaimSudahAda' => 'Klaim itu sudah ada.',
    'BarisTidakAda' => 'Part itu tidak ada di SPK.',
    'PartBelumLengkap' => 'Masih ada part di SPK yang belum terpasang atau dibatalkan.',
    'UnitTidakCocok' => 'Kode label tidak sama dengan yang dikirim vendor. Cek lagi barangnya.',
    'TandaTanganTidakSah' => 'Tanda tangan vendor tidak sah.',
    'VendorTidakValid' => 'Vendor itu belum aktif atau sudah terdaftar.',
    'JumlahPartTidakValid' => 'Jumlah part terlalu banyak, maksimal 100.',
    'JumlahDokumenTidakValid' => 'Bukti wajib dilampirkan, maksimal 20 berkas.',
    'AnggotaTidakValid' => 'Pihak yang dipilih bukan anggota konsorsium.',
    'TransaksiGagal' => 'Blockchain menolak catatan ini. Muat ulang halamannya, lalu coba lagi.',
];

/** Kalimat untuk pengguna, atau null kalau penyebabnya bukan salah isian. */
function jelaskan(Throwable $galat): ?string
{
    if ($galat instanceof Salah) return $galat->getMessage();
    if ($galat instanceof BelumTercatat) return 'Blockchain belum memberi jawaban. Catatannya mungkin masih menyusul, jadi cek dulu halaman klaimnya sebelum mengirim ulang.';
    if (!$galat instanceof Ditolak) return null;
    return match ($galat->nama) {
        'DokumenSudahDipakai' => 'Ditolak: berkas yang sama sudah dipakai di klaim ' . pendek($galat->isi[1]) . '.',
        'UnitSudahDipakai' => 'Ditolak: label part ini sudah dipakai di klaim ' . pendek($galat->isi[0]) . '.',
        default => PESAN_DITOLAK[$galat->nama] ?? null,
    };
}

function pendek(string $hash): string
{
    return substr($hash, 0, 10) . '…';
}
