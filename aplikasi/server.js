// Aplikasi web untuk SATU pihak. Dijalankan empat kali, sekali untuk tiap anggota.
// Contoh: node aplikasi/server.js bengkel
import crypto from "node:crypto";
import path from "node:path";
import { ethers } from "ethers";
import express from "express";
import multer from "multer";
import { AKAR, ANGGOTA, J, STATUS_VENDOR, TAHAP, bacaRahasia } from "./config.js";
import { sambung, kirim, jelaskan } from "./rantai.js";
import { bukaPenyimpanan, sidikJari } from "./penyimpanan.js";
import { buatSinkron, bolehLihat, pemilikTandaTangan } from "./sinkron.js";
import * as tampil from "./tampilan.js";

const idSaya = process.argv[2];
const saya = ANGGOTA[idSaya];
if (!saya) throw new Error(`Pilih salah satu: ${Object.keys(ANGGOTA).join(", ")}`);

const rantai = sambung(idSaya);
const alamatSaya = rantai.dompet.address;
const simpan = bukaPenyimpanan(rantai.jaringan.id, idSaya);
const { db } = simpan;
const sinkron = buatSinkron(rantai, simpan);
const rahasia = bacaRahasia();
const anggotaPer = Object.fromEntries(Object.entries(rantai.jaringan.alamat).map(([id, alamat]) => [alamat, { ...ANGGOTA[id], alamat }]));
const vendorDari = (alamat) => db.prepare("SELECT * FROM vendor WHERE alamat = ?").get(alamat);
const nama = (alamat) => anggotaPer[alamat]?.nama ?? vendorDari(alamat)?.nama ?? alamat;
const denganPeran = (peran) => Object.values(anggotaPer).filter((a) => a.peran === peran);

class Salah extends Error {} // kesalahan isian yang aman ditampilkan ke pengguna

const app = express();
app.disable("x-powered-by");
app.use(express.urlencoded({ extended: false, limit: "50kb" }));
app.use((req, res, lanjut) => {
  res.set({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin",
    "Content-Security-Policy": `default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'` });
  // Tolak kiriman form yang berasal dari situs lain (CSRF).
  if (req.method === "POST" && req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) return res.status(403).send("Ditolak");
  lanjut();
});

for (const nama of ["web.css", "web.js"]) app.get(`/aset/${nama}`, (req, res) => res.sendFile(path.join(AKAR, "aplikasi/aset", nama)));

// ------------------------------------------------- Antar pihak (mesin ke mesin)

app.get("/antar-pihak/berkas/:hash", (req, res) => {
  const { hash } = req.params;
  const peminta = sinkron.verifikasiPeminta(hash, req.headers["x-waktu"], req.headers["x-tanda-tangan"] ?? "");
  const dokumen = db.prepare("SELECT * FROM dokumen WHERE hash = ?").get(hash);
  const klaim = dokumen && db.prepare("SELECT * FROM klaim WHERE id = ?").get(dokumen.klaim_id);
  if (!peminta || !dokumen || !bolehLihat(peminta, klaim)) return res.sendStatus(403);
  const berkas = simpan.bacaBerkas(hash);
  if (!berkas) return res.sendStatus(404);
  res.set({ "Content-Type": "application/octet-stream", "x-nama": encodeURIComponent(berkas.nama) }).send(berkas.isi);
});

// ------------------------------------------------- Portal vendor (hanya di adjuster)

