<?php require_once __DIR__ . '/bagian.php' ?>
<form class="kartu" data-catat method="post" enctype="multipart/form-data" action="/klaim/baru">
  <div class="dua">
    <?= kolom('Nomor klaim', 'nomorKlaim'), kolom('Nomor polisi kendaraan', 'plat'), kolom('Kendaraan dan tahun', 'kendaraan') ?>
    <label>Tanggal kejadian<input type="date" name="tanggal" required></label>
    <?php foreach (['asuransi' => 'Asuransi', 'adjuster' => 'Adjuster'] as $peran => $label): ?>
    <label><?= $label ?><select name="<?= $peran ?>">
      <?php foreach (denganPeran($peran) as $alamat => $a): ?><option value="<?= e($alamat) ?>"><?= e($a['nama']) ?></option><?php endforeach ?>
    </select></label>
    <?php endforeach ?>
  </div>
  <label>Kerusakan<textarea name="kerusakan" rows="3" required maxlength="1000"></textarea></label>
  <?= isianBiaya(), unggahan('Foto kerusakan (JPG, PNG, WEBP, atau PDF)', true) ?>
  <button class="utama">Ajukan klaim</button>
</form>
