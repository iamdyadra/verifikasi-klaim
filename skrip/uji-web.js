// Menguji hal yang pernah salah di web, supaya tidak terulang. Jalankan waktu sistemnya menyala.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ethers } from "ethers";
import { AKAR, ANGGOTA, bacaJaringan, sambung } from "./config.js";
import { gambar, masuk, vendor } from "./klien.js";

const jaringan = bacaJaringan();
const { alamat } = jaringan;
const lapor = (teks) => console.log(`  ok  ${teks}`);
const acak = () => crypto.randomBytes(3).toString("hex").toUpperCase();
const sukses = (r) => { assert.equal(r.kode, 302, r.galat ?? `kode ${r.kode}`); return r.lokasi.split("?")[0]; };
const logWeb = path.join(AKAR, "data/web.log");
const peringatanPhp = () => (fs.existsSync(logWeb) ? fs.readFileSync(logWeb, "utf8").match(/PHP (Warning|Notice|Fatal)/g)?.length ?? 0 : 0);
const peringatanAwal = peringatanPhp();
const [bengkel, asuransi, adjuster] = await Promise.all(["bengkel", "asuransi-a", "adjuster"].map(masuk));
const port = Object.values(ANGGOTA).map((a) => a.port);

// ---------------------------------------------------------------- Halaman
for (const [nama, orang] of Object.entries({ bengkel, asuransi, adjuster }))
  for (const jalur of ["/", "/daftar-vendor", "/cek", "/jaringan", "/panduan"]) assert.equal((await orang.buka(jalur)).kode, 200, `${nama} ${jalur}`);
for (const p of port) for (const b of ["web.css", "web.js"]) assert.equal((await fetch(`http://localhost:${p}/aset/${b}`)).status, 200);
const info = (await bengkel.buka("/jaringan")).teks;
if (jaringan.mode === "besu") {
  assert.match(info, /4 node, minimal 3 harus setuju/);
  assert.equal(info.match(/Ikut membuat blok/g)?.length, 4);
  assert.doesNotMatch(info, /Tidak dikenal/);
} else assert.match(info, /belum konsorsium/);
lapor(`semua menu terbuka, halaman Jaringan sesuai mode ${jaringan.mode}`);

assert.equal((await fetch("http://localhost:3001/", { redirect: "manual" })).headers.get("location"), "/masuk");
assert.equal((await fetch("http://localhost:3001/", { redirect: "manual", headers: { cookie: `sesi_3001=1.${"é".repeat(43)}` } })).status, 302);
lapor("tanpa masuk, atau dengan cookie rusak, diarahkan ke halaman masuk");

// -------------------------------------------------------- Berkas rahasia
// Folder project ada di dalam www Laragon, jadi harus dipastikan cuma public/ yang bisa dibuka.
for (const asal of ["http://localhost:3000", "http://localhost:3001", "http://localhost/GSS_blockchain"])
  for (const b of ["rahasia/password.txt", "rahasia/rahasia.json", "jaringan.json", "data/web.log", "web/awal.php", ".htaccess", "../rahasia/password.txt", "..%2frahasia%2fpassword.txt"]) {
    const r = await fetch(`${asal}/${b}`, { redirect: "manual" }).catch(() => null);
    if (r) assert.notEqual(r.status, 200, `${asal}/${b} bisa dibuka`);
  }
lapor("rahasia, database, dan kode program tidak bisa dibuka lewat browser");

const portAsing = await fetch("http://localhost:3001/masuk", { method: "POST", redirect: "manual", headers: { origin: "http://situs-lain.test" }, body: new URLSearchParams({ password: "x" }) });
assert.equal(portAsing.status, 403);
lapor("kiriman form dari situs lain ditolak");

// ------------------------------------------------------------ Isian salah
const isian = (lain = {}) => ({
  nomorKlaim: `UJI-${acak()}`, plat: "B 4321 UJ", kendaraan: "Xenia 2020", tanggal: "2026-12-20", kerusakan: "Uji",
  asuransi: alamat["asuransi-a"], adjuster: alamat.adjuster, jasa: "500.000", partNama: ["Bemper", "Lampu"], partNomor: ["B1", "L1"], partHarga: ["1.000.000", "700.000"], ...lain,
});
for (const jasa of ["4.5", "1.00", "1,000", "-5", "0"])
  assert.match((await bengkel.kirim("/klaim/baru", isian({ jasa }), [gambar()])).galat, /angka bulat/, jasa);
lapor("nilai rupiah yang ambigu seperti 4.5 ditolak, bukan dibaca 45");

const klaim = sukses(await bengkel.kirim("/klaim/baru", isian(), [gambar()]));
const id = klaim.split("/").at(-1);
assert.match((await bengkel.buka("/?cari=4321uj")).teks, new RegExp(id));
assert.doesNotMatch((await bengkel.buka("/?cari=tidakada")).teks, new RegExp(id));
assert.equal((await bengkel.buka(`${klaim}/survei`)).lokasi, klaim);
lapor("klaim bisa dicari, dan muat ulang setelah kiriman ditolak kembali ke klaimnya");

