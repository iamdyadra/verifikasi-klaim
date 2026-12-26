// Menguji ketahanan jaringan Besu: akun tak dikenal, satu node mati, dua node mati, lalu pulih.
import { execFileSync } from "node:child_process";
import path from "node:path";
import { ethers } from "ethers";
import { AKAR } from "../aplikasi/config.js";
import { sambung } from "../aplikasi/rantai.js";

const { jaringan, provider, kontrak } = sambung("bengkel");
if (jaringan.mode !== "besu") throw new Error("Jalankan dulu npm run mulai:besu.");
const compose = (...a) => execFileSync("docker", ["compose", "-f", path.join(AKAR, "jaringan-besu/docker-compose.yml"), ...a], { stdio: "ignore" });
const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));
async function bertambah(batas) {
  const awal = await provider.getBlockNumber();
  const mulai = Date.now();
  while (Date.now() - mulai < batas) { await tunggu(500); if ((await provider.getBlockNumber()) >= awal + 2) return true; }
  return false;
}
const lapor = (nama, sesuai) => { console.log(`  ${sesuai ? "ok   " : "GAGAL"}  ${nama}`); if (!sesuai) process.exitCode = 1; };

const asing = ethers.Wallet.createRandom().connect(provider);
const galat = await asing.sendTransaction({ to: await kontrak.getAddress(), data: "0x", gasPrice: 0, gasLimit: 50_000, nonce: 0 }).then(() => null, (g) => g);
lapor(`akun di luar daftar ditolak node (${galat?.error?.message ?? galat?.shortMessage ?? "diterima"})`, Boolean(galat));

try {
  compose("stop", "adjuster");
  lapor("1 dari 4 node mati: jaringan tetap jalan", await bertambah(20_000));
  compose("stop", "asuransi-b");
  await tunggu(3000);
  lapor("2 dari 4 node mati: jaringan berhenti dulu (perlu 3 dari 4)", !(await bertambah(12_000)));
} finally {
  compose("start", "asuransi-b", "adjuster");
}
// Selama macet, waktu tunggu QBFT berlipat dua tiap putaran, jadi pulihnya bisa lebih dari satu menit.
lapor("node dinyalakan lagi: jaringan pulih", await bertambah(180_000));
