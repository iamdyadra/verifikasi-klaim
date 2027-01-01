// Mengisi klaim contoh lewat web, sekaligus mengecek alurnya dari ujung ke ujung. Semua data dan fotonya karangan.
import assert from "node:assert/strict";
import { bacaJaringan } from "../skrip/config.js";
import { kueri } from "../skrip/database.js";
import { foto, masuk, vendor } from "./klien.js";
import { kunciVendorContoh } from "../skrip/rahasia.js";

const { alamat } = bacaJaringan();
const [bengkel, asuransiA, asuransiB, adjuster] = await Promise.all(["bengkel", "asuransi-a", "asuransi-b", "adjuster"].map(masuk));
const lapor = (teks) => console.log(`  ok  ${teks}`);
const sukses = (r) => { assert.equal(r.kode, 302, r.galat ?? `kode ${r.kode}`); return r.lokasi.split("?")[0]; };
const biaya = (jasa, ...part) => ({ jasa, partNama: part.map((p) => p[0]), partNomor: part.map((p) => p[1]), partHarga: part.map((p) => p[2]) });
const hariLalu = (n) => new Date(Date.now() - n * 86_400_000).toLocaleDateString("sv", { timeZone: "Asia/Jakarta" });
const BEMPER = ["Bemper depan", "BMP-01", "2.500.000"];
const LAMPU = ["Lampu kiri", "LMP-02", "1.500.000"];
const [RUSAK, BERES] = [0xc8321e, 0x1f7a46];

let urutan = kueri("bengkel", "SELECT COUNT(*) AS jumlah FROM klaim")[0].jumlah;
/** Satu mobil dengan nomor klaim dan foto-fotonya. Nomornya ikut tertulis di foto, jadi tidak ada dua foto yang isinya sama. */
function mobil(kendaraan, plat, warna, daftarFoto) {
  const nomor = `${new Date().getFullYear()}-${String(++urutan).padStart(4, "0")}`;
  const jadi = foto(Object.values(daftarFoto).map(([judul, titik, tanda]) => ({ judul, titik, tanda, mobil: warna, keterangan: `KLM-${nomor}, ${plat}` })));
  return { nomor, kendaraan, plat, foto: Object.fromEntries(Object.keys(daftarFoto).map((n, i) => [n, jadi[i]])) };
}

const ajukan = (m, asuransi, kerusakan, berkas, rincian) => bengkel.kirim("/klaim/baru", {
  nomorKlaim: `KLM-${m.nomor}`, plat: m.plat, kendaraan: m.kendaraan, tanggal: hariLalu(3), kerusakan, asuransi: alamat[asuransi], adjuster: alamat.adjuster, ...rincian,
}, berkas);
const survei = async (klaim, m) => sukses(await adjuster.kirim(`${klaim}/survei`, { catatan: "Kerusakan sesuai laporan bengkel." }, [m.foto.survei]));
const terbitkanSpk = async (klaim, m, asuransi, rincian) => sukses(await asuransi.kirim(`${klaim}/spk`, { nomorSpk: `SPK-${m.nomor}`, catatan: "", ...rincian }));
const pesan = async (klaim, m, baris) => sukses(await bengkel.kirim(`${klaim}/pesan`, { baris, nomorPo: `PO-${m.nomor}-${baris + 1}`, vendor: vendorA.alamat }));
const tugas = async (klaim, baris) => (await vendorA.minta("/tugas")).pesanan.find((p) => klaim.endsWith(p.klaimId) && p.baris === baris);

// ---------------------------------------------------------------- Vendor

const vendorA = vendor(kunciVendorContoh());
const { status } = await vendorA.minta("/tugas"); // 0 belum terdaftar, 1 menunggu asuransi, 2 aktif
if (status === 0) {
  await vendorA.minta("/daftar", { nama: "Vendor Contoh" });
  sukses(await adjuster.formulir("/daftar-vendor", { alamat: vendorA.alamat }));
}
assert.notEqual((await bengkel.formulir("/daftar-vendor", { alamat: vendorA.alamat })).kode, 302);
if (status < 2) sukses(await asuransiA.formulir("/daftar-vendor", { alamat: vendorA.alamat }));
assert.equal((await vendorA.minta("/tugas")).status, 2);
lapor("vendor didaftarkan adjuster dan diaktifkan asuransi, bengkel tidak bisa melakukannya");

