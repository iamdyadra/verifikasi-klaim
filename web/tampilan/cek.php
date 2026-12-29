<form class="kartu" method="post" enctype="multipart/form-data" action="/cek">
  <p>Pilih berkas, lalu sidik jarinya dibandingkan dengan catatan blockchain.</p>
  <label class="unggah">Berkas <span class="redup">Foto atau dokumen yang mau diperiksa</span><input type="file" name="berkas[]" required></label>
  <button class="utama">Cek berkas</button>
</form>
<?php if ($hash): ?>
<section class="kartu"><h2><?= $klaim ? '<span class="cocok">Tercatat di blockchain</span>' : '<span class="berubah">Tidak tercatat</span>' ?></h2>
<p><?php if ($klaim): ?>Berkas ini sama persis dengan bukti di <a href="/klaim/<?= e($klaim) ?>">klaim ini</a>.<?php else: ?>Isinya pernah diubah, atau memang belum pernah dicatat.<?php endif ?></p>
<p class="kode redup">SHA-256 <?= e($hash) ?></p></section>
<?php endif ?>
