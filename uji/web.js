// Menguji hal yang pernah salah di web, supaya tidak terulang. Jalankan waktu sistemnya menyala.
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ethers } from "ethers";
import { AKAR, ANGGOTA, bacaJaringan, sambung } from "../skrip/config.js";
import { kueri } from "../skrip/database.js";
import { gambar, masuk, vendor } from "./klien.js";

const jaringan = bacaJaringan();
const { alamat } = jaringan;
const lapor = (teks) => console.log(`  ok  ${teks}`);
const acak = () => crypto.randomBytes(3).toString("hex").toUpperCase();
/** Judul tiap langkah di "Perjalanan klaim", dengan keadaannya: sudah, gagal, kini, atau nanti. */
const lacak = (halaman) => [...halaman.matchAll(/<li class="(sudah|gagal|kini|nanti)"[^>]*>\s*<h3>([^<]*)/g)].map((m) => `${m[1]} ${m[2]}`);
const NANTI = ["nanti SPK diterbitkan", "nanti Part datang dan dipasang", "nanti Tagihan dikirim", "nanti Terverifikasi"];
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

// Browser menyimpan berkas tampilan. Alamatnya harus ikut berubah kalau berkasnya berubah, supaya yang lama tidak terpakai terus.
for (const halaman of ["http://localhost:3000/", "http://localhost:3001/masuk", "http://localhost:3004/vendor"]) {
  const aset = [...(await (await fetch(halaman)).text()).matchAll(/(?:href|src)="\/aset\/([\w.]+)\??([^"]*)"/g)];
  assert.ok(aset.length, halaman);
  for (const [, nama, versi] of aset) assert.equal(versi, String(Math.floor(fs.statSync(path.join(AKAR, "public/aset", nama)).mtimeMs / 1000)), `${halaman} ${nama}`);
}
lapor("tampilan yang baru diubah langsung dipakai browser, tanpa Ctrl+F5");

assert.equal((await fetch("http://localhost:3001/", { redirect: "manual" })).headers.get("location"), "/masuk");
assert.equal((await fetch("http://localhost:3001/", { redirect: "manual", headers: { cookie: `sesi_3001=1.${"é".repeat(43)}` } })).status, 302);
lapor("tanpa masuk, atau dengan cookie rusak, diarahkan ke halaman masuk");

const dituju = `/klaim/0x${"ab".repeat(32)}`;
assert.equal((await fetch(`http://localhost:3001${dituju}`, { redirect: "manual" })).headers.get("location"), `/masuk?ke=${dituju}`);
assert.match(await (await fetch(`http://localhost:3001/masuk?ke=${dituju}`)).text(), new RegExp(`name="ke" value="${dituju}"`));
for (const jahat of ["//situs-lain.test", "http://situs-lain.test", "/\\situs-lain.test"]) assert.doesNotMatch(await (await fetch(`http://localhost:3001/masuk?ke=${encodeURIComponent(jahat)}`)).text(), /situs-lain/);
lapor("setelah masuk langsung ke klaim yang tadi dituju, dan tidak bisa diarahkan ke situs lain");

// -------------------------------------------------------- Berkas rahasia
// Folder project ada di dalam www Laragon, jadi harus dipastikan hanya public/ yang bisa dibuka.
for (const asal of ["http://localhost:3000", "http://localhost:3001", "http://localhost/GSS_blockchain"])
  for (const b of ["rahasia/password.txt", "rahasia/rahasia.json", "jaringan.json", "data/web.log", "web/inti/awal.php", ".htaccess", "../rahasia/password.txt", "..%2frahasia%2fpassword.txt"]) {
    const r = await fetch(`${asal}/${b}`, { redirect: "manual" }).catch(() => null);
    if (r) assert.notEqual(r.status, 200, `${asal}/${b} bisa dibuka`);
  }
lapor("rahasia, database, dan kode program tidak bisa dibuka lewat browser");

// Aturan "tiap pihak punya database sendiri" dijaga MySQL-nya, bukan hanya oleh kode web.
const awalan = jaringan.mode === "besu" ? "klaim" : "simulasi";
assert.deepEqual(kueri("bengkel", "SELECT nilai FROM penanda WHERE nama = 'jaringan'"), [{ nilai: jaringan.id }]);
for (const sql of [...["asuransi_a", "asuransi_b", "adjuster"].map((p) => `SELECT * FROM ${awalan}_${p}.klaim`), "DROP TABLE klaim"])
  assert.throws(() => kueri("bengkel", sql), /denied/, sql);
lapor("akun database bengkel tidak bisa membuka database pihak lain");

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
assert.match((await bengkel.kirim("/klaim/baru", isian({ partHarga: ["1.000.000", "7,5"] }), [gambar()])).galat, /Lampu/);
lapor("pesan salah harga menyebut nama part-nya");

