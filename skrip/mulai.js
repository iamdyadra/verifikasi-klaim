// Menyalakan semuanya: database, web, blockchain, dan kontraknya. Setelah pemasangan pertama, tidak perlu internet.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { AKAR, PORT_DEPAN } from "./config.js";
import { siapkanDatabase } from "./database.js";
import { pasangLaragon } from "./laragon.js";
import { cekRam, matikanBesu, nyalakanApache, nyalakanBesu, nyalakanDocker, nyalakanMysql, terbuka, tungguBlokBaru } from "./layanan.js";
import { kembaliKeBesu, pasang } from "./kontrak.js";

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
  if (rantai && kembaliKeBesu()) console.log("Web dikembalikan ke data Besu.");
  process.exit(kode);
}
for (const tanda of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) process.on(tanda, () => berhenti());

let nomor = 0;
/** Menulis nama langkahnya dulu, lalu hasilnya, supaya kelihatan sedang menunggu apa. */
async function langkah(nama, kerja) {
  process.stdout.write(`${++nomor}. ${nama}... `);
  console.log((await kerja()) ?? "siap");
}

/** Menyusun kontrak hanya perlu kalau aturannya berubah sejak terakhir disusun. */
function susunKontrak() {
  const umur = (berkas) => (fs.existsSync(path.join(AKAR, berkas)) ? fs.statSync(path.join(AKAR, berkas)).mtimeMs : 0);
  if (umur("artifacts/contracts/VerifikasiKlaim.sol/VerifikasiKlaim.json") > Math.max(umur("contracts/VerifikasiKlaim.sol"), umur("hardhat.config.js"))) return;
  if (spawnSync(process.execPath, [TANPA_PERINGATAN, hardhat, "build"], { cwd: AKAR, stdio: ["ignore", "ignore", "inherit"] }).status !== 0) throw new Error("Smart contract tidak bisa disusun.");
}

async function jalankanBesu() {
  if (!fs.existsSync(path.join(AKAR, "jaringan-besu"))) spawnSync(process.execPath, ["skrip/siapkan-besu.js"], { cwd: AKAR, stdio: "ignore" });
  await langkah("Docker Desktop", nyalakanDocker);
  await langkah("Empat node blockchain", async () => { await nyalakanBesu(); await tungguBlokBaru(); });
}
async function jalankanSimulasi() {
  if (matikanBesu()) console.log("Node Besu dimatikan dulu. Klaimnya tetap tersimpan.");
  if (await terbuka(8545)) throw new Error("Port 8545 sedang dipakai. Mungkin mode cadangan sudah jalan di jendela lain.");
  rantai = spawn(process.execPath, [TANPA_PERINGATAN, hardhat, "node"], { cwd: AKAR, stdio: ["ignore", "ignore", "inherit"] });
  rantai.on("exit", () => { if (!selesai) console.error("Blockchain simulasi berhenti."); berhenti(1); });
}

const mulai = Date.now();
console.log(mode === "besu" ? "\nMenyalakan sistem dengan blockchain Besu, 4 node. Biasanya 1 sampai 2 menit.\n" : "\nMenyalakan mode cadangan: blockchain simulasi, 1 node.\n");
cekRam();
try {
  await langkah("Database MySQL", nyalakanMysql);
  await langkah("Web Apache", () => nyalakanApache(pasangLaragon()));
  await (mode === "besu" ? jalankanBesu() : jalankanSimulasi());
  await langkah("Smart contract dan data tiap pihak", async () => {
    susunKontrak();
    await pasang(mode);
    siapkanDatabase();
  });
} catch (galat) {
  console.error(`\n\n${galat.shortMessage ?? galat.message}`);
  berhenti(1);
}

const alamat = `http://localhost:${PORT_DEPAN}`;
console.log(`\nSiap dalam ${Math.round((Date.now() - mulai) / 1000)} detik. Buka ${alamat} di browser.`);
console.log("Password awalnya ada di rahasia/password.txt. Mau pilih sendiri? Pilih Ganti password di menu.");
if (process.env.BUKA_BROWSER && process.platform === "win32") spawn("cmd", ["/c", "start", "", alamat], { stdio: "ignore" });
console.log(mode === "besu" ? "Jendela ini boleh ditutup. Sistemnya tetap menyala sampai Anda pilih Matikan semuanya."
  : "Jangan tutup jendela ini selama dipakai. Data simulasi hilang kalau dimatikan. Tekan Ctrl+C untuk berhenti.");