const sebelum = JSON.parse((await adjuster.buka(`/perubahan?klaim=${id}`)).teks).versi;
assert.match((await adjuster.buka(klaim)).teks, /Giliran kamu[^]*Survei kendaraan/);
assert.match((await asuransi.buka(klaim)).teks, /Menunggu Adjuster/);
const surveiJadi = await adjuster.kirim(`${klaim}/survei`, { catatan: "Sesuai" }, [gambar()]);
sukses(surveiJadi);
assert.match((await adjuster.buka(surveiJadi.lokasi)).teks, /Berikutnya giliran Asuransi A\./);
lapor("halaman klaim menyebut siapa yang ditunggu dan apa tugasnya");
assert.ok(JSON.parse((await adjuster.buka(`/perubahan?klaim=${id}`)).teks).versi > sebelum);
sukses(await asuransi.kirim(`${klaim}/spk`, { nomorSpk: `SPK-${acak()}`, catatan: "", jasa: "500.000", partNama: ["Bemper", "Lampu"], partNomor: ["B1", "L1"], partHarga: ["1.000.000", "700.000"] }));
lapor("perubahan dari langkah baru terdeteksi untuk kabar di layar");

// ------------------------------------------------------------ Surat jalan
const v = vendor();
await v.minta("/daftar", { nama: `Vendor Uji ${acak()}` });
sukses(await adjuster.formulir("/daftar-vendor", { alamat: v.alamat }));
assert.equal((await bengkel.kirim(`${klaim}/pesan`, { baris: 0, nomorPo: "PO", vendor: v.alamat })).kode, 400);
sukses(await asuransi.formulir("/daftar-vendor", { alamat: v.alamat }));
assert.match((await bengkel.kirim(`${klaim}/pesan`, { baris: 0, nomorPo: "PO", vendor: "asal" })).galat, /vendor yang sudah aktif/);
sukses(await bengkel.kirim(`${klaim}/pesan`, { baris: 0, nomorPo: `PO-${acak()}`, vendor: v.alamat }));
const pesanan = (await v.minta("/tugas")).pesanan.find((p) => p.klaimId === id);
for (const isi of [{ baris: 0, nomorSuratJalan: "SJ", part: "rusak" }, { baris: 0, nomorSuratJalan: { a: 1 } }, { baris: 1, nomorSuratJalan: "SJ" }, null]) {
  const r = await v.minta("/kirim", { klaimId: id, baris: 0, unit: ethers.sha256(ethers.randomBytes(8)), suratJalan: JSON.stringify(isi), tandaTangan: `0x${"11".repeat(64)}1b` });
  assert.match(r.galat, /surat jalan tidak sesuai/i);
}
lapor("surat jalan yang bentuknya aneh ditolak sebelum masuk blockchain");

const kiriman = await v.kirimPart(pesanan, { nomorSuratJalan: `SJ-${acak()}` });
assert.equal(kiriman.kode, 200, kiriman.galat);
sukses(await bengkel.kirim(`${klaim}/terima`, { baris: 0, kode: kiriman.label }));
sukses(await bengkel.kirim(`${klaim}/pasang`, { baris: 0, catatan: "" }, [gambar()]));

// ------------------------------------------------- Part batal dan keputusan
sukses(await bengkel.kirim(`${klaim}/batal`, { baris: 1, catatan: "Ternyata masih bagus" }));
const tagihan = (nilai) => bengkel.kirim(`${klaim}/selesai`, { nilai, nomorInvoice: "INV", catatan: "" }, [gambar()]);
assert.match((await tagihan("2.200.000")).galat, /maksimal Rp1\.500\.000/);
lapor("part yang dibatalkan tidak bisa ikut ditagih lewat web");

// Bengkel curang bisa melewati webnya dan langsung ke kontrak. Kontraknya sendiri harus menolak.
const { kontrak } = sambung("bengkel");
const langsung = (nilai) => kontrak.laporkanSelesai.staticCall(id, nilai, [{ hash: ethers.hexlify(ethers.randomBytes(32)), jenis: 8 }]);
await assert.rejects(langsung(1_500_001n), (galat) => galat.revert?.name === "NilaiTidakValid");
await langsung(1_500_000n);
lapor("part batal juga ditolak kontrak kalau bengkel melewati webnya");

sukses(await tagihan("1.500.000"));
assert.match((await asuransi.kirim(`${klaim}/verifikasi`, { keputusan: "", catatan: "" })).galat, /belum dipilih/);
lapor("keputusan verifikasi yang kosong ditolak");

