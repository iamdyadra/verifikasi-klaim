<?php
// Dimuat paling dulu oleh semua halaman: daftar anggota, nama status, dan lokasi berkas.
declare(strict_types=1);

const AKAR = __DIR__ . '/../..';

// Library tanda tangan belum disesuaikan dengan PHP 8.4, jadi peringatan "deprecated" darinya tidak dicatat.
error_reporting(E_ALL & ~E_DEPRECATED);
ini_set('display_errors', '0');
ini_set('log_errors', '1');
ini_set('error_log', AKAR . '/data/web.log');
date_default_timezone_set('Asia/Jakarta');

// Urutannya harus sama dengan enum di kontrak.
const STATUS = ['Tidak ada', 'Diajukan', 'Sudah disurvei', 'Estimasi ditolak', 'SPK terbit', 'Tambahan diajukan', 'Menunggu verifikasi', 'Perlu revisi', 'Terverifikasi', 'Klaim ditolak'];
const STATUS_PART = ['Disetujui di SPK', 'Dipesan', 'Dikirim vendor', 'Diterima bengkel', 'Terpasang', 'Dibatalkan'];
const STATUS_VENDOR = ['Belum terdaftar', 'Menunggu asuransi', 'Aktif'];
const JENIS = ['Data klaim', 'Foto kerusakan', 'Hasil survei', 'SPK', 'Pesanan part', 'Surat jalan', 'Foto pasang', 'Foto produksi', 'Bukti selesai', 'Hasil verifikasi', 'Estimasi tambahan'];
const TAHAP = ['Bongkar pasang', 'Ketok', 'Dempul', 'Cat', 'Finishing dan poles', 'QC']; // sesuai alur produksi bengkel

/** Nomor jenis berkas di kontrak. */
final class J
{
    const DataKlaim = 0, FotoKerusakan = 1, HasilSurvei = 2, Spk = 3, PesananPart = 4, SuratJalan = 5,
        FotoPasang = 6, FotoProduksi = 7, BuktiSelesai = 8, HasilVerifikasi = 9, EstimasiTambahan = 10;
}

/** Kesalahan isian yang aman ditampilkan ke pengguna. */
class Salah extends Exception {}

function bacaJson(string $nama): array
{
    $isi = @file_get_contents(AKAR . "/$nama");
    if ($isi === false) throw new RuntimeException("Berkas $nama belum ada.");
    return json_decode($isi, true, flags: JSON_THROW_ON_ERROR);
}

define('ANGGOTA', bacaJson('anggota.json'));

$pustaka = AKAR . '/vendor/autoload.php';
define('SIAP', is_file($pustaka) && extension_loaded('gmp') && extension_loaded('pdo_mysql') && is_file(AKAR . '/jaringan.json') && is_file(AKAR . '/artifacts/contracts/VerifikasiKlaim.sol/VerifikasiKlaim.json'));
if (is_file($pustaka)) require $pustaka;
require __DIR__ . '/Abi.php';
require __DIR__ . '/Blockchain.php';
require __DIR__ . '/Database.php';
require __DIR__ . '/Sinkron.php';
