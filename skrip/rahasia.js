// Membuat kunci dan password acak, sekali saja. Hasilnya di folder rahasia/, yang tidak ikut ke git.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ethers } from "ethers";
import { AKAR, ANGGOTA } from "./config.js";

const acak = (n) => crypto.randomBytes(n).toString("hex");
const PUTARAN = 600_000; // sengaja berat, supaya password susah ditebak dari berkasnya
/** Bentuknya PBKDF2 karena PHP bisa menghitungnya tanpa tambahan apa pun. */
function sandikan(password) {
  const garam = acak(16);
  return { garam, pbkdf2: crypto.pbkdf2Sync(password, garam, PUTARAN, 32, "sha256").toString("hex"), putaran: PUTARAN };
}

export function siapkanRahasia() {
  const folder = path.join(AKAR, "rahasia");
  const berkas = path.join(folder, "rahasia.json");
  const berkasPassword = path.join(folder, "password.txt");
  if (fs.existsSync(berkas)) {
    const lama = JSON.parse(fs.readFileSync(berkas, "utf8"));
    return Object.values(lama.anggota).every((a) => a.password.pbkdf2) ? lama : pindahkanPassword(lama, berkas, berkasPassword);
  }
  const anggota = {};
  const daftar = [];
  for (const [id, a] of Object.entries(ANGGOTA)) {
    const password = acak(4);
    anggota[id] = {
      kunci: ethers.Wallet.createRandom().privateKey, // tanda tangan transaksi
      kunciNode: ethers.Wallet.createRandom().privateKey, // identitas node Besu
      kunciSesi: acak(32),
      password: sandikan(password),
    };
    daftar.push(`${a.nama.padEnd(11)} http://localhost:${a.port}  password: ${password}`);
  }
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(berkas, JSON.stringify({ anggota }, null, 2), { mode: 0o600 });
  fs.writeFileSync(berkasPassword, daftar.join("\n") + "\n", { mode: 0o600 });
  return { anggota };
}

/** Versi lama menyimpan password dalam bentuk scrypt, yang tidak bisa dibaca PHP. Password dan kuncinya tidak berubah. */
function pindahkanPassword(rahasia, berkas, berkasPassword) {
  const baris = fs.readFileSync(berkasPassword, "utf8").split("\n");
  for (const [id, a] of Object.entries(ANGGOTA)) {
    const { garam, hash } = rahasia.anggota[id].password;
    if (!hash) continue;
    const password = baris.find((b) => b.includes(`:${a.port} `))?.split("password: ")[1]?.trim() ?? "";
    if (crypto.scryptSync(password, garam, 32).toString("hex") !== hash) throw new Error(`Password ${a.nama} di rahasia/password.txt tidak cocok dengan rahasia.json, jadi tidak ada yang diubah.`);
    rahasia.anggota[id].password = sandikan(password);
  }
  fs.writeFileSync(`${berkas}.baru`, JSON.stringify(rahasia, null, 2), { mode: 0o600 });
  fs.renameSync(`${berkas}.baru`, berkas);
  return rahasia;
}
