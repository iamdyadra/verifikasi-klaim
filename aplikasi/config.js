// Daftar anggota konsorsium dan lokasi berkas. Semua bagian lain membaca dari sini.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const AKAR = fileURLToPath(new URL("..", import.meta.url));

// Dua asuransi sengaja dibuat, karena celah "klaim dobel" baru muncul kalau asuransinya lebih dari satu.
export const ANGGOTA = {
  bengkel: { nama: "Bengkel", peran: "bengkel", port: 3001 },
  "asuransi-a": { nama: "Asuransi A", peran: "asuransi", port: 3002 },
  "asuransi-b": { nama: "Asuransi B", peran: "asuransi", port: 3003 },
  // Adjuster juga membuka portal vendor, supaya konfirmasi vendor tidak lewat server bengkel.
  adjuster: { nama: "Adjuster", peran: "adjuster", port: 3004 },
};

// Urutannya harus sama dengan enum di kontrak.
export const STATUS = ["Tidak ada", "Diajukan", "Sudah disurvei", "Estimasi ditolak", "SPK terbit", "Tambahan diajukan", "Menunggu verifikasi", "Perlu revisi", "Terverifikasi", "Klaim ditolak"];
export const STATUS_PART = ["Disetujui di SPK", "Dipesan", "Dikirim vendor", "Diterima bengkel", "Terpasang", "Dibatalkan"];
export const STATUS_VENDOR = ["Belum terdaftar", "Menunggu asuransi", "Aktif"];
export const TAHAP = ["Bongkar pasang", "Ketok", "Dempul", "Cat", "Finishing dan poles", "QC"]; // sesuai alur produksi bengkel
export const JENIS = ["Data klaim", "Foto kerusakan", "Hasil survei", "SPK", "Pesanan part", "Surat jalan", "Foto pasang", "Foto produksi", "Bukti selesai", "Hasil verifikasi", "Estimasi tambahan"];
export const J = { DataKlaim: 0, FotoKerusakan: 1, HasilSurvei: 2, Spk: 3, PesananPart: 4, SuratJalan: 5, FotoPasang: 6, FotoProduksi: 7, BuktiSelesai: 8, HasilVerifikasi: 9, EstimasiTambahan: 10 };

const baca = (nama) => JSON.parse(fs.readFileSync(path.join(AKAR, nama), "utf8"));

export const bacaJaringan = () => baca("jaringan.json");
export const bacaRahasia = () => baca("rahasia/rahasia.json");

export function bacaKontrak() {
  return baca("artifacts/contracts/VerifikasiKlaim.sol/VerifikasiKlaim.json");
}
