// Membuat kunci dan password acak, sekali saja. Hasilnya di folder rahasia/, yang tidak ikut ke git.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ethers } from "ethers";
import { AKAR, ANGGOTA } from "../aplikasi/config.js";

const acak = (n) => crypto.randomBytes(n).toString("hex");

export function siapkanRahasia() {
  const folder = path.join(AKAR, "rahasia");
  const berkas = path.join(folder, "rahasia.json");
  if (fs.existsSync(berkas)) return JSON.parse(fs.readFileSync(berkas, "utf8"));
  const anggota = {};
  const daftar = [];
  for (const [id, a] of Object.entries(ANGGOTA)) {
    const password = acak(4);
    const garam = acak(16);
    anggota[id] = {
      kunci: ethers.Wallet.createRandom().privateKey, // tanda tangan transaksi
      kunciNode: ethers.Wallet.createRandom().privateKey, // identitas node Besu
      kunciSesi: acak(32),
      password: { garam, hash: crypto.scryptSync(password, garam, 32).toString("hex") },
    };
    daftar.push(`${a.nama.padEnd(11)} http://localhost:${a.port}  password: ${password}`);
  }
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(berkas, JSON.stringify({ anggota }, null, 2), { mode: 0o600 });
  fs.writeFileSync(path.join(folder, "password.txt"), daftar.join("\n") + "\n", { mode: 0o600 });
  return { anggota };
}
