// Meniru orang yang memakai web lewat browser. Dipakai skrip contoh dan bandingkan.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { ethers } from "ethers";
import { AKAR, ANGGOTA } from "../skrip/config.js";
import { jalankanPhp } from "../skrip/laragon.js";

// PHP hanya menerima isian berulang kalau namanya diakhiri [].
const DAFTAR = new Set(["partNama", "partNomor", "partHarga"]);

/** Gambar PNG kecil dengan warna acak, buat tes yang hanya perlu berkas apa saja. */
export function gambar(warna = [...crypto.randomBytes(3)]) {
  const potong = (jenis, isi) => {
    const badan = Buffer.concat([Buffer.from(jenis), isi]);
    const ujung = Buffer.alloc(8);
    ujung.writeUInt32BE(isi.length, 0);
    ujung.writeUInt32BE(zlib.crc32(badan) >>> 0, 4);
    return Buffer.concat([ujung.subarray(0, 4), badan, ujung.subarray(4)]);
  };
  const [l, t] = [320, 200];
  const kepala = Buffer.alloc(13);
  kepala.writeUInt32BE(l, 0); kepala.writeUInt32BE(t, 4); kepala.set([8, 2, 0, 0, 0], 8);
  const baris = Buffer.concat([Buffer.from([0]), Buffer.concat(Array(l).fill(Buffer.from(warna)))]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), potong("IHDR", kepala), potong("IDAT", zlib.deflateSync(Buffer.concat(Array(t).fill(baris)))), potong("IEND", Buffer.alloc(0))]);
}

/** Foto pengganti untuk klaim contoh: gambar mobil dengan bagian yang ditandai, dan tulisan "FOTO SIMULASI". */
export function foto(daftar) {
  const r = jalankanPhp(["uji/foto.php"], { input: JSON.stringify(daftar), maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0 || r.stderr) throw new Error(`Foto contoh gagal digambar. ${r.stderr}`);
  return JSON.parse(r.stdout).map((isi, i) => ({ isi: Buffer.from(isi, "base64"), nama: `${daftar[i].judul.toLowerCase().replaceAll(" ", "-")}.jpg` }));
}

/** Sesinya dibuat langsung dari kunci di folder rahasia/. Jadi password pilihan Anda tidak perlu ditulis di mana pun untuk tes. */
export function sesi(id) {
  const { kunciSesi } = JSON.parse(fs.readFileSync(path.join(AKAR, "rahasia/rahasia.json"), "utf8")).anggota[id];
  const habis = String(Math.floor(Date.now() / 1000) + 8 * 3600);
  return { nama: `sesi_${ANGGOTA[id].port}`, isi: `${habis}.${crypto.createHmac("sha256", kunciSesi).update(habis).digest("hex")}` };
}

export async function masuk(id) {
  const asal = `http://localhost:${ANGGOTA[id].port}`;
  const { nama, isi } = sesi(id);
  const cookie = `${nama}=${isi}`;
  const siap = await fetch(`${asal}/panduan`, { redirect: "manual", headers: { cookie } }).then((r) => r.status, () => 0);
  if (siap !== 200) throw new Error(`Web ${ANGGOTA[id].nama} belum siap (${siap}). Klik dua kali "Mulai Sistem.bat" dulu.`);

  const minta = async (jalur, opsi = {}) => {
    const r = await fetch(asal + jalur, { redirect: "manual", ...opsi, headers: { cookie } });
    const teks = await r.text();
    return { kode: r.status, teks, lokasi: r.headers.get("location"), galat: teks.match(/role="alert">([^<]*)/)?.[1] };
  };
  return {
    buka: (jalur) => minta(jalur),
    formulir: (jalur, isian) => minta(jalur, { method: "POST", body: new URLSearchParams(isian) }),
    kirim(jalur, isian, berkas = []) {
      const form = new FormData();
      for (const [n, v] of Object.entries(isian)) for (const satu of [v].flat()) form.append(DAFTAR.has(n) ? `${n}[]` : n, satu);
      berkas.forEach((b, i) => form.append("berkas[]", new Blob([b.isi ?? b]), b.nama ?? `foto-${i + 1}.png`));
      return minta(jalur, { method: "POST", body: form });
    },
  };
}

/** Vendor di portal. Langkahnya sama dengan public/aset/portal.js, hanya tanpa browser. */
export function vendor(kunci = ethers.hexlify(ethers.randomBytes(32))) {
  const dompet = new ethers.Wallet(kunci);
  const minta = async (jalur, isi = {}) => {
    const waktu = String(Date.now());
    const r = await fetch(`http://localhost:${ANGGOTA.adjuster.port}/vendor/api${jalur}`, {
      method: "POST", body: JSON.stringify(isi),
      headers: { "content-type": "application/json", "x-waktu": waktu, "x-tanda-tangan": await dompet.signMessage(`Portal vendor /vendor/api${jalur} pada ${waktu}`) },
    });
    return { kode: r.status, ...(await r.json()) };
  };
  return {
    alamat: dompet.address,
    kunci,
    minta,
    /** Mengembalikan kode label, yang di dunia nyata ditempel di barangnya. */
    async kirimPart({ klaimId, baris, data }, { nomorSuratJalan, kode = crypto.randomBytes(8).toString("hex").toUpperCase() }) {
      const { kontrak, chainId } = await minta("/tugas");
      const suratJalan = JSON.stringify({ baris, nomorSuratJalan, namaPart: data.namaPart, nomorPart: data.nomorPart, garam: ethers.hexlify(ethers.randomBytes(16)) });
      const unit = ethers.sha256(ethers.toUtf8Bytes(kode));
      const tandaTangan = await dompet.signTypedData({ name: "VerifikasiKlaim", version: "1", chainId, verifyingContract: kontrak }, KIRIM_PART,
        { klaimId, baris, unit, suratJalan: ethers.sha256(ethers.toUtf8Bytes(suratJalan)) });
      return { ...(await minta("/kirim", { klaimId, baris, unit, suratJalan, tandaTangan })), label: kode };
    },
  };
}
export const KIRIM_PART = { KirimPart: [["klaimId", "bytes32"], ["baris", "uint32"], ["unit", "bytes32"], ["suratJalan", "bytes32"]].map(([name, type]) => ({ name, type })) };
