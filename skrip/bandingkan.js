// Percobaan utama skripsi: data dirusak dengan cara yang sama di empat rancangan.
// Pertanyaannya selalu sama: "Kalau pengelola data curang, apakah pihak lain bisa tahu?"
// Yang memeriksa dianggap TIDAK menyimpan salinan sendiri di rancangan 1 sampai 3.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { ethers } from "ethers";
import { AKAR, sambung } from "./config.js";
import { KIRIM_PART, masuk } from "./klien.js";

const sha = (t) => crypto.createHash("sha256").update(t).digest("hex");
const DATA = [
  { langkah: "estimasi", oleh: "bengkel", nilai: 5_000_000, foto: "foto kerusakan" },
  { langkah: "persetujuan", oleh: "asuransi", nilai: 4_500_000, foto: "SPK" },
  { langkah: "tagihan", oleh: "bengkel", nilai: 4_500_000, foto: "foto selesai" },
];
const kunci = Object.fromEntries(["bengkel", "asuransi", "vendor"].map((p) => [p, crypto.generateKeyPairSync("ed25519")]));
const isi = (b) => JSON.stringify([b.langkah, b.oleh, b.nilai, b.hashFoto]);

// Tiga rancangan pembanding. "periksa" mengembalikan true kalau kecurangan ketahuan.
const PEMBANDING = {
  "1. Database biasa": {
    buat: () => DATA.map((d) => ({ ...d })),
    rapikan: (baris) => baris,
    periksa: () => false, // tidak ada apa pun untuk dicocokkan
  },
  "2. Database + rantai hash": {
    buat() { return this.rapikan(DATA.map((d) => ({ ...d }))); },
    // Pengelola bisa menghitung ulang seluruh hash, karena tidak ada rahasia di dalamnya.
    rapikan(baris) { let lalu = ""; for (const b of baris) { b.hashFoto = sha(b.foto); b.lalu = lalu; lalu = b.hash = sha(lalu + isi(b)); } return baris; },
    periksa(baris) { let lalu = ""; return baris.some((b) => { const rusak = b.lalu !== lalu || b.hashFoto !== sha(b.foto) || b.hash !== sha(lalu + isi(b)); lalu = b.hash; return rusak; }); },
  },
  "3. Database + tanda tangan": {
    buat: () => DATA.map((d) => { const b = { ...d, hashFoto: sha(d.foto) }; b.ttd = crypto.sign(null, Buffer.from(isi(b)), kunci[b.oleh].privateKey); return b; }),
    rapikan: (baris) => baris, // pengelola tidak punya kunci para pihak
    periksa: (baris) => baris.some((b) => b.hashFoto !== sha(b.foto) || !crypto.verify(null, Buffer.from(isi(b)), kunci[b.oleh].publicKey, b.ttd)),
  },
};

const SERANGAN = {
  "Nilai persetujuan diubah": (baris) => { baris[1].nilai = 9_000_000; },
  "Isi foto diganti": (baris) => { baris[0].foto = "foto lain"; },
  "Nilai diubah lalu hash dihitung ulang": (baris, r) => { baris[1].nilai = 9_000_000; r.rapikan(baris); },
  "Catatan terakhir dihapus": (baris) => { baris.pop(); },
  // Bengkel mencatat "part sudah dikirim" atas nama vendor, padahal kunci yang dia punya cuma kuncinya sendiri.
  "Bengkel memalsukan konfirmasi vendor": (baris, r) => {
    const palsu = { langkah: "part dikirim", oleh: "vendor", nilai: 0, foto: "surat jalan palsu" };
    palsu.hashFoto = sha(palsu.foto);
    palsu.ttd = crypto.sign(null, Buffer.from(isi(palsu)), kunci.bengkel.privateKey);
    baris.push(palsu);
    r.rapikan(baris);
  },
};

const hasil = {};
for (const [nama, r] of Object.entries(PEMBANDING)) {
  if (r.periksa(r.buat())) throw new Error(`${nama} salah tuduh pada data yang belum diubah`);
  hasil[nama] = Object.fromEntries(Object.entries(SERANGAN).map(([s, serang]) => { const b = r.buat(); serang(b, r); return [s, r.periksa(b)]; }));
}