// ------------------------------------------------ Klaim pertama, sampai selesai

const avanza = mobil("Toyota Avanza 2021", "B 1234 CD", 0x2f5d8a, {
  bemper: ["Bemper depan pecah", "bemper", RUSAK], lampu: ["Lampu kiri retak", "lampu", RUSAK], survei: ["Survei bemper dan lampu", "bemper", RUSAK],
  bemperBaru: ["Bemper baru terpasang", "bemper", BERES], lampuBaru: ["Lampu baru terpasang", "lampu", BERES], qc: ["Pengecekan akhir", "lampu", BERES], selesai: ["Perbaikan selesai", "bemper", BERES],
});
const klaim = sukses(await ajukan(avanza, "asuransi-a", "Menabrak tiang parkir. Bemper depan pecah dan lampu kiri retak.", [avanza.foto.bemper, avanza.foto.lampu], biaya("1.000.000", BEMPER, LAMPU)));
lapor("bengkel mengajukan klaim ke Asuransi A");

assert.equal((await asuransiB.buka(klaim)).kode, 404);
lapor("Asuransi B tidak bisa membuka klaim milik Asuransi A");

await survei(klaim, avanza);
await terbitkanSpk(klaim, avanza, asuransiA, biaya("800.000", BEMPER, LAMPU));
assert.match((await bengkel.buka(klaim)).teks, /4\.800\.000/);
lapor("adjuster menyurvei, lalu Asuransi A menerbitkan SPK berisi 2 part");

await pesan(klaim, avanza, 0);
const pesanan = await tugas(klaim, 0);
assert.equal(pesanan.data.namaPart, "Bemper depan");
assert.doesNotMatch(JSON.stringify(pesanan), /B 1234 CD|2500000/);
lapor("vendor melihat pesanannya, tanpa nomor polisi dan harga di SPK");

assert.equal((await vendor().kirimPart(pesanan, { nomorSuratJalan: "SJ-PALSU" })).kode, 400);
lapor("konfirmasi kirim dari yang bukan vendornya ditolak");

const kiriman = await vendorA.kirimPart(pesanan, { nomorSuratJalan: `SJ-${avanza.nomor}-1` });
assert.equal(kiriman.kode, 200, kiriman.galat);
assert.doesNotMatch((await bengkel.buka(klaim)).teks, new RegExp(kiriman.label));
assert.equal((await bengkel.kirim(`${klaim}/terima`, { baris: 0, kode: "TEBAK-ASAL-ASALAN" })).kode, 400);
sukses(await bengkel.kirim(`${klaim}/terima`, { baris: 0, kode: kiriman.label }));
lapor("part hanya bisa diterima pakai kode di label barangnya");

const tagihan = { nilai: "4.800.000", nomorInvoice: `INV-${avanza.nomor}`, catatan: "" };
assert.equal((await bengkel.kirim(`${klaim}/selesai`, tagihan, [avanza.foto.selesai])).kode, 400);
lapor("tagihan ditolak selama masih ada part yang belum terpasang");

sukses(await bengkel.kirim(`${klaim}/pasang`, { baris: 0, catatan: "" }, [avanza.foto.bemperBaru]));
await pesan(klaim, avanza, 1);
const lampu = await vendorA.kirimPart(await tugas(klaim, 1), { nomorSuratJalan: `SJ-${avanza.nomor}-2` });
assert.equal(lampu.kode, 200, lampu.galat);
sukses(await bengkel.kirim(`${klaim}/terima`, { baris: 1, kode: lampu.label }));
sukses(await bengkel.kirim(`${klaim}/pasang`, { baris: 1, catatan: "" }, [avanza.foto.lampuBaru]));
sukses(await bengkel.kirim(`${klaim}/produksi`, { tahap: "QC", catatan: "Lampu menyala dan celah bemper rata." }, [avanza.foto.qc]));

assert.equal((await bengkel.kirim(`${klaim}/selesai`, { ...tagihan, nilai: "4.800.001" }, [avanza.foto.selesai])).kode, 400);
lapor("tagihan di atas nilai SPK ditolak");

