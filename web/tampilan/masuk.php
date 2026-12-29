<form class="kartu sempit" method="post" action="/masuk">
  <label>Password<input type="password" name="password" autocomplete="current-password" required autofocus></label>
  <button class="utama">Masuk</button>
  <p class="redup">Password tiap pihak ada di berkas rahasia/password.txt.</p>
</form>
<p><a href="http://localhost:3000/">Bukan <?= e(saya()['nama']) ?>? Pilih pihak lain</a></p>
