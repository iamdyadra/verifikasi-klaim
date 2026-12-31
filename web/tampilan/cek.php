<form class="kartu sempit" method="post" enctype="multipart/form-data" action="/cek">
  <p>Pilih foto atau dokumennya. Sidik jarinya dihitung, lalu dibandingkan dengan catatan blockchain. Berkasnya tidak disimpan.</p>
  <label class="unggah">Berkas<input type="file" name="berkas[]" required></label>
  <button class="utama">Cek berkas</button>
</form>
<?php if ($hash): ?>
<section class="kartu sempit"><h2 class="<?= $tercatat ? 'cocok' : 'berubah' ?>"><?= $tercatat ? 'Tercatat di blockchain' : 'Tidak tercatat' ?></h2>
<p><?php if ($klaim): ?>Berkas ini sama persis dengan bukti di klaim <a href="/klaim/<?= e($klaim['id']) ?>"><?= e(judulKlaim($klaim)) ?></a>.<?php elseif ($tercatat): ?>Berkas ini sama persis dengan bukti di klaim pihak lain. Klaimnya tidak bisa dibuka dari sini, karena <?= e(saya()['nama']) ?> tidak ikut di klaim itu.<?php else: ?>Isinya pernah diubah, atau memang belum pernah dicatat.<?php endif ?></p>
<p class="kode redup">SHA-256 <?= e($hash) ?></p></section>
<?php endif ?>
