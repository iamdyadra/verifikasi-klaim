<?php
// Kartu paling atas di halaman klaim: giliran siapa, apa tugasnya, dan formulirnya.
// Tombol di sini hanya soal tampilan. Boleh atau tidaknya tetap ditentukan smart contract.
require_once __DIR__ . '/bagian.php';
[$id, $s] = [$k['id'], STATUS[$k['status']]];
$milikku = $giliran === $peran;
$pintu = $giliran && !$milikku ? array_find(semuaPintu($k), fn($p) => $p['giliran']) : null;
$siapa = isset($k[$giliran ?? '']) ? namaPihak($k[$giliran]) : ucfirst((string) $giliran);
// Alasan asuransi ditaruh di dekat formulirnya, karena itu yang harus diperbaiki.
$gagal = array_find(array_reverse($perjalanan), fn($p) => $p['keadaan'] === 'gagal');
$alasan = in_array($s, ['Estimasi ditolak', 'Perlu revisi', 'Klaim ditolak'], true) ? $gagal['langkah']['data']['catatan'] ?? '' : '';
$mengerjakanPart = $peran === 'bengkel' && $s === 'SPK terbit' && $k['part_selesai'] < $k['jumlah_part'];
$siapTagih = $peran === 'bengkel' && ($s === 'Perlu revisi' || ($s === 'SPK terbit' && !$mengerjakanPart));

