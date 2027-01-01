<?php
// Menyalin catatan blockchain ke database lokal, dan mengambil berkas dari pihak lain.
declare(strict_types=1);

/** Siapa boleh membuka berkas klaim? Hanya tiga pihak yang terlibat. Vendor punya jalur sendiri di portal. */
function bolehLihat(string $alamat, ?array $klaim): bool
{
    return $klaim !== null && in_array($alamat, [$klaim['bengkel'], $klaim['asuransi'], $klaim['adjuster']], true);
}

function pesanAkses(string $hash, string $waktu): string
{
    return "Minta berkas $hash pada $waktu";
}

final class Sinkron
{
    public function __construct(private readonly Blockchain $rantai, private readonly Database $simpan) {}

    /** Halaman yang dibuka bersamaan bergantian menyalin, supaya tidak ada yang menulis dobel. */
    private function bergantian(string $nama, callable $kerja): mixed
    {
        $kunci = fopen("{$this->simpan->folder}/$nama.lock", 'c');
        flock($kunci, LOCK_EX);
        try {
            return $kerja();
        } finally {
            flock($kunci, LOCK_UN);
            fclose($kunci);
        }
    }

    public function sinkron(): void
    {
        $this->bergantian('sinkron', $this->salinCatatan(...));
        $this->ambilBerkasKurang();
    }

    /** Membuang salinan lokal, lalu menyalin semuanya lagi dari blockchain. Dipakai kalau database lokal diubah orang. */
    public function salinUlang(): void
    {
        $this->bergantian('sinkron', fn() => $this->salinCatatan(dariAwal: true));
        $this->ambilBerkasKurang();
    }

    private function salinCatatan(bool $dariAwal = false): void
    {
        $terakhir = $dariAwal ? 0 : (int) $this->simpan->nilai("SELECT nilai FROM penanda WHERE nama = 'blok'");
        $terakhir = max($terakhir, $this->rantai->jaringan['blokAwal'] - 1);
        $sekarang = $this->rantai->blokTerakhir();
        if ($sekarang <= $terakhir) return;
        $peristiwa = $this->rantai->peristiwa($terakhir + 1, $sekarang);

        $blok = array_values(array_unique(array_column($peristiwa, 'blok')));
        $isiBlok = $this->rantai->rpcBanyak(array_map(fn($n) => ['eth_getBlockByNumber', ['0x' . dechex($n), false]], $blok));
        $waktuBlok = array_combine($blok, array_map(fn($b) => (int) hexdec($b['timestamp']), $isiBlok));
        $rincian = $this->bacaKlaim(self::idKlaim($peristiwa));

        // Satu transaksi database: kalau aplikasi mati di tengah jalan, tidak ada data setengah jadi.
        $db = $this->simpan->db;
        $db->beginTransaction();
        try {
            if ($dariAwal) foreach (['klaim', 'vendor'] as $tabel) $db->exec("DELETE FROM $tabel");
            // Klaimnya dulu, karena part, dokumen, dan riwayat menunjuk ke situ.
            foreach ($rincian as $id => $r) $this->simpanKlaim($id, $r);
            foreach ($peristiwa as $p) $this->simpanPeristiwa($p, $waktuBlok[$p['blok']]);
            $this->simpan->jalankan("REPLACE INTO penanda VALUES ('blok', ?)", $sekarang);
            $db->commit();
        } catch (Throwable $galat) {
            $db->rollBack();
            throw $galat;
        }
    }

    private static function idKlaim(array $peristiwa): array
    {
        return array_values(array_unique(array_filter(array_map(fn($p) => $p['isi']['klaimId'] ?? null, $peristiwa))));
    }

    /** @return array<string, array{klaim: array, part: array}> isi klaim menurut blockchain */
    private function bacaKlaim(array $daftarId): array
    {
        $tanya = [];
        foreach ($daftarId as $id) array_push($tanya, ['ambilKlaim', [$id]], ['ambilPart', [$id]]);
        $jawab = $this->rantai->panggilBanyak($tanya);
        $hasil = [];
        foreach ($daftarId as $i => $id) $hasil[$id] = ['klaim' => $jawab[$i * 2], 'part' => $jawab[$i * 2 + 1]];
        return $hasil;
    }

