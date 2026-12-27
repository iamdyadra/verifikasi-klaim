<?php
$baris = function (array $v, string $tombol = '') { ?>
<li><div class="baris"><strong><?= e($v['nama']) ?></strong><?php if (isset($v['status'])): ?><span class="<?= $v['status'] === 2 ? 'cocok' : 'redup' ?>"><?= e(STATUS_VENDOR[$v['status']]) ?></span><?php endif ?></div>
<div class="kode redup"><?= e($v['alamat']) ?></div>
<?php if ($tombol): ?><form data-catat method="post" action="/daftar-vendor"><input type="hidden" name="alamat" value="<?= e($v['alamat']) ?>"><button class="utama"><?= $tombol ?></button></form><?php endif ?></li>
<?php } ?>
<?php if ($peran === 'adjuster'): ?>
<section class="kartu"><h2>Menunggu diperiksa</h2><p>Hubungi vendornya lewat kontak yang kamu cari sendiri, bukan dari bengkel. Minta dia membacakan kode usahanya, lalu cocokkan.</p>
<?php if (!$menunggu): ?><p class="redup">Tidak ada pendaftaran baru. Vendor mendaftar di <a href="/vendor">portal vendor</a>.</p>
<?php else: ?><ul class="rapi"><?php foreach ($menunggu as $v) $baris($v, 'Daftarkan') ?></ul><?php endif ?></section>
<?php endif ?>
<section class="kartu"><h2>Vendor tercatat</h2>
<?php if (!$vendor): ?><p class="redup">Belum ada vendor.</p>
<?php else: ?><ul class="rapi"><?php foreach ($vendor as $v) $baris($v, $peran === 'asuransi' && $v['status'] === 1 ? 'Aktifkan' : '') ?></ul><?php endif ?></section>