const besok = new Date(Date.now() + 86_400_000).toLocaleDateString("sv", { timeZone: "Asia/Jakarta" });
for (const tanggal of [besok, "2026-02-31", "20-12-2026", "kemarin"])
  assert.match((await bengkel.kirim("/klaim/baru", isian({ tanggal }), [gambar()])).galat ?? "diterima", /[Tt]anggal kejadian/, tanggal);
lapor("tanggal kejadian yang belum terjadi atau tidak ada di kalender ditolak server");

const fotoKlaim = gambar();
const klaim = sukses(await bengkel.kirim("/klaim/baru", isian(), [{ isi: fotoKlaim, nama: `${"foto bemper é ".repeat(30)}.png` }]));
const id = klaim.split("/").at(-1);
assert.match((await bengkel.buka("/?cari=4321uj")).teks, new RegExp(id));
assert.doesNotMatch((await bengkel.buka("/?cari=tidakada")).teks, new RegExp(id));
assert.equal((await bengkel.buka(`${klaim}/survei`)).lokasi, klaim);
lapor("klaim bisa dicari, dan muat ulang setelah kiriman ditolak kembali ke klaimnya");

const asuransiLain = await masuk("asuransi-b");
assert.match((await bengkel.kirim("/cek", {}, [fotoKlaim])).teks, new RegExp(`href="${klaim}"`));
const dicekLain = (await asuransiLain.kirim("/cek", {}, [fotoKlaim])).teks;
assert.match(dicekLain, /pihak lain/);
assert.doesNotMatch(dicekLain, /href="\/klaim\/0x/);
lapor("cek berkas tidak mengarahkan ke klaim yang tidak boleh dibuka");

const pintu = (await bengkel.buka(klaim)).teks;
for (const alamatWeb of [`3002${klaim}`, `3004${klaim}`, "3003/", "3004/vendor"]) assert.match(pintu, new RegExp(`href="http://localhost:${alamatWeb}"`), alamatWeb);
lapor("Pindah pihak membuka klaim yang sama, kecuali untuk pihak yang tidak ikut");

const fotoDi = (halaman) => halaman.match(/<a href="\/berkas\/0x[0-9a-f]{64}"><img src="([^"]*)"/)[1];
assert.match(fotoDi(pintu), /^data:image\/jpeg;base64,/);
const berkasFoto = path.join(AKAR, "data", jaringan.id, "bengkel", "berkas", `0x${crypto.createHash("sha256").update(fotoKlaim).digest("hex")}`);
fs.writeFileSync(berkasFoto, gambar());
fs.utimesSync(berkasFoto, 0, 0); // file yang ditempel lewat Explorer membawa tanggal lamanya
const fotoDiganti = (await bengkel.buka(klaim)).teks;
fs.writeFileSync(berkasFoto, fotoKlaim);
assert.match(fotoDiganti, /Isi berubah/);
assert.notEqual(fotoDi(fotoDiganti), fotoDi(pintu));
const fotoPulih = (await bengkel.buka(klaim)).teks;
assert.doesNotMatch(fotoPulih, /Isi berubah/);
assert.equal(fotoDi(fotoPulih), fotoDi(pintu));
lapor("foto di halaman sudah dikecilkan, dan kalau file aslinya diganti orang langsung kelihatan");

assert.deepEqual(lacak(pintu), ["sudah Klaim diajukan", "kini Kendaraan disurvei", ...NANTI]);
const sebelum = JSON.parse((await adjuster.buka(`/perubahan?klaim=${id}`)).teks).versi;
assert.match((await adjuster.buka(klaim)).teks, /Giliran Anda[^]*Survei kendaraan/);
assert.match((await asuransi.buka(klaim)).teks, /Menunggu Adjuster/);
const surveiJadi = await adjuster.kirim(`${klaim}/survei`, { catatan: "Sesuai" }, [gambar()]);
sukses(surveiJadi);
assert.match((await adjuster.buka(surveiJadi.lokasi)).teks, /Berikutnya giliran Asuransi A\./);
assert.deepEqual(lacak((await bengkel.buka(klaim)).teks), ["sudah Klaim diajukan", "sudah Kendaraan disurvei", "kini SPK diterbitkan", ...NANTI.slice(1)]);
lapor("halaman klaim menyebut siapa yang ditunggu, apa tugasnya, dan sudah sampai mana");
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
const direvisi = (await bengkel.buka(klaim)).teks;
assert.match(direvisi, /Giliran Anda[^]*Foto kurang jelas/);
assert.deepEqual(lacak(direvisi).slice(3), ["sudah Part datang dan dipasang", "sudah Tagihan dikirim", "gagal Diminta revisi", "kini Tagihan dikirim ulang", "nanti Terverifikasi"]);
sukses(await tagihan("1.400.000"));
sukses(await asuransi.kirim(`${klaim}/verifikasi`, { keputusan: "0", catatan: "" }));
const beres = (await bengkel.buka(klaim)).teks;
assert.match(beres, /Database lokal sama dengan catatan blockchain/);
assert.equal(lacak(beres).at(-1), "sudah Terverifikasi");
lapor("setelah direvisi, klaim bisa diverifikasi dan tetap cocok dengan blockchain");

