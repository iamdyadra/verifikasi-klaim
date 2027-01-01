<form class="kartu sempit" method="post" action="/masuk">
  <h1>Masuk sebagai <?= e(saya()['nama']) ?></h1>
  <?php if ($ke !== '/'): ?><input type="hidden" name="ke" value="<?= e($ke) ?>"><?php endif ?>
  <label>Password<input type="password" name="password" autocomplete="current-password" required autofocus></label>
  <button class="utama">Masuk</button>
  <details><summary>Lupa password?</summary><p>Klik dua kali "Mulai Sistem.bat" di folder project, lalu pilih "Ganti password". Password yang lama tidak bisa dilihat, karena yang disimpan hanya sidik jarinya.</p></details>
</form>
