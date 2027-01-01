<?php
// Semua tombol yang mengubah klaim. Aturannya tetap dicek lagi oleh smart contract.
declare(strict_types=1);

function hargaPart(array $part): array
{
    return array_column($part, 'harga');
}

function ajukanKlaim(): string
{
    $id = '0x' . bin2hex(random_bytes(32));
    $foto = wajibUnggah(J::FotoKerusakan, 'Foto kerusakan wajib dilampirkan.');
    ['part' => $part, 'jasa' => $jasa, 'total' => $total] = rincianBiaya();
    $data = dariData(J::DataKlaim, [
        'nomorKlaim' => teks('nomorKlaim'), 'plat' => mb_strtoupper(teks('plat')), 'kendaraan' => teks('kendaraan'),
        'tanggal' => tanggalKejadian(), 'kerusakan' => teks('kerusakan'), 'jasa' => $jasa, 'part' => $part,
    ]);
    [$asuransi, $adjuster] = [teks('asuransi'), teks('adjuster')];
    if (!isset(denganPeran('asuransi')[$asuransi], denganPeran('adjuster')[$adjuster])) throw new Salah(PESAN_DITOLAK['AnggotaTidakValid']);
    catat([$data, ...$foto], fn($d) => rantai()->kirim('ajukanKlaim', $id, $asuransi, $adjuster, $total, $d));
    return $id;
}

