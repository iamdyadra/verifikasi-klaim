// Menyalakan dan mematikan program yang dibutuhkan sistem: Apache dan MySQL milik Laragon, Docker Desktop, dan node Besu.
// Laragon tidak punya perintah terminal untuk "Start All", jadi Apache dan MySQL-nya dijalankan langsung.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { AKAR, ANGGOTA, PORT_DEPAN } from "./config.js";
import { programLaragon } from "./laragon.js";

const berkasCatatan = path.join(AKAR, "data/layanan.json");
const compose = path.join(AKAR, "jaringan-besu/docker-compose.yml");
const PORT_WEB = [PORT_DEPAN, ...Object.values(ANGGOTA).map((a) => a.port)];
const PORT_NODE = 8545;
const PORT_MYSQL = 3306;
const CHAIN_SIMULASI = "0x7a69"; // 31337

const jalankan = (program, argumen, opsi = {}) => spawnSync(program, argumen, { cwd: AKAR, encoding: "utf8", windowsHide: true, ...opsi });
const docker = (...argumen) => jalankan("docker", argumen);
const powershell = (perintah) => jalankan("powershell", ["-NoProfile", "-Command", perintah]);

async function tunggu(syarat, batas) {
  for (const mulai = Date.now(); Date.now() - mulai < batas; await new Promise((r) => setTimeout(r, 500))) if (await syarat()) return true;
  return false;
}
export const terbuka = (port) => new Promise((jawab) => {
  const s = net.connect({ port, host: "127.0.0.1" });
  for (const [kejadian, hasil] of [["connect", true], ["error", false]]) s.once(kejadian, () => { s.destroy(); jawab(hasil); });
});
const yangTerbuka = async (daftar) => (await Promise.all(daftar.map(async (p) => ((await terbuka(p)) ? p : 0)))).filter(Boolean);
const bentrok = (daftar, apa) => new Error(`Port ${daftar.join(", ")} sedang dipakai program lain, jadi ${apa} tidak bisa menyala. Tutup dulu program itu, lalu ulangi.`);
const webMenyala = () => fetch(`http://127.0.0.1:${PORT_DEPAN}`).then(async (r) => (await r.text()).includes("Verifikasi klaim"), () => false);
/** Hasil satu pertanyaan ke node, atau null kalau node-nya tidak menjawab. */
const tanyaNode = (method) => fetch(`http://127.0.0.1:${PORT_NODE}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: [] }) })
  .then(async (r) => (await r.json()).result, () => null);

// ------------------------------------------------- Apache dan MySQL Laragon

/** Yang dicatat hanya program yang dinyalakan dari sini. Yang dinyalakan lewat Laragon tidak ikut dimatikan. */
const bacaCatatan = () => (fs.existsSync(berkasCatatan) ? JSON.parse(fs.readFileSync(berkasCatatan, "utf8")) : {});
function catat(isi) {
  fs.mkdirSync(path.dirname(berkasCatatan), { recursive: true });
  fs.writeFileSync(berkasCatatan, JSON.stringify({ ...bacaCatatan(), ...isi }));
}
/** Nomor proses dipakai ulang oleh Windows, jadi nama programnya ikut dicek. */
const berjalan = (program, pid) => jalankan("tasklist", ["/NH", "/FO", "CSV", "/FI", `IMAGENAME eq ${program}`, ...(pid ? ["/FI", `PID eq ${pid}`] : [])]).stdout.includes(`"${program}"`);

/** Jendelanya disembunyikan, dan programnya tetap hidup setelah skrip ini selesai. */
function nyalakanTersembunyi(program, argumen = []) {
  const kutip = (t) => `'${t.replaceAll("'", "''")}'`;
  const r = powershell(`(Start-Process -FilePath ${kutip(program)} ${argumen.length ? `-ArgumentList ${argumen.map(kutip).join(",")}` : ""} -WindowStyle Hidden -PassThru).Id`);
  if (r.status !== 0) throw new Error(`${path.basename(program)} tidak bisa dijalankan.\n${r.stderr}`);
  return Number(r.stdout);
}

