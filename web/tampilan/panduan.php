<?php
$alur = [
    ['bengkel', 'Bengkel', 'mengajukan estimasi, daftar part, dan foto kerusakan.'],
    ['adjuster', 'Adjuster', 'menyurvei kendaraan dan mengunggah fotonya.'],
    ['asuransi', 'Asuransi', 'menerbitkan SPK berisi part dan harga yang disetujui, atau menolak estimasinya.'],
    ['bengkel', 'Bengkel', 'memesan tiap part ke vendor.'],
    ['vendor', 'Vendor', 'menandatangani pengiriman dan menempel label berkode di barangnya.'],
    ['bengkel', 'Bengkel', 'memasukkan kode dari label, memasang part, dan mengunggah fotonya.'],
    ['bengkel', 'Bengkel', 'mengirim tagihan setelah semua part terpasang atau dibatalkan.'],
    ['asuransi', 'Asuransi', 'memeriksa jejak part dan bukti, lalu memutuskan tagihannya.'],
];
$istilah = [
    'Estimasi' => 'Perkiraan biaya perbaikan dari bengkel: biaya jasa ditambah harga tiap part.',
    'Adjuster' => 'Pihak yang memeriksa apakah kerusakannya sesuai laporan.',
    'SPK' => 'Surat Perintah Kerja. Izin dari asuransi untuk mulai memperbaiki, berisi part dan harga yang disetujui.',
    'PO' => 'Purchase Order, surat pesanan part dari bengkel ke vendor.',
    'Label' => 'Stiker QR berkode 16 huruf dari vendor. Kodenya hanya ada di barang, jadi bisa mengetiknya berarti barangnya sudah sampai.',
    'Sidik jari berkas' => 'Kode SHA-256 yang dihitung dari isi berkas. Berkasnya diubah sedikit saja, kodenya ikut berubah.',
    'Asli / Isi berubah' => 'Asli berarti sidik jarinya masih sama dengan yang dicatat di blockchain.',
];
$tanya = [
    'Salah kirim, bisa dihapus?' => 'Tidak. Yang sudah tercatat di blockchain tetap ada. Kesalahan diperbaiki lewat langkah berikutnya, misalnya asuransi menolak estimasi lalu bengkel mengajukan ulang.',
    'Kenapa foto saya ditolak?' => 'Foto yang sama sudah pernah dipakai di klaim lain. Satu foto hanya boleh jadi bukti untuk satu klaim.',
    'Barang dari vendor tidak sampai, rusak, atau salah?' => 'Bengkel membatalkan part itu di halaman klaim, lalu mengajukan gantinya lewat estimasi tambahan. Harga part yang batal tidak bisa ditagih.',
    'Apakah foto dan nomor polisi masuk blockchain?' => 'Tidak. Yang masuk hanya sidik jarinya, nilai rupiah, status, dan siapa yang mencatat.',
];
?>
<section class="kartu"><h2>Urutan satu klaim</h2><p class="redup">Yang dicetak tebal dengan latar warna adalah bagian Anda.</p>
<ol class="alur"><?php foreach ($alur as [$p, $nama, $isi]): ?><li<?= $p === $peran ? ' class="milikku"' : '' ?>><strong><?= $nama ?></strong> <?= $isi ?></li><?php endforeach ?></ol></section>
<section class="kartu"><h2>Arti istilah</h2><dl class="istilah"><?php foreach ($istilah as $kata => $arti): ?><dt><?= $kata ?></dt><dd><?= $arti ?></dd><?php endforeach ?></dl></section>
<section class="kartu"><h2>Sering ditanyakan</h2><?php foreach ($tanya as $t => $j): ?><details class="tahap"><summary><?= $t ?></summary><p><?= $j ?></p></details><?php endforeach ?></section>