/** @return array<string, callable(array): void> nama aksi di alamat web => kerjanya */
function daftarAksi(): array
{
    return [
        // ------------------------------------------------------ Adjuster
        'survei' => function (array $k) {
            $foto = wajibUnggah(J::HasilSurvei, 'Foto survei wajib dilampirkan.');
            catat([dariData(J::HasilSurvei, ['catatan' => teks('catatan')]), ...$foto], fn($d) => rantai()->kirim('catatSurvei', $k['id'], $d));
        },

        // ------------------------------------------------------ Asuransi
        'spk' => function (array $k) {
            ['part' => $part, 'jasa' => $jasa, 'total' => $total] = rincianBiaya();
            catat([dariData(J::Spk, ['nomorSpk' => teks('nomorSpk'), 'jasa' => $jasa, 'part' => $part, 'catatan' => catatan()]), ...dariUnggahan(J::Spk)],
                fn($d) => rantai()->kirim('terbitkanSpk', $k['id'], $total, hargaPart($part), $d));
        },
        'tolak-estimasi' => function (array $k) {
            catat([dariData(J::Spk, ['keputusan' => 'Estimasi ditolak', 'catatan' => teks('catatan')])], fn($d) => rantai()->kirim('tolakEstimasi', $k['id'], $d));
        },
        'putuskan-tambahan' => function (array $k) {
            $keputusan = teks('keputusan', false);
            if (!in_array($keputusan, ['setuju', 'tolak'], true)) throw new Salah('Keputusan belum dipilih.');
            $setuju = $keputusan === 'setuju';
            if (!$setuju && catatan() === '') throw new Salah('Tulis alasan penolakannya, supaya bengkel tahu.');
            $usulan = rincianSenilai($k, J::EstimasiTambahan, $k['nilai_tambahan']);
            if ($setuju && (!$usulan || count($usulan['part']) !== $k['part_tambahan'])) throw new Salah('Rincian tambahan belum diterima dari bengkel. Coba lagi sebentar.');
            $data = ['keputusan' => $setuju ? 'Tambahan disetujui' : 'Tambahan ditolak', 'catatan' => catatan()] + ($setuju ? ['jasa' => $usulan['jasa'], 'part' => $usulan['part']] : []);
            catat([dariData(J::Spk, $data)], fn($d) => rantai()->kirim('putuskanTambahan', $k['id'], $setuju, $setuju ? hargaPart($usulan['part']) : [], $d));
        },
        'verifikasi' => function (array $k) {
            $pilihan = ['0' => 'Terverifikasi', '1' => 'Minta revisi', '2' => 'Tolak'];
            $nomor = teks('keputusan', false);
            if (!isset($pilihan[$nomor])) throw new Salah('Hasil verifikasi belum dipilih.');
            if ($nomor !== '0' && catatan() === '') throw new Salah('Tulis alasannya di catatan, supaya bengkel tahu apa yang kurang.');
            catat([dariData(J::HasilVerifikasi, ['keputusan' => $pilihan[$nomor], 'catatan' => catatan()]), ...dariUnggahan(J::HasilVerifikasi)],
                fn($d) => rantai()->kirim('verifikasi', $k['id'], (int) $nomor, $d));
        },

        // ------------------------------------------------------- Bengkel
        'ulang' => function (array $k) {
            ['part' => $part, 'jasa' => $jasa, 'total' => $total] = rincianBiaya();
            catat([dariData(J::DataKlaim, ['jasa' => $jasa, 'part' => $part, 'catatan' => catatan()]), ...dariUnggahan(J::FotoKerusakan)],
                fn($d) => rantai()->kirim('ajukanUlang', $k['id'], $total, $d));
        },
        'tambahan' => function (array $k) {
            ['part' => $part, 'jasa' => $jasa, 'total' => $total] = rincianBiaya();
            $foto = wajibUnggah(J::EstimasiTambahan, 'Foto kerusakan tambahan wajib dilampirkan.');
            catat([dariData(J::EstimasiTambahan, ['jasa' => $jasa, 'part' => $part, 'catatan' => catatan()]), ...$foto],
                fn($d) => rantai()->kirim('ajukanTambahan', $k['id'], $total, count($part), $d));
        },
        'pesan' => function (array $k) {
            $baris = nomorBaris();
            $vendor = teks('vendor');
            if ((vendorDari($vendor)['status'] ?? 0) !== 2) throw new Salah('Pilih vendor yang sudah aktif.');
            $rincian = rincianPart($k['id'])[$baris] ?? throw new Salah('Rincian SPK belum diterima dari asuransi. Coba lagi sebentar.');
            // Vendor hanya melihat berkas ini: tanpa nomor polisi, nama pemilik, atau harga di SPK.
            $data = ['nomorPo' => teks('nomorPo'), 'baris' => $baris, 'vendor' => $vendor, 'namaPart' => $rincian['nama'], 'nomorPart' => $rincian['nomor'] ?? '', 'kendaraan' => identitas($k)['kendaraan'] ?? ''];
            catat([dariData(J::PesananPart, $data)], fn($d) => rantai()->kirim('pesanPart', $k['id'], $baris, $vendor, $d));
        },
        'batal' => function (array $k) {
            $baris = nomorBaris();
            $alasan = teks('catatan');
            // Barangnya sudah di bengkel, jadi kerusakannya bisa difoto. Yang tidak pernah sampai memang tidak ada fotonya.
            $diterima = (int) simpan()->nilai('SELECT status FROM part WHERE klaim_id = ? AND baris = ?', $k['id'], $baris) === 3;
            $foto = $diterima ? wajibUnggah(J::PesananPart, 'Foto barang yang rusak atau salah wajib dilampirkan.') : dariUnggahan(J::PesananPart);
            catat([dariData(J::PesananPart, ['keputusan' => 'Part ' . ($baris + 1) . ' dibatalkan', 'catatan' => $alasan]), ...$foto],
                fn($d) => rantai()->kirim('batalkanPart', $k['id'], $baris, $d));
        },
        'terima' => function (array $k) {
            // Yang dibandingkan hash dari kode di label. Kodenya sendiri tidak ada di sistem mana pun, hanya di barangnya.
            $kode = preg_replace('/[^A-Z0-9]/', '', strtoupper(teks('kode')));
            rantai()->kirim('terimaPart', $k['id'], nomorBaris(), sidikJari($kode));
            salinHasilnya();
        },
        'pasang' => function (array $k) {
            $baris = nomorBaris();
            $foto = wajibUnggah(J::FotoPasang, 'Foto part yang sudah terpasang wajib dilampirkan.');
            catat([dariData(J::FotoPasang, ['baris' => $baris, 'catatan' => catatan()]), ...$foto], fn($d) => rantai()->kirim('pasangPart', $k['id'], $baris, $d));
        },
        'produksi' => function (array $k) {
            $tahap = teks('tahap', false);
            if (!in_array($tahap, TAHAP, true)) throw new Salah('Pilih tahap produksinya.');
            $foto = wajibUnggah(J::FotoProduksi, 'Foto produksi wajib dilampirkan.');
            catat([dariData(J::FotoProduksi, ['tahap' => $tahap, 'catatan' => catatan()]), ...$foto], fn($d) => rantai()->kirim('catatProduksi', $k['id'], $d));
        },
        'selesai' => function (array $k) {
            $batas = batasTagihan($k);
            $nilai = $batas === '0' ? '0' : angka($_POST['nilai'] ?? '', 'Nilai tagihan'); // semua isinya dibatalkan, jadi klaim ditutup tanpa tagihan
            if (lebihDari($nilai, $batas)) throw new Salah('Tagihan maksimal ' . rupiah($batas) . ', yaitu nilai SPK dikurangi part yang dibatalkan.');
            $bukti = wajibUnggah(J::BuktiSelesai, 'Invoice atau bukti selesai wajib dilampirkan.');
            catat([dariData(J::BuktiSelesai, ['nomorInvoice' => teks('nomorInvoice'), 'catatan' => catatan()]), ...$bukti],
                fn($d) => rantai()->kirim('laporkanSelesai', $k['id'], $nilai, $d));
        },
    ];
}