// Vendor tidak menjalankan node. Dia menandatangani di browser, portal ini cuma meneruskan ke blockchain.
// Kunci vendor tidak pernah dikirim ke sini, jadi pemilik portal pun tidak bisa memalsukan tanda tangannya.
if (saya.peran === "adjuster") {
  const berkasPortal = {
    "/vendor": "aplikasi/portal/vendor.html", "/vendor/portal.js": "aplikasi/portal/portal.js", "/vendor/portal.css": "aplikasi/portal/portal.css",
    "/vendor/ethers.js": "node_modules/ethers/dist/ethers.umd.min.js", "/vendor/qrcode.js": "node_modules/qrcode-generator/dist/qrcode.js",
  };
  for (const [jalur, berkas] of Object.entries(berkasPortal)) app.get(jalur, (req, res) => res.sendFile(path.join(AKAR, berkas)));

  const pemilik = (req) => pemilikTandaTangan(`Portal vendor ${req.path} pada ${req.headers["x-waktu"]}`, req.headers["x-waktu"], req.headers["x-tanda-tangan"] ?? "");
  const pesananVendor = (alamat) => db.prepare("SELECT p.*, k.status AS status_klaim FROM part p JOIN klaim k ON k.id = p.klaim_id WHERE p.vendor = ? AND k.adjuster = ?").all(alamat, alamatSaya)
    .map((p) => ({ klaimId: p.klaim_id, baris: p.baris, status: p.status, bisaKirim: p.status === 1 && p.status_klaim === 4, data: pesananPart(p) }))
    .filter((p) => p.data);
  const jawab = (penangan) => async (req, res) => {
    const alamat = pemilik(req);
    if (!alamat) return res.status(401).json({ galat: "Tanda tangan tidak sah. Cek jam di perangkat ini." });
    try { res.json(await penangan(req, alamat)); } catch (galat) {
      const pesan = galat instanceof Salah ? galat.message : jelaskan(galat);
      if (!pesan) console.error(galat);
      res.status(pesan ? 400 : 502).json({ galat: pesan ?? "Gagal terhubung ke blockchain. Coba lagi." });
    }
  };

  app.use("/vendor/api", express.json({ limit: "50kb" }));
  app.post("/vendor/api/daftar", jawab((req, alamat) => {
    const namaVendor = String(req.body?.nama ?? "").trim();
    if (!namaVendor || Buffer.byteLength(namaVendor) > 60) throw new Salah("Nama usaha wajib diisi, maksimal 60 huruf.");
    if (!vendorDari(alamat)) db.prepare("INSERT OR REPLACE INTO pendaftaran VALUES (?, ?, ?)").run(alamat, namaVendor, Date.now());
    return { ok: true };
  }));
  app.post("/vendor/api/tugas", jawab(async (req, alamat) => {
    await sinkron.sinkron();
    const v = vendorDari(alamat);
    const daftar = db.prepare("SELECT nama FROM pendaftaran WHERE alamat = ?").get(alamat);
    return {
      nama: v?.nama ?? daftar?.nama ?? null, status: v?.status ?? 0, keterangan: v ? STATUS_VENDOR[v.status] : daftar ? "Menunggu adjuster" : "Belum mendaftar",
      kontrak: rantai.jaringan.kontrak, chainId: Number((await rantai.provider.getNetwork()).chainId), pesanan: pesananVendor(alamat),
    };
  }));
  app.post("/vendor/api/kirim", jawab(async (req, alamat) => {
    await sinkron.sinkron();
    const { klaimId, baris, unit, suratJalan, tandaTangan } = req.body ?? {};
    if (!pesananVendor(alamat).some((p) => p.klaimId === klaimId && p.baris === baris && p.bisaKirim)) throw new Salah("Pesanan itu tidak ada atau sudah dikirim.");
    if (typeof suratJalan !== "string" || !/^0x[0-9a-f]{64}$/.test(unit)) throw new Salah("Data pengiriman tidak lengkap.");
    let ttd, surat;
    try { ttd = ethers.Signature.from(tandaTangan); surat = JSON.parse(suratJalan); } catch { throw new Salah("Data pengiriman rusak."); }
    // Surat jalan tidak bisa diganti setelah tercatat, jadi bentuknya dicek sebelum diteruskan.
    const bolehAda = ["baris", "nomorSuratJalan", "namaPart", "nomorPart", "nomorSeri", "garam"];
    const { baris: barisSurat, ...lain } = surat ?? {};
    if (barisSurat !== baris || !lain.nomorSuratJalan || Object.entries(lain).some(([k, v]) => !bolehAda.includes(k) || typeof v !== "string" || v.length > 200))
      throw new Salah("Isi surat jalan tidak sesuai dengan pesanannya.");
    await catat([{ jenis: J.SuratJalan, nama: "data.json", mime: JSON_MIME, isi: Buffer.from(suratJalan) }],
      ([d]) => kirim(rantai, "konfirmasiKirim", klaimId, baris, unit, d.hash, ttd.v, ttd.r, ttd.s));
    return { ok: true };
  }));
}

// ----------------------------------------------------------------- Masuk/keluar