export async function nyalakanMysql() {
  if (await terbuka(PORT_MYSQL)) return "sudah menyala";
  const mysql = programLaragon("mysql", "mysqld.exe");
  const pid = nyalakanTersembunyi(mysql, [`--defaults-file="${path.resolve(path.dirname(mysql), "../my.ini")}"`]);
  if (!(await tunggu(() => terbuka(PORT_MYSQL), 60_000))) throw new Error("MySQL tidak mau menyala. Buka Laragon, klik Start All, lalu lihat pesannya.");
  catat({ mysql: pid });
  return "dinyalakan";
}

/** Perintah "httpd -k" di Windows hanya untuk Apache yang dipasang sebagai service. Yang tidak, menunggu sinyal bernama ini. */
function sinyalApache(apache, tanda) {
  const pid = Number(fs.readFileSync(path.resolve(path.dirname(apache), "../logs/httpd.pid"), "utf8"));
  powershell(`[Threading.EventWaitHandle]::OpenExisting('ap${pid}_${tanda}').Set()`);
}

/** `berubah` berarti pengaturan web ini baru ditulis, jadi Apache yang sudah hidup perlu membacanya lagi. */
export async function nyalakanApache(berubah) {
  const apache = programLaragon("apache", "httpd.exe");
  if (berjalan("httpd.exe")) {
    if (!berubah && (await webMenyala())) return "sudah menyala";
    sinyalApache(apache, "restart");
    await new Promise((r) => setTimeout(r, 1500));
    if (await tunggu(webMenyala, 15_000)) return "dimuat ulang";
    throw new Error("Apache menyala, tapi belum membaca web ini. Di Laragon klik Stop, lalu Start All, lalu ulangi.");
  }
  const dipakai = await yangTerbuka([80, ...PORT_WEB]);
  if (dipakai.length) throw bentrok(dipakai, "webnya");
  const pid = nyalakanTersembunyi(apache);
  if (!(await tunggu(webMenyala, 20_000))) throw new Error("Apache tidak mau menyala. Buka Laragon, klik Start All, lalu lihat pesannya.");
  catat({ apache: pid });
  return "dinyalakan";
}

async function matikanLaragon() {
  const { apache, mysql } = bacaCatatan();
  const milikKami = [apache && berjalan("httpd.exe", apache), mysql && berjalan("mysqld.exe", mysql)];
  if (milikKami[0]) {
    sinyalApache(programLaragon("apache", "httpd.exe"), "shutdown");
    if (!(await tunggu(() => !berjalan("httpd.exe", apache), 15_000))) jalankan("taskkill", ["/PID", String(apache), "/T", "/F"]);
  }
  // MySQL diminta berhenti baik-baik, supaya datanya selesai ditulis dulu.
  if (milikKami[1]) {
    const admin = path.join(path.dirname(programLaragon("mysql", "mysqld.exe")), "mysqladmin.exe");
    jalankan(admin, ["-h", "127.0.0.1", "-u", "root", "shutdown"], { env: { ...process.env, MYSQL_PWD: process.env.MYSQL_ROOT_PASSWORD ?? "" } });
    if (!(await tunggu(() => !berjalan("mysqld.exe", mysql), 30_000))) console.log("MySQL belum mau berhenti. Matikan lewat Laragon.");
  }
  return berjalan("httpd.exe") || berjalan("mysqld.exe") ? "Apache atau MySQL masih menyala, karena dinyalakan dari Laragon. Kalau mau dimatikan juga, klik Stop di Laragon." : "Apache dan MySQL mati.";
}

// ------------------------------------------------------------ Docker dan Besu

const dockerMenyala = () => docker("version", "--format", "{{.Server.Version}}").status === 0;

