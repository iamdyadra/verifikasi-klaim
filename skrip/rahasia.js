// Membuat kunci dan password acak, sekali saja. Hasilnya di folder rahasia/, yang tidak ikut ke git.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ethers } from "ethers";
import { AKAR, ANGGOTA } from "./config.js";

const folder = path.join(AKAR, "rahasia");
const berkas = path.join(folder, "rahasia.json");
const berkasPassword = path.join(folder, "password.txt");
const acak = (n) => crypto.randomBytes(n).toString("hex");
const PUTARAN = 600_000; // sengaja berat, supaya password susah ditebak dari berkasnya

/** Bentuknya PBKDF2 karena PHP bisa menghitungnya tanpa tambahan apa pun. */
export function sandikan(password) {
  const garam = acak(16);
  return { garam, pbkdf2: crypto.pbkdf2Sync(password, garam, PUTARAN, 32, "sha256").toString("hex"), putaran: PUTARAN };
}

/** Ditulis ke nama lain dulu. Kalau komputernya mati di tengah jalan, kunci yang lama tidak ikut rusak. */
function simpan(rahasia) {
  fs.writeFileSync(`${berkas}.baru`, JSON.stringify(rahasia, null, 2), { mode: 0o600 });
  fs.renameSync(`${berkas}.baru`, berkas);
  return rahasia;
}
const barisPassword = (id, isi) => `${ANGGOTA[id].nama.padEnd(11)} http://localhost:${ANGGOTA[id].port}  password: ${isi}`;

export function siapkanRahasia() {
  if (fs.existsSync(berkas)) {
    const rahasia = JSON.parse(fs.readFileSync(berkas, "utf8"));
    const belumPunya = Object.values(rahasia.anggota).filter((a) => !a.sandiDatabase);
    for (const a of belumPunya) a.sandiDatabase = acak(16);
    return belumPunya.length ? simpan(rahasia) : rahasia;
  }
  const anggota = {};
  const daftar = [];
  for (const id of Object.keys(ANGGOTA)) {
    const password = acak(4);
    anggota[id] = {
      kunci: ethers.Wallet.createRandom().privateKey, // tanda tangan transaksi
      kunciNode: ethers.Wallet.createRandom().privateKey, // identitas node Besu
      kunciSesi: acak(32),
      sandiDatabase: acak(16),
      password: sandikan(password),
    };
    daftar.push(barisPassword(id, password));
  }
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(berkasPassword, daftar.join("\n") + "\n", { mode: 0o600 });
  return simpan({ anggota });
}

/** Kunci vendor contoh disimpan, supaya Anda bisa memulihkannya di portal vendor dan melanjutkan pesanannya. */
export function kunciVendorContoh() {
  const tujuan = path.join(folder, "kunci-vendor-contoh.txt");
  if (!fs.existsSync(tujuan)) fs.writeFileSync(tujuan, `0x${acak(32)}`, { mode: 0o600 });
  return fs.readFileSync(tujuan, "utf8").trim();
}

/** Password pilihan pengguna hanya disimpan dalam bentuk acakan, jadi tidak bisa dibaca lagi dari berkas mana pun. */
export function gantiPassword(id, password) {
  const rahasia = siapkanRahasia();
  Object.assign(rahasia.anggota[id], { password: sandikan(password), kunciSesi: acak(32) }); // yang sedang masuk harus masuk lagi
  simpan(rahasia);
  if (!fs.existsSync(berkasPassword)) return;
  const baris = fs.readFileSync(berkasPassword, "utf8").trim().split("\n");
  fs.writeFileSync(berkasPassword, baris.map((b) => (b.includes(`:${ANGGOTA[id].port} `) ? barisPassword(id, "(sudah Anda ganti sendiri)") : b)).join("\n") + "\n", { mode: 0o600 });
}