    private function simpanPeristiwa(array $p, int $waktu): void
    {
        $isi = $p['isi'];
        if ($p['nama'] === 'VendorBerubah') {
            $this->simpan->jalankan('REPLACE INTO vendor VALUES (?, ?, ?)', $isi['vendor'], mb_scrub($isi['nama'], 'UTF-8'), $isi['status']);
            return;
        }
        $urutan = $p['blok'] * 10_000 + $p['urutan'];
        $cerita = match ($p['nama']) {
            'StatusBerubah' => 'Status menjadi ' . STATUS[$isi['ke']],
            'PartBerubah' => 'Part ' . ($isi['baris'] + 1) . ': ' . STATUS_PART[$isi['status']],
            'DokumenDicatat' => JENIS[$isi['jenis']] . ' dicatat',
        };
        if ($p['nama'] === 'DokumenDicatat') $this->simpan->jalankan('REPLACE INTO dokumen VALUES (?, ?, ?, ?, ?, ?)', $isi['hash'], $isi['klaimId'], $isi['jenis'], $isi['oleh'], $waktu, $urutan);
        $this->simpan->jalankan('REPLACE INTO riwayat VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', "{$p['tx']}:{$p['urutan']}", $isi['klaimId'], $cerita, $isi['baris'] ?? null, $isi['ke'] ?? $isi['status'] ?? null, $isi['oleh'], $waktu, $p['blok'], $p['tx'], $urutan);
    }

    private function simpanKlaim(string $id, array $r): void
    {
        $k = $r['klaim'];
        $isi = [
            'bengkel' => $k['bengkel'], 'asuransi' => $k['asuransi'], 'adjuster' => $k['adjuster'], 'status' => $k['status'], 'jumlah_part' => $k['jumlahPart'], 'part_selesai' => $k['partSelesai'],
            'nilai_estimasi' => $k['nilaiEstimasi'], 'nilai_disetujui' => $k['nilaiDisetujui'], 'nilai_tagihan' => $k['nilaiTagihan'], 'nilai_tambahan' => $k['nilaiTambahan'], 'part_tambahan' => $k['partTambahan'], 'nilai_dibatalkan' => $k['nilaiDibatalkan'],
        ];
        // Bukan REPLACE, karena REPLACE menghapus barisnya dulu, dan part serta riwayatnya ikut terhapus.
        $ganti = implode(', ', array_map(fn($n) => "$n = VALUES($n)", array_keys($isi)));
        $this->simpan->jalankan('INSERT INTO klaim (id, ' . implode(', ', array_keys($isi)) . ') VALUES (?' . str_repeat(', ?', count($isi)) . ") ON DUPLICATE KEY UPDATE $ganti", $id, ...array_values($isi));
        foreach ($r['part'] as $baris => $p) $this->simpan->jalankan('REPLACE INTO part VALUES (?, ?, ?, ?, ?, ?)', $id, $baris, $p['vendor'], $p['status'], $p['unit'], $p['harga']);
    }

    private function ambilBerkasKurang(): void
    {
        $alamatKe = array_flip($this->rantai->jaringan['alamat']);
        $kurang = $this->simpan->semua('SELECT d.*, k.bengkel, k.asuransi, k.adjuster FROM dokumen d JOIN klaim k ON k.id = d.klaim_id LEFT JOIN berkas b ON b.hash = d.hash WHERE b.hash IS NULL AND d.oleh != ?', $this->rantai->alamat);
        $mati = []; // pihak yang webnya tidak menjawab tidak ditanya berkali-kali dalam satu putaran
        foreach ($kurang as $d) {
            $id = $alamatKe[$d['oleh']] ?? null;
            if (!$id || isset($mati[$id]) || !bolehLihat($this->rantai->alamat, $d)) continue;
            // Permintaan ditandatangani, jadi pihak lain tahu siapa yang meminta tanpa berbagi password.
            $waktu = (string) (int) (microtime(true) * 1000);
            $kepala = [];
            $curl = curl_init('http://127.0.0.1:' . ANGGOTA[$id]['port'] . "/antar-pihak/berkas/{$d['hash']}");
            curl_setopt_array($curl, [
                CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 2, CURLOPT_TIMEOUT => 5, CURLOPT_PROXY => '',
                CURLOPT_HTTPHEADER => ["x-waktu: $waktu", 'x-tanda-tangan: ' . $this->rantai->tandaTanganiPesan(pesanAkses($d['hash'], $waktu))],
                CURLOPT_HEADERFUNCTION => function ($_, $baris) use (&$kepala) {
                    [$nama, $isi] = explode(':', $baris, 2) + [1 => ''];
                    $kepala[strtolower($nama)] = trim($isi);
                    return strlen($baris);
                },
            ]);
            $isi = curl_exec($curl);
            if ($isi === false) $mati[$id] = true;
            if (curl_getinfo($curl, CURLINFO_RESPONSE_CODE) !== 200 || !is_string($isi)) continue;
            // Jangan percaya kiriman begitu saja: hash-nya harus sama dengan yang di blockchain.
            if (sidikJari($isi) !== $d['hash']) {
                error_log("Berkas {$d['hash']} dari $id tidak cocok dengan blockchain, dibuang.");
                continue;
            }
            $this->simpan->simpanBerkas($isi, rawurldecode($kepala['x-nama'] ?? 'berkas'), 'application/octet-stream');
        }
    }