sukses(await bengkel.kirim(`${klaim}/selesai`, tagihan, [avanza.foto.selesai]));
assert.match((await asuransiA.buka(klaim)).teks, /2 dari 2 terpasang/);
sukses(await asuransiA.kirim(`${klaim}/verifikasi`, { keputusan: "0", catatan: "Bukti lengkap dan cocok dengan SPK." }));
assert.match((await bengkel.buka(klaim)).teks, /Terverifikasi/);
lapor("asuransi melihat jejak semua part, lalu klaim terverifikasi");

// ------------------------------------------ Klaim kedua, berhenti di pemasangan

const brio = mobil("Honda Brio 2020", "B 8765 EF", 0x8a2f3a, {
  bemper: ["Bemper depan lepas", "bemper", RUSAK], survei: ["Survei bemper", "bemper", RUSAK], lampu: ["Lampu pecah di dalam", "lampu", RUSAK],
});
const ajukanBrio = (berkas) => ajukan(brio, "asuransi-b", "Menyenggol pagar waktu mundur dari garasi. Bemper depan lepas.", [berkas], biaya("500.000", BEMPER));
assert.match((await ajukanBrio(avanza.foto.bemper)).galat, /sudah dipakai/);
lapor("foto yang sama untuk klaim ke Asuransi B ditolak");

const kedua = sukses(await ajukanBrio(brio.foto.bemper));
await survei(kedua, brio);
await terbitkanSpk(kedua, brio, asuransiB, biaya("500.000", BEMPER));
await pesan(kedua, brio, 0);
const dobel = await vendorA.kirimPart(await tugas(kedua, 0), { nomorSuratJalan: `SJ-${brio.nomor}-1`, kode: kiriman.label });
assert.equal(dobel.kode, 400);
assert.match(dobel.galat, /sudah dipakai/);
lapor("label part yang sudah dipakai di klaim pertama ditolak di klaim kedua");

const bemperBrio = await vendorA.kirimPart(await tugas(kedua, 0), { nomorSuratJalan: `SJ-${brio.nomor}-1` });
sukses(await bengkel.kirim(`${kedua}/terima`, { baris: 0, kode: bemperBrio.label }));
sukses(await bengkel.kirim(`${kedua}/tambahan`, { catatan: "Baru terlihat setelah bemper dibongkar.", ...biaya("200.000", LAMPU) }, [brio.foto.lampu]));
sukses(await asuransiB.kirim(`${kedua}/putuskan-tambahan`, { keputusan: "setuju", catatan: "" }));
const halamanBrio = (await bengkel.buka(kedua)).teks;
assert.match(halamanBrio, /4\.700\.000/);
assert.match(halamanBrio, /2\. Lampu kiri/);
lapor("kerusakan tambahan disetujui, part barunya ikut masuk daftar");
await pesan(kedua, brio, 1); // ditinggal menunggu vendor, dipakai npm run bandingkan

// -------------------------------------- Dua klaim lagi, buat dilanjutkan sendiri

const ertiga = mobil("Suzuki Ertiga 2019", "B 2468 GH", 0x5b6670, { pintu: ["Pintu depan penyok", "pintu", RUSAK], survei: ["Survei pintu depan", "pintu", RUSAK] });
const ketiga = sukses(await ajukan(ertiga, "asuransi-a", "Terserempet motor. Pintu depan kanan penyok.", [ertiga.foto.pintu], biaya("1.250.000", ["Engsel pintu depan", "ENG-04", "450.000"])));
await survei(ketiga, ertiga);
const sigra = mobil("Daihatsu Sigra 2022", "B 1357 JK", 0x3f6b57, { spion: ["Spion kanan patah", "spion", RUSAK] });
sukses(await ajukan(sigra, "asuransi-a", "Tersenggol truk. Spion kanan patah.", [sigra.foto.spion], biaya("350.000", ["Spion kanan", "SPN-03", "900.000"])));
lapor("dua klaim ditinggal: satu menunggu SPK Asuransi A, satu menunggu survei Adjuster");

console.log(`
Semua langkah berjalan. Buka http://localhost:3000 untuk melihat hasilnya.
Mau mencoba jadi Vendor Contoh? Di portal vendor buka "Sudah pernah daftar di perangkat lain?",
lalu tempel isi rahasia/kunci-vendor-contoh.txt.`);
