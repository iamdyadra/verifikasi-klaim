<?php /* Bukti bahwa jaringannya dijalankan bersama: siapa anggotanya, siapa yang membuat blok. */ ?>
<?php if ($besu): ?>
<p class="pengantar">Ini blockchain <strong>konsorsium</strong>: hanya anggota yang terdaftar boleh ikut, dan blok dibuat bergantian oleh semua anggota. Tidak ada satu pihak yang memegang kendali sendiri.</p>
<?php else: ?>
<p class="pesan perhatian">Ini mode simulasi. Blockchain-nya hanya satu node di memori, jadi belum konsorsium. Jalankan mode Besu untuk jaringan 4 node.</p>
<?php endif ?>
<section class="kartu"><h2>Keadaan node milik pihak ini</h2><dl><dt>Blok terakhir</dt><dd><?= titik($blok) ?: '0' ?></dd>
<?php if ($besu): ?><dt>Terhubung ke</dt><dd><?= $peer ?> node lain</dd><dt>Pembuat blok</dt><dd><?= count($validator) ?> node, minimal <?= (int) ceil(count($validator) * 2 / 3) ?> harus setuju</dd><?php endif ?>
<dt>Alamat kontrak</dt><dd class="kode"><?= e(jaringan()['kontrak']) ?></dd></dl></section>
<section class="kartu"><h2>Anggota</h2><ul class="rapi"><?php foreach ($anggota as $a): $ikut = in_array($a['nama'], $validator, true); ?>
<li><div class="baris"><strong><?= e($a['nama']) ?></strong><?php if ($besu): ?><span class="<?= $ikut ? 'cocok' : 'berubah' ?>"><?= $ikut ? 'Ikut membuat blok' : 'Tidak ikut membuat blok' ?></span><?php endif ?></div><div class="kode redup"><?= e($a['alamat']) ?></div></li>
<?php endforeach ?></ul></section>
<section class="kartu"><h2><?= count($terakhir) ?> blok terakhir</h2><div class="gulir"><table><thead><tr><th>Blok</th><th>Dibuat oleh</th><th>Transaksi</th><th>Waktu</th></tr></thead><tbody>
<?php foreach ($terakhir as $b): ?><tr><td><?= $b['nomor'] ?></td><td><?= e($b['pembuat']) ?></td><td><?= $b['transaksi'] ?></td><td><?= waktu($b['waktu']) ?></td></tr><?php endforeach ?>
</tbody></table></div></section>
<?php if ($besu): ?><p class="redup">Untuk purwarupa ini keempat node masih berjalan di satu komputer. Di pemakaian sebenarnya, tiap anggota menjalankan node di komputernya sendiri.</p><?php endif ?>