// ------------------------------------------- Estimasi ditolak dan part rusak
const ulang = sukses(await bengkel.kirim("/klaim/baru", isian({ plat: "B 2222 UJ" }), [gambar()]));
const idUlang = ulang.split("/").at(-1);
sukses(await adjuster.kirim(`${ulang}/survei`, { catatan: "Sesuai" }, [gambar()]));
assert.match((await asuransi.kirim(`${ulang}/tolak-estimasi`, { catatan: "" })).galat, /kosong/);
sukses(await asuransi.kirim(`${ulang}/tolak-estimasi`, { catatan: "Harga bemper ketinggian" }));
const ditolak = (await bengkel.buka(ulang)).teks;
assert.match(ditolak, /Giliran Anda[^]*Harga bemper ketinggian/);
assert.deepEqual(lacak(ditolak), ["sudah Klaim diajukan", "sudah Kendaraan disurvei", "gagal Estimasi ditolak", "kini Estimasi diajukan ulang", "nanti Kendaraan disurvei", ...NANTI]);
const revisi = { catatan: "Harga disesuaikan", jasa: "", partNama: "Bemper", partNomor: "B1", partHarga: "900.000" };
sukses(await bengkel.kirim(`${ulang}/ulang`, revisi));
assert.deepEqual(lacak((await adjuster.buka(ulang)).teks).slice(3, 5), ["sudah Estimasi diajukan ulang", "kini Kendaraan disurvei"]);
sukses(await adjuster.kirim(`${ulang}/survei`, { catatan: "Masih sesuai" }, [gambar()]));
sukses(await asuransi.kirim(`${ulang}/spk`, { ...revisi, nomorSpk: `SPK-${acak()}`, catatan: "" }));
lapor("estimasi yang ditolak bisa diperbaiki, dan alasannya terlihat di halaman klaim");

sukses(await bengkel.kirim(`${ulang}/pesan`, { baris: 0, nomorPo: `PO-${acak()}`, vendor: v.alamat }));
const rusak = await v.kirimPart((await v.minta("/tugas")).pesanan.find((p) => p.klaimId === idUlang), { nomorSuratJalan: `SJ-${acak()}` });
sukses(await bengkel.kirim(`${ulang}/terima`, { baris: 0, kode: rusak.label }));
assert.match((await bengkel.buka(ulang)).teks, /Barangnya rusak atau salah/);
assert.match((await bengkel.kirim(`${ulang}/batal`, { baris: 0, catatan: "Retak di ujung" })).galat, /Foto/);
sukses(await bengkel.kirim(`${ulang}/batal`, { baris: 0, catatan: "Retak di ujung" }, [gambar()]));
const dibatalkan = (await asuransi.buka(ulang)).teks;
assert.match(dibatalkan, /Retak di ujung/);
assert.match(dibatalkan, /Semua dibatalkan/);
lapor("part yang diterima tapi rusak bisa dibatalkan dengan foto, dan asuransi bisa melihat alasannya");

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

// ------------------------------------------ Database lokal diubah orang
for (const [kolom, isi] of [["nilai_disetujui", "99000000"], ["nilai_tagihan", "sembilan juta"], ["status", 99]]) {
  kueri("bengkel", `UPDATE klaim SET ${kolom} = ? WHERE id = ?`, isi, id);
  assert.match((await bengkel.buka("/")).teks, /tidak sama dengan blockchain/, kolom);
  const r = await bengkel.buka(klaim);
  assert.equal(r.kode, 200, `halaman klaim mati waktu ${kolom} dirusak`);
  assert.match(r.teks, /TIDAK cocok/, kolom);
}
for (const halaman of ["/", klaim]) assert.match((await bengkel.buka(halaman)).teks, /action="\/salin-ulang"/, halaman);
const disalin = await bengkel.formulir("/salin-ulang", {});
assert.equal(disalin.kode, 302);
const setelahDisalin = (await bengkel.buka(disalin.lokasi)).teks;
assert.match(setelahDisalin, /disalin ulang dari blockchain/);
assert.doesNotMatch(setelahDisalin, /tidak sama dengan blockchain/);
assert.match((await bengkel.buka(klaim)).teks, /Database lokal sama dengan catatan blockchain/);
lapor("data yang diubah langsung di MySQL ketahuan, lalu bisa dikembalikan dari blockchain");

assert.equal(peringatanPhp(), peringatanAwal, "Ada peringatan PHP baru di data/web.log");
lapor("tidak ada peringatan PHP selama pengujian");
console.log("\nSemua pengecekan web lolos.");
