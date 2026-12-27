// Meniru orang yang memakai web lewat browser. Dipakai skrip contoh dan bandingkan.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { ethers } from "ethers";
import { AKAR, ANGGOTA } from "./config.js";

const barisPassword = () => fs.readFileSync(path.join(AKAR, "rahasia/password.txt"), "utf8").trim().split("\n");

// PHP cuma menerima isian berulang kalau namanya diakhiri [].
const DAFTAR = new Set(["partNama", "partNomor", "partHarga"]);

/** Gambar PNG kecil dengan warna acak, pengganti foto kerusakan. */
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

export async function masuk(id) {
  const asal = `http://localhost:${ANGGOTA[id].port}`;
  const password = barisPassword()[Object.keys(ANGGOTA).indexOf(id)].split("password: ")[1];
  const j = await fetch(`${asal}/masuk`, { method: "POST", redirect: "manual", body: new URLSearchParams({ password }) });
  const cookie = j.headers.get("set-cookie")?.split(";")[0];
  if (!cookie) throw new Error(`Gagal masuk sebagai ${id}. Nyalakan Laragon dan blockchain-nya dulu.`);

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
      berkas.forEach((b, i) => form.append("berkas[]", new Blob([b]), `foto-${i + 1}.png`));
      return minta(jalur, { method: "POST", body: form });
    },
  };
}

/** Vendor di portal. Langkahnya sama dengan public/aset/portal.js, cuma tanpa browser. */
export function vendor() {
  const dompet = ethers.Wallet.createRandom();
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
