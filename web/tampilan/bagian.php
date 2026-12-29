<?php
// Potongan HTML yang dipakai di lebih dari satu halaman.
declare(strict_types=1);

const TERIMA_BERKAS = 'image/jpeg,image/png,image/webp,application/pdf';
const PERMANEN = 'Keputusan ini tidak bisa diubah setelah tercatat di blockchain.';

function plat(?array $data): string
{
    return '<span class="plat">' . e(($data['plat'] ?? '') ?: 'Tanpa plat') . '</span>';
}
function lencana(int $status): string
{
    return "<span class=\"lencana s$status\">" . e(STATUS[$status]) . '</span>';
}
function unggahan(string $label, bool $wajib): string
{
    return '<label class="unggah">' . e($label) . ($wajib ? '' : ' <span class="boleh">(boleh kosong)</span>') . ' <span class="redup">JPG, PNG, WEBP, atau PDF. Maksimal 10 berkas, 10 MB per berkas.</span><input type="file" name="berkas[]" multiple ' . ($wajib ? 'required ' : '') . 'accept="' . TERIMA_BERKAS . '"></label>';
}
function kolomCatatan(string $label = 'Catatan', bool $wajib = false): string
{
    return '<label>' . e($label) . ($wajib ? '' : ' <span class="boleh">(boleh kosong)</span>') . '<textarea name="catatan" rows="2" maxlength="1000"' . ($wajib ? ' required' : '') . '></textarea></label>';
}
function kolom(string $label, string $nama, string $contoh = ''): string
{
    return '<label>' . e($label) . ($contoh ? ' <span class="redup">Contoh: ' . e($contoh) . '</span>' : '') . '<input name="' . e($nama) . '" required maxlength="80"></label>';
}

/**
 * Biaya jasa dan daftar part. Totalnya dihitung server, jadi tidak bisa beda dengan rinciannya.
 * `batas` diisi kalau totalnya tidak boleh melebihi estimasi bengkel.
 */
function isianBiaya(?array $isi = null, string $batas = ''): string
{
    $part = $isi['part'] ?? [];
    ob_start(); ?>
<fieldset class="biaya"<?= $batas !== '' ? ' data-batas="' . e($batas) . '"' : '' ?>><legend>Daftar part</legend>
<p class="redup">Satu baris untuk satu barang. Dua lampu berarti dua baris.</p>
<div class="barang judul" aria-hidden="true"><span>Nama part</span><span>Nomor part</span><span>Harga (Rp)</span></div>
<?php for ($i = 0; $i < max(20, count($part) + 1); $i++): $p = $part[$i] ?? []; ?>
<div class="barang">
  <input name="partNama[]" aria-label="Nama part <?= $i + 1 ?>" placeholder="Nama part" maxlength="80" value="<?= e($p['nama'] ?? '') ?>">
  <input name="partNomor[]" aria-label="Nomor part <?= $i + 1 ?>" placeholder="Nomor part" maxlength="60" value="<?= e($p['nomor'] ?? '') ?>">
  <input name="partHarga[]" aria-label="Harga part <?= $i + 1 ?>" placeholder="Harga" inputmode="numeric" data-rupiah value="<?= titik($p['harga'] ?? '') ?>">
</div>
<?php endfor ?>
<label class="jasa">Biaya jasa (Rp)<input name="jasa" inputmode="numeric" data-rupiah value="<?= titik($isi['jasa'] ?? '') ?>"></label></fieldset>
<?php return ob_get_clean();
}

/** `isi` harus sudah berupa HTML yang aman. */
function formAksi(string $id, string $aksi, string $isi, string $tombol, string $kelas = '', string $yakin = ''): string
{
    return "<form class=\"$kelas\" data-catat" . ($yakin ? ' data-yakin="' . e($yakin) . '"' : '') . ' method="post" enctype="multipart/form-data" action="/klaim/' . e($id) . "/$aksi\">$isi<button class=\"utama\">" . e($tombol) . '</button></form>';
}
function kotakAksi(string $judul, string $form): string
{
    return '<section class="kartu aksi"><h2>' . e($judul) . "</h2>$form</section>";
}
function lipat(string $judul, string $isi): string
{
    return '<details class="kartu"><summary>' . e($judul) . "</summary>$isi</details>";
}
/**
 * Pilihan yang menentukan nasib klaim sengaja tidak ada yang terpilih dari awal.
 * @param array<string|int, array{0: string, 1: string, 2: bool}> $daftar nilai => [judul, akibatnya, perlu alasan]
 */
function pilihan(string $judul, array $daftar): string
{
    $isi = '';
    foreach ($daftar as $nilai => [$teks, $akibat, $alasan]) $isi .= '<label><input type="radio" name="keputusan" value="' . e($nilai) . '" required' . ($alasan ? ' data-alasan' : '') . '><span><strong>' . e($teks) . '</strong><span class="redup">' . e($akibat) . '</span></span></label>';
    return '<fieldset class="pilihan"><legend>' . e($judul) . "</legend>$isi</fieldset>";
}
/** Foto kecil yang bisa dibesarkan. Yang bukan gambar jadi tautan biasa. */
function foto(string $hash, string $nama, bool $gambar, string $tambahan = ''): string
{
    $alamat = '/berkas/' . e($hash);
    return $gambar ? "<a href=\"$alamat\"><img src=\"$alamat\" alt=\"" . e($nama) . "\" width=\"132\" height=\"99\" loading=\"lazy\">$tambahan</a>" : "<a class=\"berkas\" href=\"$alamat\">" . e($nama) . "$tambahan</a>";
}
