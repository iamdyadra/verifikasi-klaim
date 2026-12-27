<?php
// Formulir langkah berikutnya, sesuai status klaim dan siapa yang membuka.
require_once __DIR__ . '/bagian.php';
$id = $k['id'];
$s = STATUS[$k['status']];

$produksi = function () use ($id) {
    $tahap = '<label>Tahap<select name="tahap">' . implode('', array_map(fn($t) => '<option>' . e($t) . '</option>', TAHAP)) . '</select></label>';
    return lipat('Tambah foto produksi', formAksi($id, 'produksi', $tahap . kolomCatatan() . unggahan('Foto', true), 'Simpan foto'))
        . lipat('Ada kerusakan tambahan? Ajukan estimasi tambahan', formAksi($id, 'tambahan', isianBiaya() . kolomCatatan() . unggahan('Foto kerusakan tambahan', true), 'Ajukan tambahan'));
};

if ($peran === 'adjuster' && $s === 'Diajukan')
    echo kotakAksi('Catat hasil survei', formAksi($id, 'survei', kolomCatatan('Hasil pemeriksaan kendaraan', true) . unggahan('Foto survei', true), 'Simpan hasil survei'));

if ($peran === 'asuransi' && $s === 'Sudah disurvei')
    echo kotakAksi('Terbitkan SPK', formAksi($id, 'spk', kolom('Nomor SPK', 'nomorSpk') . isianBiaya($usulan) . kolomCatatan() . unggahan('Berkas SPK, kalau ada', false), 'Terbitkan SPK', yakin: PERMANEN)),
        lipat('Tolak estimasi', formAksi($id, 'tolak-estimasi', kolomCatatan('Alasan', true), 'Tolak estimasi', yakin: PERMANEN));

if ($peran === 'bengkel' && $s === 'Estimasi ditolak')
    echo kotakAksi('Ajukan ulang estimasi', formAksi($id, 'ulang', isianBiaya($usulan) . kolomCatatan() . unggahan('Foto baru, kalau ada', false), 'Ajukan ulang'));

if ($peran === 'asuransi' && $s === 'Tambahan diajukan') {
    $nama = implode(', ', array_map(fn($p) => e($p['nama']), $tambahan['part'] ?? []));
    echo kotakAksi('Putuskan estimasi tambahan', formAksi($id, 'putuskan-tambahan',
        '<p>Bengkel meminta tambahan ' . rupiah($k['nilai_tambahan']) . ($nama ? ": $nama" : '') . '.</p>' . pilihan('Keputusan', ['setuju' => 'Setuju', 'tolak' => 'Tolak']) . kolomCatatan(), 'Kirim keputusan', yakin: PERMANEN));
}

$siapTagih = $s === 'SPK terbit' && $k['part_selesai'] === $k['jumlah_part'];
if ($peran === 'bengkel' && ($s === 'Perlu revisi' || $siapTagih)) {
    $potong = $k['nilai_disetujui'] !== $batas ? ', sudah dikurangi part yang dibatalkan' : '';
    $nilai = $batas === '0' ? '<p>Semua isi SPK dibatalkan, jadi klaim ini ditutup tanpa tagihan.</p>'
        : '<label>Nilai tagihan (Rp) <span class="redup">Maksimal ' . rupiah($batas) . $potong . '</span><input name="nilai" inputmode="numeric" data-rupiah required value="' . titik($batas) . '"></label>';
    echo kotakAksi('Lapor selesai dan tagih', formAksi($id, 'selesai', kolom('Nomor invoice', 'nomorInvoice') . $nilai . kolomCatatan() . unggahan('Invoice dan foto hasil', true), 'Kirim tagihan'));
}
if ($peran === 'bengkel' && $s === 'SPK terbit') echo $produksi();

if ($peran === 'asuransi' && $s === 'Menunggu verifikasi')
    echo kotakAksi('Verifikasi tagihan', formAksi($id, 'verifikasi', '<p>Cek jejak part dan buka foto pasangnya dulu, karena sistem tidak bisa menilai isi foto.</p>'
        . pilihan('Hasil', ['Terverifikasi, klaim sah', 'Minta revisi bukti', 'Tolak klaim']) . kolomCatatan() . unggahan('Lampiran, kalau ada', false), 'Simpan hasil', yakin: PERMANEN));
