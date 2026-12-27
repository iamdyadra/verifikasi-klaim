// Lokasi berkas dan sambungan blockchain untuk semua skrip. Webnya sendiri ada di folder web/ (PHP).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ethers } from "ethers";

export const AKAR = fileURLToPath(new URL("..", import.meta.url));
const baca = (nama) => JSON.parse(fs.readFileSync(path.join(AKAR, nama), "utf8"));

// Dua asuransi sengaja dibuat, karena celah "klaim dobel" baru muncul kalau asuransinya lebih dari satu.
export const ANGGOTA = baca("anggota.json");
export const PORT_DEPAN = 3000;
export const bacaJaringan = () => baca("jaringan.json");
export const bacaKontrak = () => baca("artifacts/contracts/VerifikasiKlaim.sol/VerifikasiKlaim.json");

/** Bicara langsung ke kontrak memakai kunci satu pihak, tanpa lewat webnya. */
export function sambung(id) {
  const jaringan = bacaJaringan();
  const provider = new ethers.JsonRpcProvider(jaringan.rpc[id], undefined, { staticNetwork: true, pollingInterval: 500, cacheTimeout: -1 });
  const dompet = new ethers.Wallet(baca("rahasia/rahasia.json").anggota[id].kunci, provider);
  const kontrak = new ethers.Contract(jaringan.kontrak, bacaKontrak().abi, dompet);
  return { jaringan, provider, dompet, kontrak };
}