const COOKIE = `sesi_${saya.port}`; // cookie tidak dipisah per port, jadi namanya yang dibedakan
const tanda = (isi) => crypto.createHmac("sha256", rahasia.anggota[idSaya].kunciSesi).update(isi).digest("base64url");
function samaAman(a, b) {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function sudahMasuk(req) {
  const cookie = req.headers.cookie?.split("; ").find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const [habis, segel] = cookie?.split(".") ?? [];
  return Boolean(segel) && samaAman(segel, tanda(habis)) && Number(habis) > Date.now();
}

app.get("/masuk", (req, res) => res.send(tampil.halaman(saya, "Masuk", tampil.formMasuk(), { masuk: false })));
const gagalMasuk = []; // waktu percobaan yang salah dalam satu menit terakhir
app.post("/masuk", (req, res) => {
  while (gagalMasuk[0] < Date.now() - 60_000) gagalMasuk.shift();
  if (gagalMasuk.length >= 10) return res.status(429).send(tampil.halaman(saya, "Masuk", tampil.formMasuk(), { masuk: false, salah: "Terlalu banyak percobaan. Tunggu satu menit, lalu coba lagi." }));
  const { garam, hash } = rahasia.anggota[idSaya].password;
  const coba = crypto.scryptSync(String(req.body.password ?? ""), garam, 32).toString("hex");
  if (!samaAman(coba, hash)) {
    gagalMasuk.push(Date.now());
    return res.status(401).send(tampil.halaman(saya, "Masuk", tampil.formMasuk(), { masuk: false, salah: "Password salah." }));
  }
  const habis = String(Date.now() + 8 * 3600_000);
  res.cookie(COOKIE, `${habis}.${tanda(habis)}`, { httpOnly: true, sameSite: "strict", maxAge: 8 * 3600_000 });
  res.redirect("/");
});
app.post("/keluar", (req, res) => res.clearCookie(COOKIE).redirect("/masuk"));
app.use((req, res, lanjut) => (sudahMasuk(req) ? lanjut() : res.redirect("/masuk")));

// ---------------------------------------------------------------- Alat bantu

const unggah = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 10 } }).array("berkas", 10);

