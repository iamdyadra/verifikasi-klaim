<?php require_once __DIR__ . '/bagian.php' ?>
<p class="pengantar">Isi tiga bagian di bawah. Setelah dikirim, adjuster menyurvei kendaraannya, lalu asuransi memutuskan SPK.</p>
<form class="kartu panjang" data-catat method="post" enctype="multipart/form-data" action="/klaim/baru">
  <section><h2>1. Kendaraan dan klaim</h2>
  <div class="dua">
    <?= kolom('Nomor polisi', 'plat', 'B 1234 CD'), kolom('Kendaraan dan tahun', 'kendaraan', 'Avanza 2021'), kolom('Nomor klaim', 'nomorKlaim', 'KLM-0012') ?>
    <label>Tanggal kejadian <span class="redup">Tidak boleh lewat dari hari ini</span><input type="date" name="tanggal" required max="<?= date('Y-m-d') ?>"></label>
    <?php foreach (['asuransi' => ['Asuransi', 'Yang menanggung kendaraan ini'], 'adjuster' => ['Adjuster', 'Yang akan menyurvei']] as $peran => [$label, $ket]): $pilihan = denganPeran($peran); ?>
    <?php if (count($pilihan) === 1): // Satu-satunya pilihan tidak perlu ditanyakan ?><input type="hidden" name="<?= $peran ?>" value="<?= e(array_key_first($pilihan)) ?>"><?php else: ?>
    <label><?= $label ?> <span class="redup"><?= $ket ?></span><select name="<?= $peran ?>">
      <?php foreach ($pilihan as $alamat => $a): ?><option value="<?= e($alamat) ?>"><?= e($a['nama']) ?></option><?php endforeach ?>
    </select></label>
    <?php endif ?><?php endforeach ?>
  </div></section>
  <section><h2>2. Kerusakan</h2>
  <label>Apa yang rusak? <span class="redup">Contoh: bemper depan pecah, lampu kiri retak</span><textarea name="kerusakan" rows="3" required maxlength="1000"></textarea></label>
  <?= unggahan('Foto kerusakan', true) ?></section>
  <section><h2>3. Estimasi biaya</h2>
  <?= isianBiaya() ?></section>
  <button class="utama">Ajukan klaim</button>
</form>