[$judul, $isi] = match (true) {
    $s === 'Terverifikasi' => [$k['nilai_tagihan'] === '0' ? 'Ditutup tanpa tagihan' : 'Tagihan ' . rupiah($k['nilai_tagihan']) . ' sudah diverifikasi asuransi', ''],
    $s === 'Klaim ditolak' => ['Klaim ditolak asuransi', '<p>Klaim ini tidak bisa ditagih lagi.</p>'],

    $peran === 'adjuster' && $s === 'Diajukan' => [$tugas, formAksi($id, 'survei', kolomCatatan('Hasil pemeriksaan kendaraan', true) . unggahan('Foto survei', true), 'Simpan hasil survei')],

    $peran === 'asuransi' && $s === 'Sudah disurvei' => ['Periksa estimasi ' . rupiah($k['nilai_estimasi']), '<p>Cek foto kerusakan dan hasil surveinya di bawah, lalu putuskan.</p><div class="pembuka-pembuka">'
        . pembuka('Buat SPK', formAksi($id, 'spk', '<p>Isiannya sudah diambil dari estimasi bengkel. Ubah harganya, atau hapus part yang tidak disetujui.</p>' . kolom('Nomor SPK', 'nomorSpk') . isianBiaya($usulan, $k['nilai_estimasi']) . kolomCatatan() . unggahan('Berkas SPK', false), 'Terbitkan SPK', yakin: PERMANEN), 'putusan', 'utama')
        . pembuka('Tolak estimasi', formAksi($id, 'tolak-estimasi', '<p>Bengkel bisa memperbaiki estimasinya, lalu mengajukan ulang.</p>' . kolomCatatan('Alasan', true), 'Kirim penolakan', yakin: PERMANEN), 'putusan') . '</div>'],

    $peran === 'bengkel' && $s === 'Estimasi ditolak' => [$tugas, formAksi($id, 'ulang', isianBiaya($usulan) . kolomCatatan() . unggahan('Foto baru', false), 'Ajukan ulang')],

    $peran === 'asuransi' && $s === 'Tambahan diajukan' => ['Setujui atau tolak tambahan ' . rupiah($k['nilai_tambahan']), formAksi($id, 'putuskan-tambahan',
        ($tambahan ? '<p>Yang diminta: ' . implode(', ', [...array_map(fn($p) => e($p['nama']), $tambahan['part']), ...($tambahan['jasa'] !== '0' ? ['jasa ' . rupiah($tambahan['jasa'])] : [])]) . '. Fotonya ada di perjalanan klaim.</p>' : '')
        . pilihan('Keputusan', ['setuju' => ['Setuju', 'Nilainya ditambahkan ke SPK.', false], 'tolak' => ['Tolak', 'Bengkel lanjut dengan SPK yang lama.', true]]) . kolomCatatan(), 'Kirim keputusan', yakin: PERMANEN)],

    $mengerjakanPart => [$tugas, tampilan('kerja-part', compact('k', 'jejak', 'vendor'))],

    $siapTagih => [$tugas, formAksi($id, 'selesai', kolom('Nomor invoice', 'nomorInvoice')
        . ($batas === '0' ? '<p>Semua isi SPK dibatalkan, jadi klaim ini ditutup tanpa tagihan.</p>'
            : '<label>Nilai tagihan (Rp) <span class="redup">Maksimal ' . rupiah($batas) . ($k['nilai_disetujui'] !== $batas ? ', sudah dikurangi part yang dibatalkan' : '') . '</span><input name="nilai" inputmode="numeric" data-rupiah required value="' . titik($batas) . '"></label>')
        . unggahan('Invoice dan foto hasil', true) . kolomCatatan(), 'Kirim tagihan')],

    $peran === 'asuransi' && $s === 'Menunggu verifikasi' => ['Periksa tagihan ' . rupiah($k['nilai_tagihan']), formAksi($id, 'verifikasi',
        '<p>' . (array_all($dokumen, fn($d) => $d['keadaan'] === 'cocok') ? 'Sistem sudah memastikan tagihannya tidak melebihi SPK dan semua berkasnya asli.' : '<span class="berubah">Ada berkas yang berubah atau belum diterima. Lihat di perjalanan klaim.</span>') . ' Isi fotonya tetap harus Anda lihat sendiri: cek foto pasang dan invoice di bawah.</p>'
        . pilihan('Hasil', [['Terverifikasi, klaim sah', 'Klaim selesai.', false], ['Minta revisi bukti', 'Bengkel melengkapi bukti, lalu menagih ulang.', true], ['Tolak klaim', 'Klaim ditutup dan tidak bisa ditagih lagi.', true]])
        . kolomCatatan() . unggahan('Lampiran', false), 'Simpan hasil', yakin: PERMANEN)],

    default => [$tugas, '<p>Belum ada yang perlu Anda lakukan. Halaman ini berubah sendiri kalau ada kabar baru.</p>'],
};
?>
<section class="tugas <?= $milikku ? 'giliranku' : ($s === 'Klaim ditolak' ? 'gagal' : ($giliran ? 'tunggu' : 'selesai')) ?>" aria-labelledby="tugas">
<p class="giliran"><?= $milikku ? 'Giliran Anda' : ($giliran ? 'Menunggu ' . e($siapa) : 'Klaim selesai') ?></p>
<div class="isi">
<h2 id="tugas"><?= e($judul) ?></h2>
<?php if ($alasan): ?><p class="alasan"><strong>Catatan asuransi:</strong> <?= e($alasan) ?></p><?php endif ?>
<?= $isi ?>
<?php if ($peran === 'bengkel' && $s === 'SPK terbit'): ?>
<div class="sampingan"><h3>Pekerjaan lain</h3><div class="pembuka-pembuka">
<?= pembuka('Tambah foto produksi', formAksi($id, 'produksi', '<label>Tahap<select name="tahap">' . implode('', array_map(fn($t) => '<option>' . e($t) . '</option>', TAHAP)) . '</select></label>' . unggahan('Foto', true) . kolomCatatan(), 'Simpan foto'), 'sampingan') ?>
<?= pembuka('Ajukan estimasi tambahan', formAksi($id, 'tambahan', '<p>Untuk kerusakan yang baru terlihat. Sebelum diputuskan asuransi, pekerjaan part lain di klaim ini berhenti sementara.</p>' . isianBiaya() . unggahan('Foto kerusakan tambahan', true) . kolomCatatan(), 'Ajukan tambahan'), 'sampingan') ?>
</div></div>
<?php endif ?>
<?php if ($pintu): ?><p class="buka-pihak"><a href="<?= e($pintu['alamat']) ?>">Buka sebagai <?= e($pintu['nama']) ?></a> <span class="redup">Hanya ada di purwarupa ini, supaya bisa dicoba di satu laptop.</span></p><?php endif ?>
</div></section>
