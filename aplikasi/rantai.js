// Penghubung ke blockchain. Tiap pihak punya kunci sendiri dan node sendiri.
import { ethers } from "ethers";
import { bacaJaringan, bacaKontrak, bacaRahasia } from "./config.js";

export function sambung(id) {
  const jaringan = bacaJaringan();
  const provider = new ethers.JsonRpcProvider(jaringan.rpc[id], undefined, { staticNetwork: true, pollingInterval: 500, cacheTimeout: -1 });
  const dompet = new ethers.Wallet(bacaRahasia().anggota[id].kunci, provider);
  const kontrak = new ethers.Contract(jaringan.kontrak, bacaKontrak().abi, dompet);
  return { jaringan, provider, dompet, kontrak };
}

// Transaksi satu pihak dikirim bergantian supaya nomor urutnya (nonce) tidak bentrok.
const antrean = new Map();
export function kirim(rantai, fungsi, ...argumen) {
  const kunci = rantai.dompet.address;
  const jalan = async () => {
    // Cek dulu tanpa mengirim, supaya alasan penolakan kontrak kelihatan jelas.
    await rantai.kontrak[fungsi].staticCall(...argumen);
    // Di jaringan Besu ini gas gratis, jadi tidak ada crypto yang dipakai.
    const opsi = rantai.jaringan.mode === "besu" ? { gasPrice: 0 } : {};
    const tx = await rantai.kontrak[fungsi](...argumen, opsi);
    return tx.wait(1, 60_000);
  };
  const hasil = (antrean.get(kunci) ?? Promise.resolve()).then(jalan, jalan);
  antrean.set(kunci, hasil.catch(() => {}));
  return hasil;
}

const PESAN = {
  BukanPihakBerwenang: "Pihak ini tidak berhak melakukan langkah itu.",
  StatusTidakSesuai: "Langkah ini belum bisa atau sudah lewat untuk status klaim sekarang.",
  StatusPartTidakSesuai: "Langkah ini belum bisa atau sudah lewat untuk part itu.",
  NilaiTidakValid: "Nilainya tidak sah. SPK tidak boleh melebihi estimasi, dan tagihan tidak boleh melebihi SPK dikurangi part yang dibatalkan.",
  KlaimSudahAda: "Klaim itu sudah ada.",
  BarisTidakAda: "Part itu tidak ada di SPK.",
  PartBelumLengkap: "Masih ada part di SPK yang belum terpasang atau dibatalkan.",
  UnitTidakCocok: "Kode label tidak sama dengan yang dikirim vendor. Cek lagi barangnya.",
  TandaTanganTidakSah: "Tanda tangan vendor tidak sah.",
  VendorTidakValid: "Vendor itu belum aktif atau sudah terdaftar.",
  JumlahPartTidakValid: "Jumlah part terlalu banyak, maksimal 100.",
  JumlahDokumenTidakValid: "Bukti wajib dilampirkan, maksimal 20 berkas.",
  AnggotaTidakValid: "Pihak yang dipilih bukan anggota konsorsium.",
};

export function jelaskan(galat) {
  if (galat?.code === "TIMEOUT") return "Blockchain belum memberi jawaban. Catatannya mungkin masih menyusul, jadi cek dulu halaman klaimnya sebelum mengirim ulang.";
  const nama = galat?.revert?.name;
  if (nama === "DokumenSudahDipakai") return `Ditolak: berkas yang sama sudah dipakai di klaim ${pendek(galat.revert.args[1])}.`;
  if (nama === "UnitSudahDipakai") return `Ditolak: label part ini sudah dipakai di klaim ${pendek(galat.revert.args[0])}.`;
  return PESAN[nama] ?? null;
}

export const pendek = (hash) => `${hash.slice(0, 10)}…`;