export async function nyalakanDocker() {
  if (dockerMenyala()) return "sudah menyala";
  if (docker("--version").error) throw new Error("Docker Desktop belum terpasang. Pasang dulu dari https://www.docker.com, atau pakai mode cadangan.");
  docker("desktop", "start");
  if (!(await tunggu(dockerMenyala, 180_000))) throw new Error("Docker Desktop belum siap. Buka Docker Desktop, tunggu sampai tertulis Engine running, lalu ulangi.");
  catat({ docker: true });
  return "dinyalakan";
}

/** Port node yang dipegang program lain. Node yang sudah jalan memang memegang port-nya sendiri, walau belum bisa menjawab. */
async function portNodeDipakai() {
  const jalan = docker("compose", "-f", compose, "ps", "--services", "--status", "running").stdout.split(/\s+/);
  return yangTerbuka(Object.keys(ANGGOTA).flatMap((id, i) => (jalan.includes(id) ? [] : [PORT_NODE + i])));
}

export async function nyalakanBesu() {
  // Docker yang baru hidup menyalakan lagi node-nya sendiri. Dicek berulang, supaya node itu tidak dikira program lain.
  let dipakai;
  if (!(await tunggu(async () => (dipakai = await portNodeDipakai()).length === 0, 3000))) {
    if ((await tanyaNode("eth_chainId")) === CHAIN_SIMULASI) throw new Error("Mode cadangan masih jalan. Tutup jendelanya dulu, lalu ulangi.");
    throw bentrok(dipakai, "node blockchain");
  }
  const image = fs.readFileSync(compose, "utf8").match(/image: (\S+)/)[1];
  if (docker("image", "inspect", image).status !== 0) {
    console.log("   Mengunduh Besu. Hanya sekali ini, dan perlu internet...");
    if (jalankan("docker", ["pull", image], { stdio: "inherit" }).status !== 0) throw new Error("Besu gagal diunduh. Sambungkan internet, lalu ulangi.");
  }
  const r = docker("compose", "-f", compose, "up", "-d");
  if (r.status !== 0) throw new Error(`Node Besu tidak mau menyala.\n${r.stderr.trim().split("\n").at(-1)}`);
}

/** Node yang baru hidup belum tentu sudah sepakat dengan yang lain. Siap artinya sudah ada blok baru. */
export async function tungguBlokBaru() {
  let awal = null;
  const maju = async () => {
    const sekarang = Number((await tanyaNode("eth_blockNumber")) ?? NaN);
    if (Number.isNaN(sekarang)) return false;
    awal ??= sekarang;
    return sekarang > awal;
  };
  if (!(await tunggu(maju, 180_000))) throw new Error("Keempat node belum sepakat membuat blok. Pilih Matikan semuanya, lalu nyalakan lagi.");
}

/** Data di dalam node tetap tersimpan. */
export function matikanBesu() {
  if (!fs.existsSync(compose) || !dockerMenyala() || !docker("compose", "-f", compose, "ps", "-aq").stdout.trim()) return false;
  if (docker("compose", "-f", compose, "down").status !== 0) throw new Error("Node Besu tidak mau berhenti. Coba lagi, atau matikan lewat Docker Desktop.");
  return true;
}

export async function matikanSemua() {
  console.log(matikanBesu() ? "Empat node Besu mati. Klaimnya tetap tersimpan." : "Node Besu memang tidak menyala.");
  console.log(await matikanLaragon());
  if (bacaCatatan().docker && dockerMenyala()) {
    docker("desktop", "stop");
    console.log("Docker Desktop mati.");
  }
  fs.rmSync(berkasCatatan, { force: true });
  if (await terbuka(PORT_NODE)) console.log("Mode cadangan masih jalan di jendela lain. Tutup jendela itu untuk mematikannya.");
}

export function cekRam() {
  const bebas = os.freemem() / 1024 ** 3;
  if (bebas < 2.5) console.log(`RAM bebas tinggal ${bebas.toFixed(1).replace(".", ",")} GB. Tutup aplikasi lain supaya tidak lemot.\n`);
}
