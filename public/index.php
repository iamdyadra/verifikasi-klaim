<?php
// Pintu masuk semua halaman. Apache memberi tahu pihaknya lewat PIHAK (lihat laragon/klaim.conf).
declare(strict_types=1);

require __DIR__ . '/../web/inti/awal.php';
require __DIR__ . '/../web/inti/fungsi.php';
require __DIR__ . (isset(ANGGOTA[idSaya()]) ? '/../web/halaman/pihak.php' : '/../web/halaman/depan.php');