    // ------------------------------------------- Mencocokkan dengan blockchain

    /** Membandingkan satu klaim di database lokal dengan isi blockchain. */
    private function bandingkan(string $id, array $asli): array
    {
        $lokal = $this->simpan->satu('SELECT * FROM klaim WHERE id = ?', $id);
        if (!$lokal) return [['nama' => 'Klaim', 'lokal' => 'hilang', 'rantai' => 'ada']];
        ['klaim' => $k, 'part' => $partAsli] = $asli;
        if ($k['status'] === 0) return [['nama' => 'Klaim', 'lokal' => 'ada', 'rantai' => 'tidak ada']];
        $beda = [];
        $cek = function (string $nama, mixed $a, mixed $b) use (&$beda) {
            if ((string) $a !== (string) $b) $beda[] = ['nama' => $nama, 'lokal' => (string) $a, 'rantai' => (string) $b];
        };
        $cek('Bengkel', $lokal['bengkel'], $k['bengkel']);
        $cek('Asuransi', $lokal['asuransi'], $k['asuransi']);
        $cek('Adjuster', $lokal['adjuster'], $k['adjuster']);
        $cek('Status', STATUS[$lokal['status']] ?? $lokal['status'], STATUS[$k['status']]);
        $cek('Nilai estimasi', $lokal['nilai_estimasi'], $k['nilaiEstimasi']);
        $cek('Nilai disetujui', $lokal['nilai_disetujui'], $k['nilaiDisetujui']);
        $cek('Nilai tagihan', $lokal['nilai_tagihan'], $k['nilaiTagihan']);
        $cek('Nilai tambahan', $lokal['nilai_tambahan'], $k['nilaiTambahan']);
        $cek('Nilai dibatalkan', $lokal['nilai_dibatalkan'], $k['nilaiDibatalkan']);
        $cek('Jumlah part', $lokal['jumlah_part'], $k['jumlahPart']);
        $cek('Part selesai', $lokal['part_selesai'], $k['partSelesai']);
        $partLokal = array_column($this->simpan->semua('SELECT * FROM part WHERE klaim_id = ?', $id), null, 'baris');
        foreach ($partAsli as $baris => $p) {
            $l = $partLokal[$baris] ?? null;
            $n = $baris + 1;
            $cek("Part $n", $l ? STATUS_PART[$l['status']] ?? $l['status'] : 'hilang', STATUS_PART[$p['status']]);
            if (!$l) continue;
            $cek("Vendor part $n", $l['vendor'], $p['vendor']);
            $cek("Label part $n", $l['unit'], $p['unit']);
            $cek("Harga part $n", $l['harga'], $p['harga']);
        }
        return $beda;
    }

    /** Beda bisa muncul hanya karena ada catatan yang baru masuk. Jadi disinkronkan dan dicek sekali lagi sebelum dilaporkan. */
    private function pastikan(callable $periksa): array
    {
        if (!$periksa()) return [];
        $this->sinkron();
        return $periksa();
    }

    public function periksaKlaim(string $id): array
    {
        return $this->pastikan(fn() => $this->bandingkan($id, $this->bacaKlaim([$id])[$id]));
    }

    /** Semua klaim pihak ini menurut blockchain, termasuk yang hilang dari database lokal. */
    public function periksaSemua(): array
    {
        return $this->pastikan(function () {
            $beda = [];
            foreach ($this->bacaKlaim($this->semuaIdDiRantai()) as $id => $asli) {
                if (bolehLihat($this->rantai->alamat, $asli['klaim']) && $r = $this->bandingkan($id, $asli)) $beda[] = ['id' => $id, 'rincian' => $r];
            }
            return $beda;
        });
    }

    /** Nomor klaim dicari dari blockchain, bukan dari database lokal. Yang sudah ketemu diingat supaya tidak dicari dari blok pertama terus. */
    private function semuaIdDiRantai(): array
    {
        return $this->bergantian('periksa', function () {
            $berkas = "{$this->simpan->folder}/klaim-di-rantai.json";
            $ingat = is_file($berkas) ? json_decode((string) file_get_contents($berkas), true) : null;
            $ingat ??= ['blok' => $this->rantai->jaringan['blokAwal'] - 1, 'id' => []];
            $sekarang = $this->rantai->blokTerakhir();
            if ($sekarang <= $ingat['blok']) return $ingat['id'];
            $ingat = ['blok' => $sekarang, 'id' => array_values(array_unique([...$ingat['id'], ...self::idKlaim($this->rantai->peristiwa($ingat['blok'] + 1, $sekarang))]))];
            file_put_contents($berkas, json_encode($ingat));
            return $ingat['id'];
        });
    }
}