// Jenis file dilihat dari isinya, bukan dari nama atau pengakuan browser.
function jenisBerkas(isi) {
  if (isi.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (isi.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (isi.subarray(0, 4).toString() === "RIFF" && isi.subarray(8, 12).toString() === "WEBP") return "image/webp";
  if (isi.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
  return null;
}

const JSON_MIME = "application/json";
/** Data teks juga dijadikan berkas. Garam acak membuat isinya (misalnya plat) tidak bisa ditebak dari hash. */
const dariData = (jenis, data) => ({ jenis, nama: "data.json", mime: JSON_MIME, isi: Buffer.from(JSON.stringify({ ...data, garam: crypto.randomBytes(16).toString("hex") })) });
const dariUnggahan = (req, jenis) => (req.files ?? []).map((f) => {
  const mime = jenisBerkas(f.buffer);
  if (!mime) throw new Salah(`"${f.originalname}" bukan JPG, PNG, WEBP, atau PDF.`);
  return { jenis, nama: Buffer.from(f.originalname, "latin1").toString("utf8"), mime, isi: f.buffer };
});

/** Simpan berkas di sini, catat hash-nya di blockchain. Kalau blockchain menolak, berkas barunya dibuang. */
async function catat(berkas, panggil) {
  const baru = [];
  const dokumen = [];
  for (const b of berkas) {
    const hash = sidikJari(b.isi);
    if (dokumen.some((d) => d.hash === hash)) continue;
    if (!simpan.bacaBerkas(hash)) baru.push(hash);
    simpan.simpanBerkas(b.isi, b.nama, b.mime);
    dokumen.push({ hash, jenis: b.jenis });
  }
  try {
    await panggil(dokumen);
  } catch (galat) {
    if (galat?.revert) for (const hash of baru) simpan.buangBerkas(hash);
    throw galat;
  }
  await sinkron.sinkron();
}

function angka(teks) {
  const isi = String(teks ?? "").replace(/^\s*Rp/i, "").replace(/\s/g, "");
  // Titik cuma boleh memisahkan ribuan. Tanpa cek ini, "4.5" terbaca 45 rupiah.
  const bersih = /^\d{1,3}(\.\d{3})+$/.test(isi) ? isi.replaceAll(".", "") : isi;
  if (!/^[1-9]\d{0,14}$/.test(bersih)) throw new Salah("Nilai rupiah harus angka bulat, contoh 4.500.000.");
  return BigInt(bersih);
}
function teks(req, kunci, wajib = true) {
  const isi = String(req.body[kunci] ?? "").trim();
  if (wajib && !isi) throw new Salah("Masih ada isian yang kosong.");
  return isi;
}

function dataDari(hash) {
  const b = simpan.bacaBerkas(hash);
  if (b?.mime !== JSON_MIME && b?.nama !== "data.json") return null;
  try { return JSON.parse(b.isi); } catch { return null; }
}

/** Daftar part atau biaya dari form. Baris yang kosong dilewati. */
function rincianBiaya(req, wajibNilai = true) {
  const kolom = (k) => [].concat(req.body[k] ?? []).map((v) => String(v).trim());
  const [namaPart, nomorPart, harga] = ["partNama", "partNomor", "partHarga"].map(kolom);
  const part = namaPart.map((n, i) => ({ nama: n, nomor: (nomorPart[i] ?? "").toUpperCase(), harga: harga[i] ?? "" }))
    .filter((p) => p.nama || p.nomor || p.harga)
    .map((p) => { if (!p.nama) throw new Salah("Ada part yang belum diberi nama."); return { ...p, harga: angka(p.harga).toString() }; });
  const jasa = String(req.body.jasa ?? "").trim() ? angka(req.body.jasa).toString() : "0";
  const total = part.reduce((t, p) => t + BigInt(p.harga), BigInt(jasa));
  if (wajibNilai && total === 0n) throw new Salah("Isi biaya jasa atau minimal satu part.");
  return { part, jasa, total };
}

function klaimSaya(id) {
  const k = db.prepare("SELECT * FROM klaim WHERE id = ?").get(id);
  return bolehLihat(alamatSaya, k) ? k : null;
}
const dokumenKlaim = (id) => db.prepare("SELECT * FROM dokumen WHERE klaim_id = ? ORDER BY urutan").all(id);
const dataJenis = (id, ...jenis) => dokumenKlaim(id).filter((d) => jenis.includes(d.jenis)).map((d) => dataDari(d.hash)).filter(Boolean);
const identitas = (k) => dataJenis(k.id, J.DataKlaim).find((d) => d.kendaraan);
function judulKlaim(k) {
  const data = identitas(k);
  return data ? [data.nomorKlaim, data.kendaraan, data.plat].filter(Boolean).join(" · ") : `Klaim ${k.id.slice(0, 10)}`;
}
const pesananPart = (p) => dataJenis(p.klaim_id, J.PesananPart).find((d) => d.baris === p.baris && d.vendor === p.vendor);

const totalBiaya = (d) => (d.part ?? []).reduce((t, p) => t + BigInt(p.harga), BigInt(d.jasa ?? 0));
/** Rincian terakhir yang totalnya sama dengan nilai di blockchain. Yang lama atau belum lengkap tidak dipakai. */
const rincianSenilai = (k, jenis, nilai) => dataJenis(k.id, jenis).findLast((d) => d.jasa !== undefined && totalBiaya(d) === BigInt(nilai));

/** Nilai SPK dikurangi part yang dibatalkan. Kontrak tidak menyimpan harga per part, jadi dihitung di sini. */
const batasTagihan = (k, jejak) => jejak.filter((p) => p.status === 5).reduce((t, p) => t - BigInt(p.rincian?.harga ?? 0), BigInt(k.nilai_disetujui));

/** Peran yang ditunggu langkahnya, atau null kalau klaimnya sudah selesai. */
function giliran(k) {
  if (k.status !== 4) return [null, "adjuster", "asuransi", "bengkel", null, "asuransi", "asuransi", "bengkel", null, null][k.status];
  const sisa = db.prepare("SELECT status FROM part WHERE klaim_id = ? AND status NOT IN (4, 5)").all(k.id);
  return sisa.length > 0 && sisa.every((p) => p.status === 1) ? "vendor" : "bengkel";
}

/** Menggabungkan status part di blockchain dengan rincian dari berkas SPK, surat jalan, dan foto pasang. */
function jejakPart(k) {
  // Nomor baris mengikuti urutan SPK. Kalau satu berkas SPK belum diterima, baris sesudahnya belum bisa dinamai.
  const spk = dokumenKlaim(k.id).filter((d) => d.jenis === J.Spk);
  const putus = spk.findIndex((d) => !simpan.bacaBerkas(d.hash));
  const rincian = spk.slice(0, putus < 0 ? spk.length : putus).flatMap((d) => dataDari(d.hash)?.part ?? []);
  const surat = dataJenis(k.id, J.SuratJalan);
  const foto = dokumenKlaim(k.id).filter((d) => d.jenis === J.FotoPasang);
  return db.prepare("SELECT * FROM part WHERE klaim_id = ? ORDER BY baris").all(k.id).map((p) => {
    const pasang = foto.find((d) => dataDari(d.hash)?.baris === p.baris);
    return {
      ...p, rincian: rincian[p.baris], surat: surat.find((s) => s.baris === p.baris), namaVendor: BigInt(p.vendor) ? nama(p.vendor) : null,
      // Foto pasang dicatat dalam transaksi yang sama dengan datanya, jadi waktunya sama.
      foto: pasang ? foto.filter((d) => d.waktu === pasang.waktu && d.hash !== pasang.hash && !dataDari(d.hash)) : [],
    };
  });
}

// ------------------------------------------------------------------- Halaman

/** Kalau blockchain mati, halaman tetap terbuka dari salinan lokal, dengan peringatan. */
async function segarkan() {
  try { await sinkron.sinkron(); return null; } catch (galat) {
    console.error(`[${saya.nama}] ${galat.shortMessage ?? galat.message}`);
    return "Blockchain tidak bisa dihubungi. Yang tampil adalah salinan terakhir di komputer ini, dan belum bisa dicocokkan.";
  }
}

app.get("/", async (req, res) => {
  const salah = await segarkan();
  const daftar = db.prepare("SELECT k.*, MAX(r.urutan) AS akhir FROM klaim k JOIN riwayat r ON r.klaim_id = k.id WHERE ? IN (k.bengkel, k.asuransi, k.adjuster) GROUP BY k.id ORDER BY akhir DESC").all(alamatSaya);
  const beda = salah ? [] : await sinkron.periksaSemua();
  const cari = String(req.query.cari ?? "").trim();
  const semua = daftar.map((k) => ({ ...k, data: identitas(k), giliran: giliran(k), namaAsuransi: nama(k.asuransi) }));
  const polos = (t) => String(t ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const cocok = cari ? semua.filter((k) => [k.data?.plat, k.data?.nomorKlaim, k.data?.kendaraan, k.namaAsuransi].some((t) => polos(t).includes(polos(cari)))) : semua;
  res.send(tampil.halaman(saya, "Klaim", tampil.html`${tampil.peringatanBeda(beda)}${tampil.daftarKlaim(cocok, saya, cari, semua.length)}`, { salah, versi: versi() }));
});

/** Nomor catatan terbaru. Browser menanyakannya berkala untuk tahu ada perubahan dari pihak lain. */
const versi = (id = null) => db.prepare("SELECT MAX(r.urutan) AS v FROM riwayat r JOIN klaim k ON k.id = r.klaim_id WHERE ? IN (k.bengkel, k.asuransi, k.adjuster) AND (? IS NULL OR k.id = ?)").get(alamatSaya, id, id).v ?? 0;
app.get("/perubahan", (req, res) => res.json({ versi: versi(req.query.klaim ? String(req.query.klaim) : null) }));

app.get("/jaringan", async (req, res) => {
  const { provider, jaringan } = rantai;
  try {
    const blok = await provider.getBlockNumber();
    const terakhir = await Promise.all(Array.from({ length: Math.min(12, blok + 1) }, (_, i) => provider.getBlock(blok - i)));
    const besu = jaringan.mode === "besu";
    const [peer, validator] = besu ? await Promise.all([provider.send("net_peerCount", []), provider.send("qbft_getValidatorsByBlockNumber", ["latest"])]) : ["0x0", []];
    const pembuat = Object.fromEntries(Object.entries(jaringan.validator ?? {}).map(([id, a]) => [a.toLowerCase(), ANGGOTA[id].nama]));
    res.send(tampil.halaman(saya, "Jaringan", tampil.infoJaringan({
      besu, blok, peer: Number(peer), kontrak: jaringan.kontrak, anggota: Object.values(anggotaPer),
      validator: validator.map((a) => ({ alamat: a, nama: pembuat[a.toLowerCase()] ?? "Tidak dikenal" })),
      terakhir: terakhir.filter(Boolean).map((b) => ({ nomor: b.number, waktu: b.timestamp, transaksi: b.transactions.length, pembuat: pembuat[b.miner.toLowerCase()] ?? "Simulasi" })),
    })));
  } catch (galat) {
    console.error(galat.shortMessage ?? galat.message);
    res.status(502).send(tampil.halaman(saya, "Jaringan", "", { salah: "Node milik pihak ini tidak menjawab. Nyalakan jaringannya, lalu muat ulang halaman ini." }));
  }
});

app.get("/klaim/baru", (req, res) => tampilForm(res));
const tampilForm = (res, salah) => res.status(salah ? 400 : 200).send(tampil.halaman(saya, "Ajukan klaim", tampil.formKlaim(denganPeran("asuransi"), denganPeran("adjuster")), { salah }));

app.post("/klaim/baru", unggah, async (req, res) => {
  const id = `0x${crypto.randomBytes(32).toString("hex")}`;
  const foto = dariUnggahan(req, J.FotoKerusakan);
  if (foto.length === 0) throw new Salah("Foto kerusakan wajib dilampirkan.");
  const { part, jasa, total } = rincianBiaya(req);
  const data = dariData(J.DataKlaim, {
    nomorKlaim: teks(req, "nomorKlaim"), plat: teks(req, "plat").toUpperCase(), kendaraan: teks(req, "kendaraan"),
    tanggal: teks(req, "tanggal"), kerusakan: teks(req, "kerusakan"), jasa, part,
  });
  await catat([data, ...foto], (d) => kirim(rantai, "ajukanKlaim", id, teks(req, "asuransi"), teks(req, "adjuster"), total, d));
  res.redirect(`/klaim/${id}?ok=1`);
});

async function tampilKlaim(res, k, opsi = {}) {
  const dokumen = dokumenKlaim(k.id).map((d) => {
    const berkas = simpan.bacaBerkas(d.hash);
    return { ...d, keadaan: simpan.periksaBerkas(d.hash), data: dataDari(d.hash), nama: berkas?.nama, gambar: Boolean(berkas && jenisBerkas(berkas.isi)?.startsWith("image/")) };
  });
  const jejak = jejakPart(k);
  const isi = tampil.rincianKlaim({
    k, dokumen, nama, jejak, peran: saya.peran, giliran: giliran(k), data: identitas(k), batas: batasTagihan(k, jejak),
    beda: await sinkron.periksaKlaim(k.id).catch(() => null), // null: blockchain tidak bisa dihubungi
    usulan: rincianSenilai(k, J.DataKlaim, k.nilai_estimasi), tambahan: rincianSenilai(k, J.EstimasiTambahan, k.nilai_tambahan),
    vendor: db.prepare("SELECT * FROM vendor WHERE status = 2 ORDER BY nama").all(),
    riwayat: db.prepare("SELECT * FROM riwayat WHERE klaim_id = ? ORDER BY urutan DESC").all(k.id),
  });
  res.send(tampil.halaman(saya, judulKlaim(k), isi, { ...opsi, kepala: false, versi: versi(k.id), klaim: k.id }));
}

app.get("/klaim/:id", async (req, res) => {
  const salah = await segarkan();
  const k = klaimSaya(req.params.id);
  if (!k) return res.status(404).send(tampil.halaman(saya, "Klaim tidak ditemukan", tampil.klaimHilang()));
  await tampilKlaim(res, k, { salah, pesan: req.query.ok && "Tersimpan dan sudah tercatat di blockchain." });
});

// Setelah kiriman ditolak, alamat di browser masih alamat aksinya. Muat ulang harus kembali ke klaimnya.
app.get("/klaim/:id/:aksi", (req, res) => res.redirect(`/klaim/${encodeURIComponent(req.params.id)}`));

const catatan = (req) => teks(req, "catatan", false);
function nomorBaris(req) {
  if (!/^\d{1,3}$/.test(req.body.baris ?? "")) throw new Salah("Part tidak dikenal.");
  return Number(req.body.baris);
}
function wajibUnggah(req, jenis, pesan) {
  const berkas = dariUnggahan(req, jenis);
  if (berkas.length === 0) throw new Salah(pesan);
  return berkas;
}

const AKSI = {
  // Adjuster
  async survei(req, k) {
    const foto = wajibUnggah(req, J.HasilSurvei, "Foto survei wajib dilampirkan.");
    await catat([dariData(J.HasilSurvei, { catatan: teks(req, "catatan") }), ...foto], (d) => kirim(rantai, "catatSurvei", k.id, d));
  },
  // Asuransi
  async spk(req, k) {
    const { part, jasa, total } = rincianBiaya(req);
    await catat([dariData(J.Spk, { nomorSpk: teks(req, "nomorSpk"), jasa, part, catatan: catatan(req) }), ...dariUnggahan(req, J.Spk)],
      (d) => kirim(rantai, "terbitkanSpk", k.id, total, part.length, d));
  },
  async "tolak-estimasi"(req, k) {
    await catat([dariData(J.Spk, { keputusan: "Estimasi ditolak", catatan: teks(req, "catatan") })], (d) => kirim(rantai, "tolakEstimasi", k.id, d));
  },
  async "putuskan-tambahan"(req, k) {
    if (!["setuju", "tolak"].includes(req.body.keputusan)) throw new Salah("Keputusan belum dipilih.");
    const setuju = req.body.keputusan === "setuju";
    const usulan = rincianSenilai(k, J.EstimasiTambahan, k.nilai_tambahan);
    if (setuju && usulan?.part.length !== k.part_tambahan) throw new Salah("Rincian tambahan belum diterima dari bengkel. Coba lagi sebentar.");
    await catat([dariData(J.Spk, { keputusan: setuju ? "Tambahan disetujui" : "Tambahan ditolak", ...(setuju ? { jasa: usulan.jasa, part: usulan.part } : {}), catatan: catatan(req) })],
      (d) => kirim(rantai, "putuskanTambahan", k.id, setuju, d));
  },
  async verifikasi(req, k) {
    const pilihan = ["Terverifikasi", "Minta revisi", "Tolak"];
    const nomor = Number(req.body.keputusan);
    if (!req.body.keputusan || !pilihan[nomor]) throw new Salah("Hasil verifikasi belum dipilih.");
    if (nomor === 0 && BigInt(k.nilai_tagihan) > batasTagihan(k, jejakPart(k))) throw new Salah("Tagihannya masih memuat part yang dibatalkan. Minta revisi dulu.");
    await catat([dariData(J.HasilVerifikasi, { keputusan: pilihan[nomor], catatan: catatan(req) }), ...dariUnggahan(req, J.HasilVerifikasi)], (d) => kirim(rantai, "verifikasi", k.id, nomor, d));
  },
  // Bengkel
  async ulang(req, k) {
    const { part, jasa, total } = rincianBiaya(req);
    await catat([dariData(J.DataKlaim, { jasa, part, catatan: catatan(req) }), ...dariUnggahan(req, J.FotoKerusakan)], (d) => kirim(rantai, "ajukanUlang", k.id, total, d));
  },
  async tambahan(req, k) {
    const { part, jasa, total } = rincianBiaya(req);
    const foto = wajibUnggah(req, J.EstimasiTambahan, "Foto kerusakan tambahan wajib dilampirkan.");
    await catat([dariData(J.EstimasiTambahan, { jasa, part, catatan: catatan(req) }), ...foto], (d) => kirim(rantai, "ajukanTambahan", k.id, total, part.length, d));
  },
  async pesan(req, k) {
    const baris = nomorBaris(req);
    const vendor = teks(req, "vendor");
    if (vendorDari(vendor)?.status !== 2) throw new Salah("Pilih vendor yang sudah aktif.");
    const rincian = jejakPart(k)[baris]?.rincian;
    if (!rincian) throw new Salah("Rincian SPK belum diterima dari asuransi. Coba lagi sebentar.");
    const kendaraan = dataJenis(k.id, J.DataKlaim).find((d) => d.kendaraan)?.kendaraan;
    // Vendor cuma melihat berkas ini: tanpa nomor polisi, nama pemilik, atau harga di SPK.
    await catat([dariData(J.PesananPart, { nomorPo: teks(req, "nomorPo"), baris, vendor, namaPart: rincian.nama, nomorPart: rincian.nomor, kendaraan })],
      (d) => kirim(rantai, "pesanPart", k.id, baris, vendor, d));
  },
  async batal(req, k) {
    const baris = nomorBaris(req);
    await catat([dariData(J.PesananPart, { keputusan: `Part ${baris + 1} dibatalkan`, catatan: teks(req, "catatan") })], (d) => kirim(rantai, "batalkanPart", k.id, baris, d));
  },
  async terima(req, k) {
    // Yang dibandingkan hash dari kode di label. Kodenya sendiri tidak ada di sistem mana pun, cuma di barangnya.
    const kode = teks(req, "kode").toUpperCase().replace(/[^A-Z0-9]/g, "");
    await kirim(rantai, "terimaPart", k.id, nomorBaris(req), sidikJari(kode));
    await sinkron.sinkron();
  },
  async pasang(req, k) {
    const baris = nomorBaris(req);
    const foto = wajibUnggah(req, J.FotoPasang, "Foto part yang sudah terpasang wajib dilampirkan.");
    await catat([dariData(J.FotoPasang, { baris, catatan: catatan(req) }), ...foto], (d) => kirim(rantai, "pasangPart", k.id, baris, d));
  },
  async produksi(req, k) {
    if (!TAHAP.includes(req.body.tahap)) throw new Salah("Pilih tahap produksinya.");
    const foto = wajibUnggah(req, J.FotoProduksi, "Foto produksi wajib dilampirkan.");
    await catat([dariData(J.FotoProduksi, { tahap: req.body.tahap, catatan: catatan(req) }), ...foto], (d) => kirim(rantai, "catatProduksi", k.id, d));
  },
  async selesai(req, k) {
    const nilai = angka(req.body.nilai);
    if (nilai > batasTagihan(k, jejakPart(k))) throw new Salah(`Tagihan maksimal ${tampil.rupiah(batasTagihan(k, jejakPart(k)))}, yaitu nilai SPK dikurangi part yang dibatalkan.`);
    const bukti = wajibUnggah(req, J.BuktiSelesai, "Invoice atau bukti selesai wajib dilampirkan.");
    await catat([dariData(J.BuktiSelesai, { nomorInvoice: teks(req, "nomorInvoice"), catatan: catatan(req) }), ...bukti], (d) => kirim(rantai, "laporkanSelesai", k.id, nilai, d));
  },
};

app.post("/klaim/:id/:aksi", unggah, async (req, res) => {
  await sinkron.sinkron();
  const k = klaimSaya(req.params.id);
  if (!k || !Object.hasOwn(AKSI, req.params.aksi)) return res.sendStatus(404);
  res.locals.klaimId = k.id;
  await AKSI[req.params.aksi](req, k);
  res.redirect(`/klaim/${k.id}?ok=1`);
});

app.get("/daftar-vendor", async (req, res) => {
  tampilVendor(res, { salah: await segarkan(), pesan: req.query.ok && "Tersimpan dan sudah tercatat di blockchain." });
});
function tampilVendor(res, opsi) {
  const vendor = db.prepare("SELECT * FROM vendor ORDER BY nama").all();
  const menunggu = db.prepare("SELECT * FROM pendaftaran WHERE alamat NOT IN (SELECT alamat FROM vendor) ORDER BY waktu").all();
  res.send(tampil.halaman(saya, "Vendor part", tampil.daftarVendor(vendor, menunggu, saya.peran), opsi));
}
app.post("/daftar-vendor", async (req, res) => {
  const alamat = teks(req, "alamat");
  if (!ethers.isAddress(alamat)) throw new Salah("Alamat vendor tidak valid.");
  if (saya.peran === "adjuster") {
    const calon = db.prepare("SELECT * FROM pendaftaran WHERE alamat = ?").get(alamat);
    if (!calon) throw new Salah("Pendaftaran vendor itu tidak ditemukan.");
    await kirim(rantai, "daftarkanVendor", alamat, calon.nama);
  } else {
    await kirim(rantai, "aktifkanVendor", alamat);
  }
  await sinkron.sinkron();
  res.redirect("/daftar-vendor?ok=1");
});

app.get("/berkas/:hash", (req, res) => {
  const dokumen = db.prepare("SELECT * FROM dokumen WHERE hash = ?").get(req.params.hash);
  const berkas = dokumen && klaimSaya(dokumen.klaim_id) && simpan.bacaBerkas(req.params.hash);
  if (!berkas) return res.sendStatus(404);
  const mime = jenisBerkas(berkas.isi);
  res.set({ "Content-Type": mime ?? "text/plain; charset=utf-8", "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(berkas.nama).replace(/['()*]/g, "_")}` }).send(berkas.isi);
});

app.get("/cek", (req, res) => res.send(tampil.halaman(saya, "Cek keaslian berkas", tampil.formCek())));
app.post("/cek", unggah, async (req, res) => {
  if (!req.files?.length) throw new Salah("Pilih berkasnya dulu.");
  const hash = sidikJari(req.files[0].buffer);
  const pemilik = await rantai.kontrak.pemilikDokumen(hash);
  res.send(tampil.halaman(saya, "Cek keaslian berkas", tampil.formCek({ hash, klaim: BigInt(pemilik) ? pemilik : null })));
});

// Express mengenali penangan galat dari empat parameternya.
app.use(async (galat, req, res, _lanjut) => {
  const pesan = galat instanceof Salah ? galat.message
    : galat instanceof multer.MulterError ? "Berkas terlalu besar atau terlalu banyak. Maksimal 10 berkas, 10 MB per berkas."
    : jelaskan(galat);
  if (!pesan) console.error(galat);
  const salah = pesan ?? "Gagal terhubung ke blockchain. Pastikan jaringannya menyala, lalu coba lagi.";
  const k = res.locals.klaimId && klaimSaya(res.locals.klaimId);
  if (k && pesan) return tampilKlaim(res.status(400), k, { salah });
  if (req.path === "/klaim/baru" && pesan) return tampilForm(res, salah);
  if (req.path === "/daftar-vendor" && pesan) return tampilVendor(res.status(400), { salah });
  res.status(pesan ? 400 : 502).send(tampil.halaman(saya, "Belum berhasil", "", { salah }));
});

setInterval(() => !sinkron.sibuk() && sinkron.sinkron().catch((g) => console.error(`[${saya.nama}] sinkron gagal: ${g.shortMessage ?? g.message}`)), 3000);
// Cuma bisa dibuka dari komputer ini sendiri. Aman untuk belajar.
app.listen(saya.port, "127.0.0.1", (galat) => {
  if (galat) {
    console.error(galat.code === "EADDRINUSE" ? `Port ${saya.port} sedang dipakai. Tutup dulu sistem yang masih menyala di terminal lain.` : galat.message);
    process.exit(1);
  }
  console.log(`${saya.nama.padEnd(11)} http://localhost:${saya.port}`);
});