assert.match((await asuransi.kirim(`${klaim}/verifikasi`, { keputusan: "1", catatan: "" })).galat, /Tulis alasannya/);
sukses(await asuransi.kirim(`${klaim}/verifikasi`, { keputusan: "1", catatan: "Foto kurang jelas" }));
assert.match((await bengkel.buka(klaim)).teks, /Foto kurang jelas/);
sukses(await tagihan("1.400.000"));
sukses(await asuransi.kirim(`${klaim}/verifikasi`, { keputusan: "0", catatan: "" }));
assert.match((await bengkel.buka(klaim)).teks, /Database lokal sama dengan catatan blockchain/);
lapor("setelah direvisi, klaim bisa diverifikasi dan tetap cocok dengan blockchain");

// ------------------------------------------ Label hilang dan klaim tanpa tagihan
const hilang = sukses(await bengkel.kirim("/klaim/baru", isian({ jasa: "", plat: "B 8765 UJ" }), [gambar()]));
const idHilang = hilang.split("/").at(-1);
sukses(await adjuster.kirim(`${hilang}/survei`, { catatan: "Sesuai" }, [gambar()]));
sukses(await asuransi.kirim(`${hilang}/spk`, { nomorSpk: `SPK-${acak()}`, catatan: "", jasa: "", partNama: ["Bemper"], partNomor: ["B1"], partHarga: ["1.000.000"] }));
sukses(await bengkel.kirim(`${hilang}/pesan`, { baris: 0, nomorPo: `PO-${acak()}`, vendor: v.alamat }));
const dikirim = await v.kirimPart((await v.minta("/tugas")).pesanan.find((p) => p.klaimId === idHilang), { nomorSuratJalan: `SJ-${acak()}` });
assert.equal(dikirim.kode, 200, dikirim.galat);
assert.match((await bengkel.buka(hilang)).teks, /Barang tidak sampai atau labelnya hilang/);
sukses(await bengkel.kirim(`${hilang}/batal`, { baris: 0, catatan: "Hilang di jalan" }));
assert.equal((await v.minta("/tugas")).pesanan.find((p) => p.klaimId === idHilang).status, 5);
assert.equal((await bengkel.kirim(`${hilang}/terima`, { baris: 0, kode: dikirim.label })).kode, 400);
lapor("part yang sudah dikirim tapi hilang bisa dibatalkan, dan labelnya tidak bisa dipakai lagi");

assert.match((await bengkel.buka(hilang)).teks, /ditutup tanpa tagihan/);
sukses(await bengkel.kirim(`${hilang}/tambahan`, { catatan: "Pengganti", partNama: "Bemper pengganti", partNomor: "B1", partHarga: "900.000", jasa: "50.000" }, [gambar()]));
sukses(await asuransi.kirim(`${hilang}/putuskan-tambahan`, { keputusan: "setuju", catatan: "" }));
assert.deepEqual((await kontrak.ambilPart(idHilang)).map((p) => p.harga), [1_000_000n, 900_000n]);
sukses(await bengkel.kirim(`${hilang}/batal`, { baris: 1, catatan: "Tidak jadi" }));
assert.match((await bengkel.kirim(`${hilang}/selesai`, { nilai: "50.001", nomorInvoice: "INV", catatan: "" }, [gambar()])).galat, /maksimal Rp50\.000/);
sukses(await bengkel.kirim(`${hilang}/selesai`, { nilai: "50.000", nomorInvoice: "INV", catatan: "" }, [gambar()]));
lapor("part pengganti lewat estimasi tambahan tercatat dengan harganya sendiri");

const kosong = sukses(await bengkel.kirim("/klaim/baru", isian({ jasa: "", plat: "B 1111 UJ" }), [gambar()]));
sukses(await adjuster.kirim(`${kosong}/survei`, { catatan: "Sesuai" }, [gambar()]));
sukses(await asuransi.kirim(`${kosong}/spk`, { nomorSpk: `SPK-${acak()}`, catatan: "", jasa: "", partNama: ["Bemper"], partNomor: ["B1"], partHarga: ["1.000.000"] }));
sukses(await bengkel.kirim(`${kosong}/batal`, { baris: 0, catatan: "Batal semua" }));
sukses(await bengkel.kirim(`${kosong}/selesai`, { nomorInvoice: "INV", catatan: "" }, [gambar()]));
sukses(await asuransi.kirim(`${kosong}/verifikasi`, { keputusan: "0", catatan: "" }));
assert.match((await bengkel.buka(kosong)).teks, /Database lokal sama dengan catatan blockchain/);
lapor("klaim yang semua partnya batal bisa ditutup tanpa tagihan");

assert.equal(peringatanPhp(), peringatanAwal, "Ada peringatan PHP baru di data/web.log");
lapor("tidak ada peringatan PHP selama pengujian");
console.log("\nSemua pengecekan web lolos.");
