<?php
// Pintu masuk semua halaman. Apache memberi tahu pihaknya lewat PIHAK (lihat laragon/klaim.conf).
declare(strict_types=1);

require __DIR__ . '/../web/awal.php';
require __DIR__ . '/../web/bantu.php';
require __DIR__ . (isset(ANGGOTA[idSaya()]) ? '/../web/pihak.php' : '/../web/depan.php');
