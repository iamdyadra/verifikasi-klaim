// Mengisi data contoh lewat web, sekaligus mengecek alurnya dari ujung ke ujung.
import assert from "node:assert/strict";
import { bacaJaringan } from "../aplikasi/config.js";
import { gambar, masuk, vendor } from "./klien.js";

const { alamat } = bacaJaringan();
const [bengkel, asuransiA, asuransiB, adjuster] = await Promise.all(["bengkel", "asuransi-a", "asuransi-b", "adjuster"].map(masuk));
const lapor = (teks) => console.log(`  ok  ${teks}`);
const sukses = (r) => { assert.equal(r.kode, 302, r.galat ?? `kode ${r.kode}`); return r.lokasi.split("?")[0]; };
const acak = () => Math.random().toString(36).slice(2, 8).toUpperCase();
const biaya = (jasa, ...part) => ({ jasa, partNama: part.map((p) => p[0]), partNomor: part.map((p) => p[1]), partHarga: part.map((p) => p[2]) });
const BEMPER = ["Bemper depan", "BMP-01", "2.500.000"];
const LAMPU = ["Lampu kiri", "LMP-02", "1.500.000"];

const ajukan = (asuransi, plat, foto, rincian) => bengkel.kirim("/klaim/baru", {
  nomorKlaim: `KLM-${acak()}`, plat, kendaraan: "Avanza 2021", tanggal: "2026-12-20", kerusakan: "Bagian depan pecah",
  asuransi: alamat[asuransi], adjuster: alamat.adjuster, ...rincian,
}, [foto]);
async function sampaiSpk(klaim, asuransi, rincian) {
  sukses(await adjuster.kirim(`${klaim}/survei`, { catatan: "Kerusakan sesuai laporan" }, [gambar()]));
  sukses(await asuransi.kirim(`${klaim}/spk`, { nomorSpk: `SPK-${acak()}`, catatan: "", ...rincian }));
}
const pesan = async (klaim, baris, v) => sukses(await bengkel.kirim(`${klaim}/pesan`, { baris, nomorPo: `PO-${acak()}`, vendor: v.alamat }));
const tugas = async (v, klaim, baris) => (await v.minta("/tugas")).pesanan.find((p) => klaim.endsWith(p.klaimId) && p.baris === baris);

// ---------------------------------------------------------------- Vendor

const vendorA = vendor();
await vendorA.minta("/daftar", { nama: `Vendor Contoh ${acak()}` });
sukses(await adjuster.formulir("/daftar-vendor", { alamat: vendorA.alamat }));
assert.notEqual((await bengkel.formulir("/daftar-vendor", { alamat: vendorA.alamat })).kode, 302);
sukses(await asuransiA.formulir("/daftar-vendor", { alamat: vendorA.alamat }));
assert.equal((await vendorA.minta("/tugas")).status, 2);
lapor("vendor didaftarkan adjuster dan diaktifkan asuransi, bengkel tidak bisa melakukannya");

// ---------------------------------------------------------------- Klaim pertama

const foto = gambar();
const klaim = sukses(await ajukan("asuransi-a", "B 1234 CD", foto, biaya("1.000.000", BEMPER, LAMPU)));
lapor("bengkel mengajukan klaim ke Asuransi A");

assert.equal((await asuransiB.buka(klaim)).kode, 404);
lapor("Asuransi B tidak bisa membuka klaim milik Asuransi A");

await sampaiSpk(klaim, asuransiA, biaya("800.000", BEMPER, LAMPU));
assert.match((await bengkel.buka(klaim)).teks, /4\.800\.000/);
lapor("adjuster menyurvei, lalu Asuransi A menerbitkan SPK berisi 2 part");

await pesan(klaim, 0, vendorA);
const pesanan = await tugas(vendorA, klaim, 0);
assert.equal(pesanan.data.namaPart, "Bemper depan");
assert.doesNotMatch(JSON.stringify(pesanan), /B 1234 CD|2500000/);
lapor("vendor melihat pesanannya, tanpa nomor polisi dan harga di SPK");

const orangLain = vendor();
assert.equal((await orangLain.kirimPart(pesanan, { nomorSuratJalan: "SJ-PALSU" })).kode, 400);
lapor("konfirmasi kirim dari yang bukan vendornya ditolak");

