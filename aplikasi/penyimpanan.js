// Penyimpanan milik SATU pihak: database SQLite dan folder berkas di komputernya sendiri.
import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { AKAR } from "./config.js";

export const sidikJari = (isi) => `0x${crypto.createHash("sha256").update(isi).digest("hex")}`;

export function bukaPenyimpanan(idJaringan, idAnggota) {
  const folder = path.join(AKAR, "data", idJaringan, idAnggota);
  const folderBerkas = path.join(folder, "berkas");
  fs.mkdirSync(folderBerkas, { recursive: true });
  const db = new DatabaseSync(path.join(folder, "lokal.db"));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS klaim (
      id TEXT PRIMARY KEY, bengkel TEXT, asuransi TEXT, adjuster TEXT, status INTEGER, jumlah_part INTEGER, part_selesai INTEGER,
      nilai_estimasi TEXT, nilai_disetujui TEXT, nilai_tagihan TEXT, nilai_tambahan TEXT, part_tambahan INTEGER, nilai_dibatalkan TEXT);
    CREATE TABLE IF NOT EXISTS dokumen (
      hash TEXT PRIMARY KEY, klaim_id TEXT, jenis INTEGER, oleh TEXT, waktu INTEGER, urutan INTEGER);
    CREATE TABLE IF NOT EXISTS berkas (hash TEXT PRIMARY KEY, nama TEXT, mime TEXT);
    CREATE TABLE IF NOT EXISTS riwayat (
      kunci TEXT PRIMARY KEY, klaim_id TEXT, isi TEXT, oleh TEXT, waktu INTEGER, blok INTEGER, tx TEXT, urutan INTEGER);
    CREATE TABLE IF NOT EXISTS part (
      klaim_id TEXT, baris INTEGER, vendor TEXT, status INTEGER, unit TEXT, harga TEXT, PRIMARY KEY (klaim_id, baris));
    CREATE TABLE IF NOT EXISTS vendor (alamat TEXT PRIMARY KEY, nama TEXT, status INTEGER);
    CREATE TABLE IF NOT EXISTS pendaftaran (alamat TEXT PRIMARY KEY, nama TEXT, waktu INTEGER);
    CREATE TABLE IF NOT EXISTS penanda (nama TEXT PRIMARY KEY, nilai INTEGER);
  `);

  // Hash berasal dari luar, jadi bentuknya dicek sebelum dipakai sebagai nama file.
  const lokasi = (hash) => {
    if (!/^0x[0-9a-f]{64}$/.test(hash)) throw new Error("Hash tidak valid");
    return path.join(folderBerkas, hash);
  };

  return {
    db,
    lokasi,
    simpanBerkas(isi, nama, mime) {
      const hash = sidikJari(isi);
      if (!fs.existsSync(lokasi(hash))) fs.writeFileSync(lokasi(hash), isi);
      db.prepare("INSERT OR IGNORE INTO berkas VALUES (?, ?, ?)").run(hash, nama, mime);
      return hash;
    },
    buangBerkas(hash) {
      db.prepare("DELETE FROM berkas WHERE hash = ?").run(hash);
      fs.rmSync(lokasi(hash), { force: true });
    },
    bacaBerkas(hash) {
      const info = db.prepare("SELECT * FROM berkas WHERE hash = ?").get(hash);
      if (!info || !fs.existsSync(lokasi(hash))) return null;
      return { ...info, isi: fs.readFileSync(lokasi(hash)) };
    },
    // Dihitung ulang dari isi file setiap kali, bukan percaya catatan lama.
    periksaBerkas(hash) {
      if (!fs.existsSync(lokasi(hash))) return "belum ada";
      return sidikJari(fs.readFileSync(lokasi(hash))) === hash ? "cocok" : "BERUBAH";
    },
  };
}
