<?php
$menu = ['/' => 'Klaim'] + (saya()['peran'] === 'bengkel' ? ['/klaim/baru' => 'Ajukan klaim'] : []) + ['/daftar-vendor' => 'Vendor', '/cek' => 'Cek berkas', '/jaringan' => 'Jaringan', '/panduan' => 'Panduan'];
$sini = ['Klaim' => '/', 'Ajukan klaim' => '/klaim/baru', 'Vendor part' => '/daftar-vendor', 'Cek keaslian berkas' => '/cek', 'Jaringan' => '/jaringan', 'Panduan' => '/panduan'][$judul] ?? null;
?>
<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title><?= e($judul) ?> · <?= e(saya()['nama']) ?></title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="<?= aset('web.css') ?>">
<script src="<?= aset('menu.js') ?>" defer></script>
<script src="<?= aset('web.js') ?>" defer></script>
</head>
<body data-pihak="<?= e(idSaya()) ?>"<?php if ($versi !== null): ?> data-versi="<?= e($versi) ?>" data-klaim="<?= e($k['id'] ?? '') ?>"<?php endif ?>>
<a class="lompat" href="#isi">Langsung ke isi</a>
<header class="atas"><div>
  <a class="merek" href="/">Verifikasi Klaim</a>
  <strong class="pihak"><?= e(saya()['nama']) ?></strong>
  <?php if ($masuk): ?>
  <nav aria-label="Menu utama">
    <?php foreach ($menu as $ke => $nama): ?><a href="<?= e($ke) ?>"<?= $sini === $ke ? ' aria-current="page"' : '' ?>><?= e($nama) ?></a><?php endforeach ?>
  </nav>
  <?php endif ?>
  <?= tampilan('pindah', ['pintu' => semuaPintu($k)]) ?>
  <?php if ($masuk): ?><form method="post" action="/keluar"><button>Keluar</button></form><?php endif ?>
</div></header>
<main id="isi">
<?php if ($salah): ?><p class="pesan salah" id="salah" role="alert"><?= e($salah) ?></p>
<?php elseif ($pesan): ?><p class="pesan" role="status"><?= e($pesan) ?></p><?php endif ?>
<?php if ($kepala): ?><h1><?= e($judul) ?></h1><?php endif ?>
<?= $isi /* sudah berupa HTML dari berkas tampilan lain */ ?>
</main>
</body>
</html>