const kiriman = await vendorA.kirimPart(pesanan, { nomorSuratJalan: "SJ-001" });
assert.equal(kiriman.kode, 200, kiriman.galat);
assert.doesNotMatch((await bengkel.buka(klaim)).teks, new RegExp(kiriman.label));
assert.equal((await bengkel.kirim(`${klaim}/terima`, { baris: 0, kode: "TEBAK-ASAL-ASALAN" })).kode, 400);
sukses(await bengkel.kirim(`${klaim}/terima`, { baris: 0, kode: kiriman.label }));
lapor("part cuma bisa diterima pakai kode di label barangnya");

const tagihan = { nilai: "4.800.000", nomorInvoice: "INV-001", catatan: "" };
assert.equal((await bengkel.kirim(`${klaim}/selesai`, tagihan, [gambar()])).kode, 400);
lapor("tagihan ditolak selama masih ada part yang belum terpasang");

sukses(await bengkel.kirim(`${klaim}/pasang`, { baris: 0, catatan: "" }, [gambar()]));
await pesan(klaim, 1, vendorA);
const lampu = await vendorA.kirimPart(await tugas(vendorA, klaim, 1), { nomorSuratJalan: "SJ-002" });
assert.equal(lampu.kode, 200, lampu.galat);
sukses(await bengkel.kirim(`${klaim}/terima`, { baris: 1, kode: lampu.label }));
sukses(await bengkel.kirim(`${klaim}/pasang`, { baris: 1, catatan: "" }, [gambar()]));
sukses(await bengkel.kirim(`${klaim}/produksi`, { tahap: "QC", catatan: "" }, [gambar()]));

assert.equal((await bengkel.kirim(`${klaim}/selesai`, { ...tagihan, nilai: "4.800.001" }, [gambar()])).kode, 400);
lapor("tagihan di atas nilai SPK ditolak");

sukses(await bengkel.kirim(`${klaim}/selesai`, tagihan, [gambar()]));
assert.match((await asuransiA.buka(klaim)).teks, /2 dari 2 terpasang/);
sukses(await asuransiA.kirim(`${klaim}/verifikasi`, { keputusan: "0", catatan: "Lengkap" }));
assert.match((await bengkel.buka(klaim)).teks, /Terverifikasi/);
lapor("asuransi melihat jejak semua part, lalu klaim terverifikasi");

// ---------------------------------------------------------------- Klaim kedua

assert.match((await ajukan("asuransi-b", "B 9999 XY", foto, biaya("500.000", BEMPER))).galat, /sudah dipakai/);
lapor("foto yang sama untuk klaim ke Asuransi B ditolak");

const kedua = sukses(await ajukan("asuransi-b", "B 9999 XY", gambar(), biaya("500.000", BEMPER)));
await sampaiSpk(kedua, asuransiB, biaya("500.000", BEMPER));
await pesan(kedua, 0, vendorA);
const dobel = await vendorA.kirimPart(await tugas(vendorA, kedua, 0), { nomorSuratJalan: "SJ-003", kode: kiriman.label });
assert.equal(dobel.kode, 400);
assert.match(dobel.galat, /sudah dipakai/);
lapor("label part yang sudah dipakai di klaim pertama ditolak di klaim kedua");

const kedua1 = await vendorA.kirimPart(await tugas(vendorA, kedua, 0), { nomorSuratJalan: "SJ-003" });
sukses(await bengkel.kirim(`${kedua}/terima`, { baris: 0, kode: kedua1.label }));
sukses(await bengkel.kirim(`${kedua}/tambahan`, { catatan: "Terlihat setelah dibongkar", ...biaya("200.000", LAMPU) }, [gambar()]));
sukses(await asuransiB.kirim(`${kedua}/putuskan-tambahan`, { keputusan: "setuju", catatan: "" }));
assert.match((await bengkel.buka(kedua)).teks, /4\.700\.000/);
assert.match((await bengkel.buka(kedua)).teks, /2\. Lampu kiri/);
lapor("kerusakan tambahan disetujui, part barunya ikut masuk daftar");

await pesan(kedua, 1, vendorA); // ditinggal menunggu vendor, dipakai npm run bandingkan
sukses(await ajukan("asuransi-a", "B 5678 EF", gambar(), biaya("750.000", ["Spion kanan", "SPN-03", "900.000"])));
lapor("satu klaim baru ditinggal untuk dicoba sendiri");
console.log("\nSemua langkah berjalan. Buka http://localhost:3001 untuk melihat hasilnya.");
