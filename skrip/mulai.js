// Menyiapkan blockchain dan kontraknya. Webnya dijalankan Apache Laragon, bukan dari sini.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { AKAR, ANGGOTA, PORT_DEPAN } from "./config.js";
import { pasangLaragon } from "./laragon.js";
import { kembaliKeBesu, pasang } from "./pasang.js";

const mode = process.argv[2] === "besu" ? "besu" : "belajar";
const paket = JSON.parse(fs.readFileSync(path.join(AKAR, "node_modules/hardhat/package.json"), "utf8"));
const hardhat = path.join(AKAR, "node_modules/hardhat", typeof paket.bin === "string" ? paket.bin : paket.bin.hardhat);
const TANPA_PERINGATAN = "--disable-warning=ExperimentalWarning";

let rantai;
let selesai = false;
function berhenti(kode = 0) {
  if (selesai) return;
  selesai = true;
  rantai?.kill();
  if (mode === "belajar" && kembaliKeBesu()) console.log("Web dikembalikan ke data Besu. Nyalakan Docker Desktop kalau mau membukanya.");
  process.exit(kode);
}
for (const tanda of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) process.on(tanda, () => berhenti());

console.log("Menyusun smart contract...");
if (spawnSync(process.execPath, [TANPA_PERINGATAN, hardhat, "build"], { cwd: AKAR, stdio: ["ignore", "ignore", "inherit"] }).status !== 0) process.exit(1);

try {
  const baru = pasangLaragon();
  if (mode === "belajar") {
    rantai = spawn(process.execPath, [TANPA_PERINGATAN, hardhat, "node"], { cwd: AKAR, stdio: ["ignore", "ignore", "inherit"] });
    rantai.on("exit", () => { if (!selesai) console.error("Blockchain simulasi berhenti. Mungkin port 8545 sedang dipakai program lain, misalnya Besu."); berhenti(1); });
  }
  const jaringan = await pasang(mode);
  console.log(`Kontrak ada di ${jaringan.kontrak}`);
  if (baru) console.log("Web baru didaftarkan ke Laragon. Kalau Laragon sudah menyala, klik Stop lalu Start All.");
} catch (galat) {
  console.error(galat.shortMessage ?? galat.message);
  if (mode === "besu") console.error("Sudah menjalankan npm run besu:siapkan dan npm run besu:nyala?");
  berhenti(1);
}

const alamat = `http://localhost:${PORT_DEPAN}`;
const menyala = await fetch(alamat).then((r) => r.ok, () => false);
console.log(menyala ? `\nBuka ${alamat} di browser` : `\nBlockchain siap, tapi webnya belum menyala. Buka Laragon, klik Start All, lalu buka ${alamat}`);
console.log(`Password ${Object.keys(ANGGOTA).length} web ada di rahasia/password.txt\n`);
if (menyala && process.env.BUKA_BROWSER && process.platform === "win32") spawn("cmd", ["/c", "start", "", alamat], { stdio: "ignore" });
if (mode === "belajar") console.log("Mode simulasi: jangan tutup jendela ini selama dipakai. Data hilang kalau dimatikan. Tekan Ctrl+C untuk berhenti.\n");
