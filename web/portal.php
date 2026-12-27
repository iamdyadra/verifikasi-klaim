<?php
// Portal vendor. Hanya ada di web adjuster, supaya konfirmasi vendor tidak lewat server bengkel.
// Vendor tidak menjalankan node. Dia menandatangani di browser, portal ini cuma meneruskan ke blockchain.
// Kunci vendor tidak pernah dikirim ke sini, jadi pemilik portal pun tidak bisa memalsukan tanda tangannya.
declare(strict_types=1);

function pesananVendor(string $alamat): array
{
    $hasil = [];
    foreach (simpan()->semua('SELECT p.*, k.status AS status_klaim FROM part p JOIN klaim k ON k.id = p.klaim_id WHERE p.vendor = ? AND k.adjuster = ?', $alamat, rantai()->alamat) as $p) {
        $data = pesananPart($p);
        if ($data) $hasil[] = ['klaimId' => $p['klaim_id'], 'baris' => $p['baris'], 'status' => $p['status'], 'bisaKirim' => $p['status'] === 1 && $p['status_klaim'] === 4, 'data' => $data];
    }
    return $hasil;
}

function apiVendor(string $jalur): never
{
    $waktu = $_SERVER['HTTP_X_WAKTU'] ?? '';
    $alamat = Rantai::pemilikTandaTangan("Portal vendor $jalur pada $waktu", $waktu, $_SERVER['HTTP_X_TANDA_TANGAN'] ?? '');
    if (!$alamat) jawabJson(['galat' => 'Tanda tangan tidak sah. Cek jam di perangkat ini.'], 401);
    $isi = json_decode((string) file_get_contents('php://input', length: 50_000), true) ?? [];
    try {
        jawabJson(match ($jalur) {
            '/vendor/api/daftar' => vendorDaftar($alamat, $isi),
            '/vendor/api/tugas' => vendorTugas($alamat),
            '/vendor/api/kirim' => vendorKirim($alamat, $isi),
            default => throw new Salah('Alamat itu tidak ada.'),
        });
    } catch (Throwable $galat) {
        $pesan = jelaskan($galat);
        if (!$pesan) error_log((string) $galat);
        jawabJson(['galat' => $pesan ?? 'Gagal terhubung ke blockchain. Coba lagi.'], $pesan ? 400 : 502);
    }
}

function vendorDaftar(string $alamat, array $isi): array
{
    $nama = is_string($isi['nama'] ?? null) ? trim($isi['nama']) : '';
    if ($nama === '' || strlen($nama) > 60) throw new Salah('Nama usaha wajib diisi, maksimal 60 huruf.');
    if (!vendorDari($alamat)) simpan()->jalankan('INSERT OR REPLACE INTO pendaftaran VALUES (?, ?, ?)', $alamat, $nama, time() * 1000);
    return ['ok' => true];
}

function vendorTugas(string $alamat): array
{
    sinkron()->sinkron();
    $v = vendorDari($alamat);
    $daftar = simpan()->satu('SELECT nama FROM pendaftaran WHERE alamat = ?', $alamat);
    return [
        'nama' => $v['nama'] ?? $daftar['nama'] ?? null, 'status' => $v['status'] ?? 0,
        'keterangan' => $v ? STATUS_VENDOR[$v['status']] : ($daftar ? 'Menunggu adjuster' : 'Belum mendaftar'),
        'kontrak' => jaringan()['kontrak'], 'chainId' => rantai()->chainId(), 'pesanan' => pesananVendor($alamat),
    ];
}

function vendorKirim(string $alamat, array $isi): array
{
    sinkron()->sinkron();
    ['klaimId' => $klaimId, 'baris' => $baris, 'unit' => $unit, 'suratJalan' => $teksSurat] = $isi + ['klaimId' => null, 'baris' => null, 'unit' => null, 'suratJalan' => null];
    if (!array_any(pesananVendor($alamat), fn($p) => $p['klaimId'] === $klaimId && $p['baris'] === $baris && $p['bisaKirim'])) throw new Salah('Pesanan itu tidak ada atau sudah dikirim.');
    if (!is_string($teksSurat) || !is_string($unit) || !preg_match('/^0x[0-9a-f]{64}$/D', $unit)) throw new Salah('Data pengiriman tidak lengkap.');
    $ttd = Rantai::uraiTandaTangan($isi['tandaTangan'] ?? null) ?? throw new Salah('Data pengiriman rusak.');
    // Surat jalan tidak bisa diganti setelah tercatat, jadi bentuknya dicek sebelum diteruskan.
    $surat = json_decode($teksSurat, true);
    $boleh = ['nomorSuratJalan', 'namaPart', 'nomorPart', 'nomorSeri', 'garam'];
    $lain = is_array($surat) ? array_diff_key($surat, ['baris' => 0]) : [];
    if (($surat['baris'] ?? null) !== $baris || empty($lain['nomorSuratJalan']) || array_any($lain, fn($v, $k) => !in_array($k, $boleh, true) || !is_string($v) || mb_strlen($v) > 200))
        throw new Salah('Isi surat jalan tidak sesuai dengan pesanannya.');
    catat([['jenis' => J::SuratJalan, 'nama' => 'data.json', 'mime' => JSON_MIME, 'isi' => $teksSurat]],
        fn($d) => rantai()->kirim('konfirmasiKirim', $klaimId, $baris, $unit, $d[0]['hash'], $ttd['v'], $ttd['r'], $ttd['s']));
    return ['ok' => true];
}
