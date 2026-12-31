// Mendaftarkan web ini ke Apache Laragon, supaya ikut menyala tiap Laragon dinyalakan. Cukup sekali.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { AKAR, ANGGOTA, PORT_DEPAN } from "./config.js";
import { siapkanRahasia } from "./rahasia.js";

const garis = (p) => p.replaceAll("\\", "/").replace(/\/$/, "");

/** Laragon menulis versi Apache dan PHP yang sedang dipilih di berkas pengaturannya, jadi dibaca dari situ. */
export function cariLaragon() {
  const folder = [process.env.LARAGON_ROOT, path.resolve(AKAR, "../.."), "C:/laragon"].filter(Boolean).find((f) => fs.existsSync(path.join(f, "etc/apache2/sites-enabled")));
  if (!folder) throw new Error("Laragon tidak ditemukan. Taruh folder project ini di C:\\laragon\\www.");
  const php = fs.readFileSync(path.join(folder, "etc/apache2/fcgid.conf"), "utf8").match(/FcgidWrapper "(.+?)\/php-cgi\.exe"/)?.[1];
  if (!php) throw new Error("PHP Laragon belum terbaca. Buka Laragon, klik Start All sekali, lalu coba lagi.");
  const versi = spawnSync(`${php}/php.exe`, ["-r", "echo PHP_VERSION_ID;"], { encoding: "utf8" }).stdout;
  if (!(Number(versi) >= 80400)) throw new Error("Perlu PHP 8.4 atau lebih baru. Ganti versinya di Laragon: Menu > PHP > Version.");
  return { folder: garis(folder), php: garis(php) };
}

/** Lokasi program Laragon, menurut versi yang dipilih di menunya. */
export function programLaragon(jenis, berkas) {
  const { folder } = cariLaragon();
  const pengaturan = `${folder}/usr/laragon.ini`;
  const versi = fs.existsSync(pengaturan) && fs.readFileSync(pengaturan, "utf8").match(new RegExp(`^\\[${jenis}\\][^[]*?^Version=(.+?)\\s*$`, "m"))?.[1];
  const program = [versi, ...fs.readdirSync(`${folder}/bin/${jenis}`).reverse()].filter(Boolean).map((v) => `${folder}/bin/${jenis}/${v}/bin/${berkas}`).find((f) => fs.existsSync(f));
  if (!program) throw new Error(`${berkas} tidak ditemukan di Laragon.`);
  return program;
}

/** Menjalankan PHP dari terminal dengan ekstensi yang sama seperti di Apache. */
export function jalankanPhp(argumen, opsi = {}) {
  return spawnSync(`${cariLaragon().php}/php.exe`, argumen, { cwd: AKAR, encoding: "utf8", ...opsi, env: { ...process.env, PHP_INI_SCAN_DIR: path.join(AKAR, "laragon/php") } });
}

function alamat(port, id) {
  return `<VirtualHost 127.0.0.1:${port} [::1]:${port}>
    ServerName localhost:${port}
    DocumentRoot "${garis(AKAR)}/public"
${id ? `    SetEnv PIHAK ${id}\n` : ""}    FcgidInitialEnv PHP_INI_SCAN_DIR "${garis(AKAR)}/laragon/php"
    # Cukup untuk 10 berkas, masing-masing 10 MB.
    FcgidMaxRequestLen 115343360
</VirtualHost>`;
}

export function pasangLaragon() {
  const { folder } = cariLaragon();
  siapkanRahasia();
  fs.mkdirSync(path.join(AKAR, "data"), { recursive: true });
  if (!fs.existsSync(path.join(AKAR, "vendor/autoload.php"))) {
    console.log("Mengunduh pustaka PHP...");
    if (jalankanPhp(["-d", "error_reporting=0", `${folder}/bin/composer/composer.phar`, "install", "--no-dev", "--no-interaction"], { stdio: "inherit" }).status !== 0) throw new Error("Pustaka PHP gagal diunduh. Cek internetnya, lalu coba lagi.");
  }
  const isi = fs.readFileSync(path.join(AKAR, "laragon/klaim.conf"), "utf8").replaceAll("{AKAR}", garis(AKAR))
    .replace("{ALAMAT}", [alamat(PORT_DEPAN), ...Object.entries(ANGGOTA).map(([id, a]) => alamat(a.port, id))].join("\n\n"));
  const tujuan = `${folder}/etc/apache2/sites-enabled/verifikasi-klaim.conf`;
  const lama = fs.existsSync(tujuan) ? fs.readFileSync(tujuan, "utf8") : null;
  if (lama === isi) return false;
  fs.writeFileSync(tujuan, isi);
  const cek = spawnSync(programLaragon("apache", "httpd.exe"), ["-t"], { encoding: "utf8" });
  if (cek.status !== 0) {
    // Apache dipakai semua project di Laragon, jadi pengaturan yang ditolak langsung ditarik lagi.
    if (lama === null) fs.rmSync(tujuan); else fs.writeFileSync(tujuan, lama);
    throw new Error(`Apache menolak pengaturannya, jadi dikembalikan seperti semula.\n${cek.stderr}`);
  }
  return true;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(pasangLaragon() ? "Terpasang. Di Laragon klik Stop, lalu Start All, supaya Apache membacanya." : "Sudah terpasang.");
    console.log(`Alamatnya http://localhost:${PORT_DEPAN}`);
  } catch (galat) {
    console.error(galat.message);
    process.exitCode = 1;
  }
}