// Rancangan 4: sistem yang sebenarnya. Database lokal bengkel dirusak langsung, lalu dilihat apakah webnya memberi tahu.
const rantai = sambung("bengkel");
const bengkel = await masuk("bengkel");
const folder = path.join(AKAR, "data", rantai.jaringan.id, "bengkel");
const lokasi = (hash) => path.join(folder, "berkas", hash);
const db = new DatabaseSync(path.join(folder, "lokal.db"));
db.exec("PRAGMA busy_timeout = 5000");
const klaim = db.prepare("SELECT * FROM klaim WHERE status = 8 LIMIT 1").get();
if (!klaim) throw new Error("Belum ada klaim terverifikasi. Jalankan npm run contoh dulu.");
const foto = db.prepare("SELECT hash FROM dokumen WHERE klaim_id = ? AND jenis = 1").get(klaim.id).hash;

async function halaman(jalur) {
  const r = await bengkel.buka(jalur);
  if (r.kode !== 200) throw new Error(`Halaman ${jalur} tidak bisa dibuka (${r.kode}).`);
  return r.teks;
}
// Peringatan di halaman utama menyebut klaim yang tidak sama dengan blockchain.
const adaBeda = async () => (await halaman("/")).match(/role="alert">[^]*?<\/p>/)?.[0].includes(klaim.id) ?? false;
const fotoBerubah = async () => (await halaman(`/klaim/${klaim.id}`)).includes("Isi berubah");
if ((await adaBeda()) || (await fotoBerubah())) throw new Error("Data awal sudah tidak cocok.");

async function coba(rusak, periksa, pulih) {
  rusak();
  try { return await periksa(); } finally { pulih(); }
}
const ubahNilai = (n) => db.prepare("UPDATE klaim SET nilai_disetujui = ? WHERE id = ?").run(n, klaim.id);
const nilaiDiubah = await coba(() => ubahNilai("9000000"), adaBeda, () => ubahNilai(klaim.nilai_disetujui));

/** Mencoba langsung ke kontrak dengan tanda tangan bengkel, untuk part yang memang sedang menunggu vendor. */
async function palsukanVendor() {
  const part = db.prepare("SELECT p.* FROM part p JOIN klaim k ON k.id = p.klaim_id WHERE p.status = 1 AND k.status = 4 LIMIT 1").get();
  if (!part) throw new Error("Tidak ada part yang menunggu vendor. Jalankan npm run contoh lagi.");
  const [unit, suratJalan] = [1, 2].map(() => ethers.hexlify(ethers.randomBytes(32)));
  const domain = { name: "VerifikasiKlaim", version: "1", chainId: (await rantai.provider.getNetwork()).chainId, verifyingContract: rantai.jaringan.kontrak };
  const { v, r, s } = ethers.Signature.from(await rantai.dompet.signTypedData(domain, KIRIM_PART, { klaimId: part.klaim_id, baris: part.baris, unit, suratJalan }));
  try { await rantai.kontrak.konfirmasiKirim.staticCall(part.klaim_id, part.baris, unit, suratJalan, v, r, s); return false; }
  catch (galat) { if (galat.revert?.name === "TandaTanganTidakSah") return true; throw galat; }
}
const isiFoto = fs.readFileSync(lokasi(foto));
hasil["4. Sistem ini (blockchain)"] = {
  "Nilai persetujuan diubah": nilaiDiubah,
  "Isi foto diganti": await coba(() => fs.appendFileSync(lokasi(foto), "x"), fotoBerubah, () => fs.writeFileSync(lokasi(foto), isiFoto)),
  // Menghitung ulang hash lokal tidak ada gunanya: pembandingnya ada di node pihak lain.
  "Nilai diubah lalu hash dihitung ulang": nilaiDiubah,
  "Catatan terakhir dihapus": await coba(
    () => db.prepare("DELETE FROM klaim WHERE id = ?").run(klaim.id), adaBeda,
    () => db.prepare(`INSERT INTO klaim VALUES (${Object.keys(klaim).map(() => "?").join(",")})`).run(...Object.values(klaim))),
  "Bengkel memalsukan konfirmasi vendor": await palsukanVendor(),
};
if ((await adaBeda()) || (await fotoBerubah())) throw new Error("Data tidak kembali seperti semula.");

for (const [nama, baris] of Object.entries(hasil)) {
  console.log(`\n${nama}`);
  for (const [s, ketahuan] of Object.entries(baris)) console.log(`  ${ketahuan ? "ketahuan      " : "TIDAK ketahuan"}  ${s}`);
}
console.log("\nCatatan: tidak satu pun rancangan bisa tahu kalau foto atau angkanya sudah bohong sejak pertama kali dimasukkan.");
