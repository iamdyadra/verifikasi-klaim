// Mengukur waktu simpan di blockchain dan SQLite. Memakai kontrak terpisah supaya data klaim tidak tercampur.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { ethers } from "ethers";
import { bacaKontrak } from "../aplikasi/config.js";
import { sambung } from "../aplikasi/rantai.js";

const acak = () => `0x${crypto.randomBytes(32).toString("hex")}`;
const ringkas = (nama, ms) => {
  const u = [...ms].sort((a, b) => a - b);
  console.log(`${nama}: n=${u.length}, median ${u[Math.floor(u.length / 2)].toFixed(2)} ms, p95 ${u[Math.ceil(u.length * 0.95) - 1].toFixed(2)} ms`);
};

const { jaringan, dompet, provider } = sambung("bengkel");
const opsi = jaringan.mode === "besu" ? { gasPrice: 0 } : {};
const { abi, bytecode } = bacaKontrak();
const a = jaringan.alamat;
const kontrak = await new ethers.ContractFactory(abi, bytecode, dompet).deploy([a.bengkel], [a["asuransi-a"]], [a.adjuster], opsi);
await kontrak.waitForDeployment();
const argumen = () => [acak(), a["asuransi-a"], a.adjuster, 5_000_000n, [{ hash: acak(), jenis: 0 }, { hash: acak(), jenis: 1 }]];

console.log(`Mode ${jaringan.mode}, ${os.cpus().length} CPU, Node ${process.version}`);
const satuan = [];
let gas;
for (let i = 0; i < 20; i++) {
  const mulai = performance.now();
  gas = (await (await kontrak.ajukanKlaim(...argumen(), opsi)).wait()).gasUsed;
  satuan.push(performance.now() - mulai);
}
ringkas("Blockchain, satu per satu", satuan);
console.log(`Gas per pengajuan: ${gas}`);

const JUMLAH = 200;
let nonce = await provider.getTransactionCount(dompet.address);
const mulai = performance.now();
const terkirim = [];
for (let i = 0; i < JUMLAH; i++) terkirim.push(await kontrak.ajukanKlaim(...argumen(), { ...opsi, nonce: nonce++, gasLimit: 600_000 }));
const struk = await Promise.all(terkirim.map((t) => t.wait()));
const detik = (performance.now() - mulai) / 1000;
console.log(`Blockchain, ${JUMLAH} beruntun: ${detik.toFixed(1)} detik, ${(JUMLAH / detik).toFixed(1)} transaksi/detik, gagal ${struk.filter((s) => s.status !== 1).length}`);

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "ukur-"));
const db = new DatabaseSync(path.join(folder, "uji.db"));
db.exec("CREATE TABLE k (id TEXT PRIMARY KEY, nilai INTEGER, hash TEXT)");
const isi = db.prepare("INSERT INTO k VALUES (?, ?, ?)");
const lokal = [];
for (let i = 0; i < 200; i++) { const m = performance.now(); isi.run(acak(), 5_000_000, acak()); lokal.push(performance.now() - m); }
ringkas("SQLite, satu per satu", lokal);
db.close();
fs.rmSync(folder, { recursive: true });
