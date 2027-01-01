<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Portal vendor part</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="<?= aset('web.css') ?>">
<link rel="stylesheet" href="<?= aset('portal.css') ?>">
</head>
<body data-pihak="vendor">
<header class="atas"><div><strong class="merek">Verifikasi Klaim</strong><strong class="pihak">Vendor part</strong><span id="siapa"></span><?= tampilan('pindah', ['pintu' => semuaPintu(portal: true)]) ?></div></header>
<main>
  <p id="pesan" class="pesan" role="status" hidden></p>

  <form id="daftar" class="kartu" hidden>
    <h1>Daftarkan usaha</h1>
    <p>Cukup isi nama usaha. Tidak perlu password, karena kunci tanda tangan dibuat dan disimpan di browser ini saja.</p>
    <label>Nama usaha <span class="redup">Contoh: Sumber Part Jaya</span><input name="nama" required maxlength="60"></label>
    <button class="utama">Daftar</button>
    <p class="redup">Setelah mendaftar: adjuster mencocokkan kode usaha Anda, asuransi mengaktifkan, lalu pesanan part mulai masuk.</p>
    <details><summary>Sudah pernah daftar di perangkat lain?</summary>
      <label>Kunci cadangan<input name="kunci" autocomplete="off"></label>
      <button type="button" id="pulihkan" class="polos">Pakai kunci ini</button>
    </details>
  </form>

  <section id="status" class="kartu" hidden>
    <h1 id="nama"></h1>
    <ol id="tahap" class="tahapan" hidden><li>Mendaftar</li><li>Dicocokkan adjuster</li><li>Diaktifkan asuransi</li></ol>
    <p id="keterangan"></p>
    <details id="usaha" hidden><summary>Kode usaha dan kunci cadangan</summary>
      <p>Kode usaha, untuk dibacakan ke adjuster:</p>
      <p id="alamat" class="kode"></p>
      <button type="button" id="salin" class="polos">Salin kode</button>
      <button type="button" id="cadangkan" class="polos">Unduh kunci cadangan</button>
      <p class="redup">Unduh cadangannya. Kalau riwayat browser dihapus, kunci ini hilang dan Anda harus mendaftar lagi.</p>
    </details>
  </section>

  <section id="pesanan"></section>
  <p id="kakiPesanan" hidden><button type="button" id="muatUlang" class="polos">Muat ulang pesanan</button> <span class="redup">Pesanan baru juga muncul sendiri.</span></p>

  <dialog id="label" aria-label="Label part">
    <div id="cetak"><div id="qr"></div><p id="kode" class="kode"></p><p id="barang"></p></div>
    <p class="redup">Tempel label ini di barangnya. Jangan kirim kodenya lewat chat, karena kode ini bukti barangnya sampai.</p>
    <button type="button" id="cetakLabel" class="utama">Cetak</button>
    <button type="button" id="tutup" class="polos">Tutup</button>
  </dialog>
</main>
<script src="<?= aset('menu.js') ?>"></script>
<script src="/vendor/ethers.js"></script>
<script src="/vendor/qrcode.js"></script>
<script src="<?= aset('portal.js') ?>"></script>
</body>
</html>
