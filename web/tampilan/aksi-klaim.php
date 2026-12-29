<?php
// Formulir langkah berikutnya, sesuai status klaim dan siapa yang membuka.
// `lain: true` untuk pekerjaan sampingan, yang ditaruh di bawah daftar part.
require_once __DIR__ . '/bagian.php';
$id = $k['id'];
$s = STATUS[$k['status']];

if ($lain) {
    if ($peran !== 'bengkel' || $s !== 'SPK terbit') return;
    $tahap = '<label>Tahap<select name="tahap">' . implode('', array_map(fn($t) => '<option>' . e($t) . '</option>', TAHAP)) . '</select></label>';
    echo lipat('Tambah foto produksi', formAksi($id, 'produksi', $tahap . unggahan('Foto', true) . kolomCatatan(), 'Simpan foto')),
        lipat('Ada kerusakan tambahan? Ajukan estimasi tambahan', formAksi($id, 'tambahan', '<p>Sebelum diputuskan asuransi, pekerjaan part lain di klaim ini berhenti dulu.</p>' . isianBiaya() . unggahan('Foto kerusakan tambahan', true) . kolomCatatan(), 'Ajukan tambahan'));
    return;
}

if ($peran === 'adjuster' && $s === 'Diajukan')
    echo kotakAksi('Catat hasil survei', formAksi($id, 'survei', kolomCatatan('Hasil pemeriksaan kendaraan', true) . unggahan('Foto survei', true), 'Simpan hasil survei'));

if ($peran === 'asuransi' && $s === 'Sudah disurvei')
    echo kotakAksi('Terbitkan SPK', formAksi($id, 'spk', '<p>Isiannya sudah diambil dari estimasi bengkel. Ubah harganya atau hapus part yang tidak disetujui.</p>' . kolom('Nomor SPK', 'nomorSpk') . isianBiaya($usulan, $k['nilai_estimasi']) . kolomCatatan() . unggahan('Berkas SPK', false), 'Terbitkan SPK', yakin: PERMANEN)),
        lipat('Tolak estimasi', formAksi($id, 'tolak-estimasi', '<p>Bengkel bisa memperbaiki estimasinya, lalu mengajukan ulang.</p>' . kolomCatatan('Alasan', true), 'Tolak estimasi', yakin: PERMANEN));

if ($peran === 'bengkel' && $s === 'Estimasi ditolak')
    echo kotakAksi('Ajukan ulang estimasi', formAksi($id, 'ulang', isianBiaya($usulan) . kolomCatatan() . unggahan('Foto baru', false), 'Ajukan ulang'));

if ($peran === 'asuransi' && $s === 'Tambahan diajukan') {
    $nama = implode(', ', array_map(fn($p) => e($p['nama']), $tambahan['part'] ?? []));
    echo kotakAksi('Putuskan estimasi tambahan', formAksi($id, 'putuskan-tambahan',
        '<p>Bengkel meminta tambahan <strong>' . rupiah($k['nilai_tambahan']) . '</strong>' . ($nama ? ": $nama" : '') . '. <a href="#bukti">Lihat buktinya</a></p>'
        . pilihan('Keputusan', ['setuju' => ['Setuju', 'Nilainya ditambahkan ke SPK.', false], 'tolak' => ['Tolak', 'Bengkel lanjut dengan SPK yang lama.', true]]) . kolomCatatan(), 'Kirim keputusan', yakin: PERMANEN));
}

$siapTagih = $s === 'SPK terbit' && $k['part_selesai'] === $k['jumlah_part'];
if ($peran === 'bengkel' && ($s === 'Perlu revisi' || $siapTagih)) {
    $potong = $k['nilai_disetujui'] !== $batas ? ', sudah dikurangi part yang dibatalkan' : '';
    $nilai = $batas === '0' ? '<p>Semua isi SPK dibatalkan, jadi klaim ini ditutup tanpa tagihan.</p>'
        : '<label>Nilai tagihan (Rp) <span class="redup">Maksimal ' . rupiah($batas) . $potong . '</span><input name="nilai" inputmode="numeric" data-rupiah required value="' . titik($batas) . '"></label>';
    echo kotakAksi('Lapor selesai dan tagih', formAksi($id, 'selesai', kolom('Nomor invoice', 'nomorInvoice') . $nilai . unggahan('Invoice dan foto hasil', true) . kolomCatatan(), 'Kirim tagihan'));
}

if ($peran === 'asuransi' && $s === 'Menunggu verifikasi')
    echo kotakAksi('Verifikasi tagihan', formAksi($id, 'verifikasi', '<p>Tagihan <strong>' . rupiah($k['nilai_tagihan']) . '</strong>. Cek <a href="#part">jejak part dan foto pasangnya</a> serta <a href="#bukti">invoice-nya</a> dulu, karena sistem tidak bisa menilai isi foto.</p>'
        . pilihan('Hasil', [['Terverifikasi, klaim sah', 'Klaim selesai.', false], ['Minta revisi bukti', 'Bengkel melengkapi bukti, lalu menagih ulang.', true], ['Tolak klaim', 'Klaim ditutup dan tidak bisa ditagih lagi.', true]])
        . kolomCatatan() . unggahan('Lampiran', false), 'Simpan hasil', yakin: PERMANEN));
