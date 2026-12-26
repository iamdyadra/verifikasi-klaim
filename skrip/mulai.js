// Satu perintah untuk semuanya: blockchain, kontrak, dan empat aplikasi web.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { AKAR, ANGGOTA } from "../aplikasi/config.js";
import { pasang } from "./pasang.js";

const mode = process.argv[2] === "besu" ? "besu" : "belajar";
const paket = JSON.parse(fs.readFileSync(path.join(AKAR, "node_modules/hardhat/package.json"), "utf8"));
const hardhat = path.join(AKAR, "node_modules/hardhat", typeof paket.bin === "string" ? paket.bin : paket.bin.hardhat);

const anak = [];
const jalankan = (argumen, opsi) => {
  const a = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", ...argumen], { cwd: AKAR, ...opsi });
  anak.push(a);
  return a;
};
const berhenti = (kode = 0) => { for (const a of anak) a.kill(); process.exit(kode); };
process.on("SIGINT", () => berhenti());
process.on("SIGTERM", () => berhenti());

console.log("Menyusun smart contract...");
if (spawnSync(process.execPath, [hardhat, "build"], { cwd: AKAR, stdio: ["ignore", "ignore", "inherit"] }).status !== 0) process.exit(1);

if (mode === "belajar") {
  const rantai = jalankan([hardhat, "node"], { stdio: ["ignore", "ignore", "inherit"] });
  rantai.on("exit", () => { console.error("Blockchain lokal berhenti. Mungkin port 8545 sedang dipakai program lain."); berhenti(1); });
}

try {
  const jaringan = await pasang(mode);
  console.log(`Kontrak ada di ${jaringan.kontrak}\n`);
} catch (galat) {
  console.error(galat.shortMessage ?? galat.message);
  if (mode === "besu") console.error("Sudah menjalankan npm run besu:siapkan dan npm run besu:nyala?");
  berhenti(1);
}
console.log(fs.readFileSync(path.join(AKAR, "rahasia/password.txt"), "utf8"));
for (const [id, a] of Object.entries(ANGGOTA)) {
  jalankan(["aplikasi/server.js", id], { stdio: "inherit" })
    .on("exit", () => { console.error(`Web ${a.nama} berhenti, jadi semuanya ikut dihentikan. Lihat pesan di atas.`); berhenti(1); });
}

// Halaman depan cuma berisi tautan ke web tiap pihak. Tidak ada data atau kunci yang lewat sini.
const PORT_DEPAN = 3000;
const isiDepan = { "/": ["aplikasi/depan.html", "text/html; charset=utf-8"], "/web.css": ["aplikasi/aset/web.css", "text/css; charset=utf-8"] };
http.createServer((req, res) => {
  const [berkas, jenis] = isiDepan[req.url] ?? [];
  if (!berkas) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": jenis, "X-Content-Type-Options": "nosniff" }).end(fs.readFileSync(path.join(AKAR, berkas)));
}).on("error", () => console.error(`Port ${PORT_DEPAN} dipakai program lain, jadi halaman depannya tidak ada. Buka alamat tiap pihak langsung.`))
  .listen(PORT_DEPAN, "127.0.0.1", () => {
    console.log(`Buka http://localhost:${PORT_DEPAN} di browser\n`);
    if (process.env.BUKA_BROWSER && process.platform === "win32") spawn("cmd", ["/c", "start", "", `http://localhost:${PORT_DEPAN}`], { stdio: "ignore" });
  });
if (mode === "belajar") console.log("Mode belajar: data hilang kalau dimatikan. Tekan Ctrl+C untuk berhenti.\n");
