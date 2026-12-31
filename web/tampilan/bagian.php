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

// ---------------------------------------------------------------- Formulir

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

/**
 * `isi` harus sudah berupa HTML yang aman.
 * `yakin` memunculkan pertanyaan sebelum dikirim, dan `tentang` disebut di pertanyaan itu.
 */
function formAksi(string $id, string $aksi, string $isi, string $tombol, string $kelas = '', string $yakin = '', string $tentang = ''): string
{
    $data = ($yakin ? ' data-yakin="' . e($yakin) . '"' : '') . ($tentang ? ' data-tentang="' . e($tentang) . '"' : '');
    return "<form class=\"$kelas\" data-catat$data method=\"post\" enctype=\"multipart/form-data\" action=\"/klaim/" . e($id) . "/$aksi\">$isi<button class=\"utama\">" . e($tombol) . '</button></form>';
}
/** Tombol yang membuka formulirnya di tempat. Yang senama bergantian: membuka satu menutup yang lain. */
function pembuka(string $tombol, string $isi, string $senama, string $kelas = 'polos'): string
{
    return '<details class="pembuka" name="' . e($senama) . "\"><summary class=\"$kelas\">" . e($tombol) . "</summary>$isi</details>";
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
/** Tombol untuk membuang salinan lokal yang sudah diubah orang. `dari` halaman yang dibuka lagi setelahnya. */
function tombolSalinUlang(string $dari = '/'): string
{
    return '<form data-catat method="post" action="/salin-ulang"><input type="hidden" name="dari" value="' . e($dari) . '"><button class="utama">Salin ulang dari blockchain</button></form>';
}

// ------------------------------------------------------------------- Bukti

/** Foto kecil yang bisa dibesarkan. Yang bukan gambar jadi tautan biasa. */
function foto(array $d): string
{
    $alamat = '/berkas/' . e($d['hash']);
    $rusak = $d['keadaan'] === 'BERUBAH' ? '<span class="berubah">Isi berubah</span>' : '';
    if (!$d['gambar']) return "<a class=\"berkas\" href=\"$alamat\">" . e($d['nama']) . "$rusak</a>";
    return "<a href=\"$alamat\"><img src=\"" . ($d['kecil'] ?? $alamat) . '" alt="' . e(JENIS[$d['jenis']] . ': ' . $d['nama']) . "\" width=\"132\" height=\"99\">$rusak</a>";
}
/** Data teks tidak ditampilkan sebagai berkas, karena isinya sudah ditulis di halaman. */
function fotoBukti(array $dokumen): string
{
    $isi = implode('', array_map(foto(...), array_filter($dokumen, fn($d) => !$d['data'] && $d['nama'])));
    return $isi === '' ? '' : "<div class=\"foto\">$isi</div>";
}
/** Sidik jari tiap berkas dihitung ulang waktu halaman dibuka, lalu dibandingkan dengan catatan blockchain. */
function keadaanBukti(array $dokumen): string
{
    $keadaan = array_column($dokumen, 'keadaan');
    return match (true) {
        !$keadaan => '',
        in_array('BERUBAH', $keadaan, true) => '<span class="berubah">Isi berubah</span>',
        in_array('belum ada', $keadaan, true) => '<span class="redup">Berkas belum diterima</span>',
        default => '<span class="cocok">Bukti asli</span>',
    };
}
/** Total, dan rinciannya kalau dibuka. Kosong kalau datanya tidak berisi biaya. */
function rincianNilai(array $data): string
{
    $part = partDari($data);
    $jasa = titik($data['jasa'] ?? '') === '' ? null : $data['jasa'];
    if (!$part && $jasa === null) return '';
    $baris = array_map(fn($p) => '<tr><td>' . e($p['nama']) . (e($p['nomor'] ?? '') === '' ? '' : ' <span class="redup">' . e($p['nomor']) . '</span>') . '</td><td>' . rupiah($p['harga']) . '</td></tr>', $part);
    if ($jasa !== null) $baris[] = '<tr><td>Biaya jasa</td><td>' . rupiah($jasa) . '</td></tr>';
    return rupiah(jumlahkan($jasa, ...array_column($part, 'harga'))) . '<details class="rincian"><summary>Lihat rincian</summary><table>' . implode('', $baris) . '</table></details>';
}
