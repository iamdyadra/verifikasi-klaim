// Semua HTML ada di sini. Penanda html`...` otomatis mengamankan teks dari pengguna (anti XSS).
import { J, JENIS, STATUS, STATUS_VENDOR, TAHAP } from "./config.js";
import { pendek } from "./rantai.js";

class Aman { constructor(teks) { this.teks = teks; } toString() { return this.teks; } }
const amankan = (n) =>
  n == null || n === false ? "" : n instanceof Aman ? n.teks : Array.isArray(n) ? n.map(amankan).join("")
  : String(n).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const html = (bagian, ...nilai) => new Aman(bagian.reduce((hasil, b, i) => hasil + amankan(nilai[i - 1]) + b));

export const rupiah = (n) => (!/^\d+$/.test(String(n)) || BigInt(n) === 0n ? "-" : `Rp${BigInt(n).toLocaleString("id-ID")}`);
const waktu = (detik) => new Date(detik * 1000).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });
const lencana = (s) => html`<span class="lencana s${s}">${STATUS[s]}</span>`;

const NAMA_PERAN = { bengkel: "bengkel", asuransi: "asuransi", adjuster: "adjuster", vendor: "vendor" };
const plat = (data) => html`<span class="plat">${data?.plat || "Tanpa plat"}</span>`;

/** `kepala: false` dipakai halaman yang membuat judulnya sendiri. `versi` membuat browser memberi tahu kalau ada perubahan. */
export function halaman(anggota, judul, isi, { masuk = true, pesan, salah, kepala = true, versi, klaim } = {}) {
  const menu = [["/", "Klaim"], anggota.peran === "bengkel" && ["/klaim/baru", "Ajukan klaim"], ["/daftar-vendor", "Vendor"], ["/cek", "Cek berkas"], ["/jaringan", "Jaringan"]].filter(Boolean);
  const sini = { Klaim: "/", "Ajukan klaim": "/klaim/baru", "Vendor part": "/daftar-vendor", "Cek keaslian berkas": "/cek", Jaringan: "/jaringan" }[judul];
  return html`<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${judul} · ${anggota.nama}</title><link rel="icon" href="data:,"><link rel="stylesheet" href="/aset/web.css"><script src="/aset/web.js" defer></script></head>
<body data-peran="${anggota.peran}"${versi !== undefined && html` data-versi="${versi}" data-klaim="${klaim ?? ""}"`}>
<a class="lompat" href="#isi">Langsung ke isi</a>
<header class="atas"><div><strong class="pihak">${anggota.nama}</strong>${masuk && html`<nav aria-label="Menu utama">${menu.map(([ke, nama]) => html`<a href="${ke}"${sini === ke && new Aman(' aria-current="page"')}>${nama}</a>`)}</nav><form method="post" action="/keluar"><button>Keluar</button></form>`}</div></header>
<main id="isi">${kepala && html`<h1>${judul}</h1>`}${salah && html`<p class="pesan salah" role="alert">${salah}</p>`}${pesan && !salah && html`<p class="pesan" role="status">${pesan}</p>`}${isi}</main></body></html>`.toString();
}

export const formMasuk = () => html`<form class="kartu sempit" method="post" action="/masuk">
<label>Password<input type="password" name="password" autocomplete="current-password" required autofocus></label><button class="utama">Masuk</button>
<p class="redup">Password tiap pihak ada di berkas rahasia/password.txt.</p></form>`;
export const klaimHilang = () => html`<p>Klaim ini tidak ada, atau pihak ini tidak terlibat di dalamnya.</p><p><a href="/">Kembali ke daftar klaim</a></p>`;

export const peringatanBeda = (beda) => beda.length > 0 && html`<p class="pesan salah" role="alert">${beda.length} klaim di database lokal tidak sama dengan blockchain: ${beda.map((b) => html`<a href="/klaim/${b.id}">${pendek(b.id)}</a> `)}</p>`;

const TUGAS = { 1: "Survei kendaraan", 2: "Putuskan SPK", 3: "Ajukan ulang estimasi", 4: "Kerjakan part dan perbaikan", 5: "Putuskan tambahan", 6: "Verifikasi tagihan", 7: "Lengkapi bukti" };
const nilaiKini = (k) => (k.nilai_tagihan !== "0" ? ["Tagihan", k.nilai_tagihan] : k.nilai_disetujui !== "0" ? ["Disetujui", k.nilai_disetujui] : ["Estimasi", k.nilai_estimasi]);
const barisKlaim = (k, anggota) => {
  const [jenis, nilai] = nilaiKini(k);
  return html`<li><a href="/klaim/${k.id}">${plat(k.data)}<span class="siapa"><strong>${k.data?.kendaraan ?? "Data belum diterima"}</strong><span class="redup">${[k.data?.nomorKlaim, k.namaAsuransi].filter(Boolean).join(" · ")}</span></span>
<span class="uang"><strong>${rupiah(nilai)}</strong><span class="redup">${jenis}</span></span><span class="langkah">${lencana(k.status)}<span class="redup">${k.giliran === anggota.peran ? TUGAS[k.status] : k.giliran && `Menunggu ${NAMA_PERAN[k.giliran]}`}</span></span></a></li>`;
};
export function daftarKlaim(daftar, anggota, cari, jumlah) {
  if (jumlah === 0) return html`<div class="kartu"><p>Belum ada klaim. ${anggota.peran === "bengkel" ? html`<a href="/klaim/baru">Ajukan klaim pertama</a>.` : "Klaim muncul di sini begitu bengkel mengajukannya."}</p></div>`;
  const kelompok = [
    ["Giliran kamu", daftar.filter((k) => k.giliran === anggota.peran), "Tidak ada yang perlu kamu kerjakan sekarang."],
    ["Menunggu pihak lain", daftar.filter((k) => k.giliran && k.giliran !== anggota.peran)],
    ["Selesai", daftar.filter((k) => !k.giliran)],
  ];
  return html`<form class="cari" method="get" action="/" role="search"><label>Cari nomor polisi, nomor klaim, atau kendaraan<input type="search" name="cari" value="${cari}"></label><button class="polos">Cari</button>${cari && html`<a href="/">Tampilkan semua</a>`}</form>
${cari && daftar.length === 0 ? html`<p>Tidak ada klaim yang cocok dengan "${cari}".</p>` : kelompok.map(([judul, isi, kosong]) => (isi.length > 0 || (kosong && !cari)) && html`<section class="kelompok"><h2>${judul} <span class="redup">${isi.length}</span></h2>${isi.length ? html`<ul class="klaim">${isi.map((k) => barisKlaim(k, anggota))}</ul>` : html`<p class="redup">${kosong}</p>`}</section>`)}`;
}

const TERIMA_BERKAS = "image/jpeg,image/png,image/webp,application/pdf";
const unggahan = (label, wajib) => html`<label>${label} <span class="redup">Maksimal 10 berkas, 10 MB per berkas</span><input type="file" name="berkas" multiple ${new Aman(wajib ? "required" : "")} accept="${TERIMA_BERKAS}"></label>`;
const kolomCatatan = (label = "Catatan", wajib = false) => html`<label>${label}<textarea name="catatan" rows="2" maxlength="1000" ${new Aman(wajib ? "required" : "")}></textarea></label>`;
const kolom = (label, nama, isi = "") => html`<label>${label}<input name="${nama}" required maxlength="80" value="${isi}"></label>`;

/** Biaya jasa dan daftar part. Totalnya dihitung server, jadi tidak bisa beda dengan rinciannya. */
function isianBiaya({ part = [], jasa = "" } = {}) {
  const baris = [...part, ...Array(Math.max(1, 20 - part.length)).fill({})];
  return html`<fieldset class="biaya"><legend>Part, satu baris untuk satu barang</legend>${baris.map((p, i) => html`<div class="barang">
<input name="partNama" aria-label="Nama part ${i + 1}" placeholder="Nama part" maxlength="80" value="${p.nama}"><input name="partNomor" aria-label="Nomor part ${i + 1}" placeholder="Nomor part" maxlength="60" value="${p.nomor}"><input name="partHarga" aria-label="Harga part ${i + 1}" placeholder="Harga Rp" inputmode="numeric" data-rupiah value="${angkaIsian(p.harga)}"></div>`)}
<label>Biaya jasa (Rp)<input name="jasa" inputmode="numeric" data-rupiah value="${angkaIsian(jasa)}"></label></fieldset>`;
}
const angkaIsian = (n) => rupiah(n ?? 0).replace(/^Rp|^-$/, "");

export const formKlaim = (asuransi, adjuster) => html`<form class="kartu" data-catat method="post" enctype="multipart/form-data" action="/klaim/baru">
<div class="dua">${kolom("Nomor klaim", "nomorKlaim")}${kolom("Nomor polisi kendaraan", "plat")}${kolom("Kendaraan dan tahun", "kendaraan")}<label>Tanggal kejadian<input type="date" name="tanggal" required></label>
<label>Asuransi<select name="asuransi">${asuransi.map((a) => html`<option value="${a.alamat}">${a.nama}</option>`)}</select></label>
<label>Adjuster<select name="adjuster">${adjuster.map((a) => html`<option value="${a.alamat}">${a.nama}</option>`)}</select></label></div>
<label>Kerusakan<textarea name="kerusakan" rows="3" required maxlength="1000"></textarea></label>
${isianBiaya()}${unggahan("Foto kerusakan (JPG, PNG, WEBP, atau PDF)", true)}<button class="utama">Ajukan klaim</button></form>`;

const formAksi = (id, aksi, isi, tombol, { kelas = "", yakin } = {}) => html`<form class="${kelas}" data-catat${yakin && html` data-yakin="${yakin}"`} method="post" enctype="multipart/form-data" action="/klaim/${id}/${aksi}">${isi}<button class="utama">${tombol}</button></form>`;
const kotakAksi = (id, judul, aksi, isi, tombol, opsi) => html`<section class="kartu aksi"><h2>${judul}</h2>${formAksi(id, aksi, isi, tombol, opsi)}</section>`;
/** Pilihan yang menentukan nasib klaim sengaja tidak ada yang terpilih dari awal. */
const pilihan = (judul, daftar) => html`<fieldset class="pilihan"><legend>${judul}</legend>${daftar.map(([nilai, teks]) => html`<label><input type="radio" name="keputusan" value="${nilai}" required>${teks}</label>`)}</fieldset>`;
const PERMANEN = "Keputusan ini tidak bisa diubah setelah tercatat di blockchain. Lanjutkan?";
const lipat = (judul, isi) => html`<details class="kartu"><summary>${judul}</summary>${isi}</details>`;

function aksiKlaim({ k, peran, usulan, tambahan, batas }) {
  const s = STATUS[k.status];
  const untuk = (p, status) => peran === p && s === status;
  if (untuk("adjuster", "Diajukan"))
    return kotakAksi(k.id, "Catat hasil survei", "survei", html`${kolomCatatan("Hasil pemeriksaan kendaraan", true)}${unggahan("Foto survei", true)}`, "Simpan hasil survei");
  if (untuk("asuransi", "Sudah disurvei"))
    return html`${kotakAksi(k.id, "Terbitkan SPK", "spk", html`${kolom("Nomor SPK", "nomorSpk")}${isianBiaya(usulan)}${kolomCatatan()}${unggahan("Berkas SPK, kalau ada", false)}`, "Terbitkan SPK", { yakin: PERMANEN })}
${lipat("Tolak estimasi", formAksi(k.id, "tolak-estimasi", kolomCatatan("Alasan", true), "Tolak estimasi", { yakin: PERMANEN }))}`;
  if (untuk("bengkel", "Estimasi ditolak"))
    return kotakAksi(k.id, "Ajukan ulang estimasi", "ulang", html`${isianBiaya(usulan)}${kolomCatatan()}${unggahan("Foto baru, kalau ada", false)}`, "Ajukan ulang");
  if (untuk("asuransi", "Tambahan diajukan"))
    return kotakAksi(k.id, "Putuskan estimasi tambahan", "putuskan-tambahan", html`<p>Bengkel meminta tambahan ${rupiah(k.nilai_tambahan)}${tambahan?.part.length > 0 && html`: ${tambahan.part.map((p) => p.nama).join(", ")}`}.</p>
${pilihan("Keputusan", [["setuju", "Setuju"], ["tolak", "Tolak"]])}${kolomCatatan()}`, "Kirim keputusan", { yakin: PERMANEN });
  if (peran === "bengkel" && (s === "Perlu revisi" || (s === "SPK terbit" && k.part_selesai === k.jumlah_part)))
    return html`${kotakAksi(k.id, "Lapor selesai dan tagih", "selesai", html`${kolom("Nomor invoice", "nomorInvoice")}${batas === 0n ? html`<p>Semua isi SPK dibatalkan, jadi klaim ini ditutup tanpa tagihan.</p>` : html`<label>Nilai tagihan (Rp) <span class="redup">Maksimal ${rupiah(batas)}${BigInt(k.nilai_disetujui) !== batas && ", sudah dikurangi part yang dibatalkan"}</span><input name="nilai" inputmode="numeric" data-rupiah required value="${angkaIsian(batas)}"></label>`}${kolomCatatan()}${unggahan("Invoice dan foto hasil", true)}`, "Kirim tagihan")}${s === "SPK terbit" && aksiProduksi(k)}`;
  if (untuk("bengkel", "SPK terbit")) return aksiProduksi(k);
  if (untuk("asuransi", "Menunggu verifikasi"))
    return kotakAksi(k.id, "Verifikasi tagihan", "verifikasi", html`<p>Cek jejak part dan buka foto pasangnya dulu, karena sistem tidak bisa menilai isi foto.</p>${pilihan("Hasil", [["0", "Terverifikasi, klaim sah"], ["1", "Minta revisi bukti"], ["2", "Tolak klaim"]])}${kolomCatatan()}${unggahan("Lampiran, kalau ada", false)}`, "Simpan hasil", { yakin: PERMANEN });
  return null;
}

const aksiProduksi = (k) => html`
${lipat("Tambah foto produksi", formAksi(k.id, "produksi", html`<label>Tahap<select name="tahap">${TAHAP.map((t) => html`<option>${t}</option>`)}</select></label>${kolomCatatan()}${unggahan("Foto", true)}`, "Simpan foto"))}
${lipat("Ada kerusakan tambahan? Ajukan estimasi tambahan", formAksi(k.id, "tambahan", html`${isianBiaya()}${kolomCatatan()}${unggahan("Foto kerusakan tambahan", true)}`, "Ajukan tambahan"))}`;

function aksiPart(k, p, vendor) {
  const baris = html`<input type="hidden" name="baris" value="${p.baris}">`;
  const batal = html`<details><summary>${p.status === 2 ? "Barang tidak sampai atau labelnya hilang?" : "Batalkan part ini"}</summary>${p.status === 2 && html`<p class="kecil">Batalkan part ini supaya klaimnya bisa lanjut. Kalau butuh gantinya, ajukan lewat estimasi tambahan.</p>`}${formAksi(k.id, "batal", html`${baris}${kolomCatatan("Alasan", true)}`, "Batalkan part", { yakin: "Part yang dibatalkan tidak bisa dipesan lagi dan harganya tidak bisa ditagih. Lanjutkan?" })}</details>`;
  if (p.status === 0) return html`${vendor.length === 0 ? html`<p class="kecil">Belum ada vendor aktif. Vendor mendaftar di portal adjuster, lalu diaktifkan asuransi.</p>`
    : formAksi(k.id, "pesan", html`${baris}<div class="dua">${kolom("Nomor PO", "nomorPo")}<label>Vendor<select name="vendor">${vendor.map((v) => html`<option value="${v.alamat}">${v.nama}</option>`)}</select></label></div>`, "Pesan part", { kelas: "kecil" })}${batal}`;
  if (p.status === 1) return html`<p class="redup">Menunggu vendor mengonfirmasi pengiriman.</p>${batal}`;
  if (p.status === 2) return html`${formAksi(k.id, "terima", html`${baris}<label>Kode di label barang<input name="kode" required maxlength="40" autocomplete="off" placeholder="Pindai QR atau ketik kodenya"></label>`, "Part diterima", { kelas: "kecil" })}${batal}`;
  if (p.status === 3) return formAksi(k.id, "pasang", html`${baris}${unggahan("Foto part yang sudah terpasang", true)}`, "Part terpasang", { kelas: "kecil" });
  return null;
}

const kartuPart = (k, p, peran, vendor) => html`<div class="part"><div class="baris"><h3>${p.baris + 1}. ${p.rincian?.nama ?? "Rincian belum diterima"}</h3><span>${rupiah(p.harga)}</span></div>
<div class="redup">${[p.rincian?.nomor, p.namaVendor, p.surat?.nomorSuratJalan && `Surat jalan ${p.surat.nomorSuratJalan}`, p.surat?.nomorSeri && `Seri ${p.surat.nomorSeri}`].filter(Boolean).join(" · ")}</div>
${p.status === 5 ? html`<p class="berubah">Dibatalkan, tidak boleh ditagih.</p>` : html`<ol class="jejak">${[["Disetujui", "asuransi"], ["Dipesan", "bengkel"], ["Dikirim", "tanda tangan vendor"], ["Diterima", "bengkel, label cocok"], ["Terpasang", "bengkel, ada foto"]].map(([t, siapa], i) => html`<li class="${i <= p.status ? "sudah" : ""}">${i <= p.status ? "✓ " : ""}${t}<br>${siapa}</li>`)}</ol>`}
${p.foto.map((f, i) => html`<a href="/berkas/${f.hash}">Foto pasang ${p.foto.length > 1 && i + 1}</a> `)}${peran === "bengkel" && k.status === 4 && aksiPart(k, p, vendor)}</div>`;

export const daftarVendor = (vendor, menunggu, peran) => html`
${peran === "adjuster" && html`<section class="kartu"><h2>Menunggu diperiksa</h2><p>Hubungi vendornya lewat kontak yang kamu cari sendiri, bukan dari bengkel. Minta dia membacakan kode usahanya, lalu cocokkan.</p>
${menunggu.length === 0 ? html`<p class="redup">Tidak ada pendaftaran baru. Vendor mendaftar di <a href="/vendor">portal vendor</a>.</p>` : html`<ul class="rapi">${menunggu.map((v) => barisVendor(v, "Daftarkan"))}</ul>`}</section>`}
<section class="kartu"><h2>Vendor tercatat</h2>${vendor.length === 0 ? html`<p class="redup">Belum ada vendor.</p>` : html`<ul class="rapi">${vendor.map((v) => barisVendor(v, peran === "asuransi" && v.status === 1 && "Aktifkan"))}</ul>`}</section>`;
const barisVendor = (v, tombol) => html`<li><div class="baris"><strong>${v.nama}</strong>${v.status !== undefined && html`<span class="${v.status === 2 ? "cocok" : "redup"}">${STATUS_VENDOR[v.status]}</span>`}</div><div class="kode redup">${v.alamat}</div>
${tombol && html`<form data-catat method="post" action="/daftar-vendor"><input type="hidden" name="alamat" value="${v.alamat}"><button class="utama">${tombol}</button></form>`}</li>`;

const NAMA_ISI = { nomorKlaim: "Nomor klaim", nomorSpk: "Nomor SPK", nomorPo: "Nomor PO", nomorInvoice: "Nomor invoice", nomorSuratJalan: "Surat jalan", plat: "Nomor polisi", kendaraan: "Kendaraan", tanggal: "Tanggal kejadian", kerusakan: "Kerusakan", keputusan: "Keputusan", tahap: "Tahap", namaPart: "Part", nomorPart: "Nomor part", nomorSeri: "Nomor seri", jasa: "Jasa", catatan: "Catatan" };
const isiData = (data) => html`<dl>${Object.keys(NAMA_ISI).filter((n) => data[n]).map((n) => html`<dt>${NAMA_ISI[n]}</dt><dd>${n === "jasa" ? rupiah(data[n]) : data[n]}</dd>`)}${Array.isArray(data.part) && data.part.map((p) => html`<dt>Part</dt><dd>${p.nama} ${p.nomor && `(${p.nomor})`} ${rupiah(p.harga)}</dd>`)}</dl>`;

const TAHAPAN = ["Estimasi", "Survei", "SPK", "Part dan perbaikan", "Tagihan", "Verifikasi"];
function langkah(k) {
  const di = k.status === 4 && k.part_selesai === k.jumlah_part ? 4 : [0, 1, 2, 0, 3, 3, 5, 4, 6, 5][k.status];
  return html`<ol class="tahapan">${TAHAPAN.map((t, i) => html`<li class="${i < di ? "sudah" : i === di ? "kini" : ""}"${i === di && new Aman(' aria-current="step"')}>${t}</li>`)}</ol>`;
}

/** Berkas yang dicatat dalam satu langkah ditampilkan sebagai satu bukti. */
function kelompokBukti(dokumen) {
  const hasil = new Map();
  for (const d of dokumen) {
    const kunci = [d.jenis, d.waktu, d.oleh].join();
    hasil.set(kunci, [...(hasil.get(kunci) ?? []), d]);
  }
  return [...hasil.values()];
}
const KEADAAN = { cocok: ["cocok", "Asli"], BERUBAH: ["berubah", "Isi berubah"], "belum ada": ["redup", "Belum diterima"] };
function kartuBukti(isi, nama) {
  const [d] = isi;
  const buruk = ["BERUBAH", "belum ada"].find((s) => isi.some((x) => x.keadaan === s)) ?? "cocok";
  return html`<li><div class="baris"><strong>${JENIS[d.jenis]}</strong><span class="${KEADAAN[buruk][0]}">${KEADAAN[buruk][1]}</span></div><div class="redup">${d.jenis === J.SuratJalan ? "Ditandatangani vendor, diteruskan" : "Oleh"} ${nama(d.oleh)}, ${waktu(d.waktu)}</div>
${isi.filter((x) => x.data).map((x) => isiData(x.data))}<div class="foto">${isi.filter((x) => !x.data && x.nama).map((x) => x.gambar
    ? html`<a href="/berkas/${x.hash}"><img src="/berkas/${x.hash}" alt="${JENIS[d.jenis]}: ${x.nama}" width="132" height="99" loading="lazy">${x.keadaan === "BERUBAH" && html`<span class="berubah">Berubah</span>`}</a>`
    : html`<a class="berkas" href="/berkas/${x.hash}">${x.nama}</a>`)}</div>
<details class="hash"><summary>Sidik jari berkas</summary>${isi.map((x) => html`<div class="kode">${x.hash}</div>`)}</details></li>`;
}

export function rincianKlaim({ k, dokumen, riwayat, beda, nama, jejak, peran, vendor, usulan, tambahan, giliran, data, batas }) {
  const aktif = jejak.filter((p) => p.status !== 5);
  const terpasang = aktif.filter((p) => p.status === 4).length;
  const jenisAlasan = { 3: J.Spk, 7: J.HasilVerifikasi, 9: J.HasilVerifikasi }[k.status];
  const alasan = jenisAlasan !== undefined && dokumen.findLast((d) => d.jenis === jenisAlasan && d.data)?.data.catatan;
  return html`
<div class="kepala">${plat(data)}<div><h1>${data?.kendaraan ?? "Data klaim belum diterima"}</h1><p class="redup">${data?.nomorKlaim ?? pendek(k.id)}${data?.tanggal && ` · kejadian ${data.tanggal}`}</p></div>${lencana(k.status)}</div>
${langkah(k)}
${alasan && html`<p class="pesan perhatian"><strong>Catatan asuransi:</strong> ${alasan}</p>`}
<div class="kolom"><div>
${giliran && giliran !== peran && html`<p class="tunggu">Sekarang menunggu <strong>${NAMA_PERAN[giliran]}</strong>. Belum ada yang perlu kamu lakukan.</p>`}
${peran === "bengkel" && k.status === 4 && giliran === "bengkel" && k.part_selesai < k.jumlah_part && html`<p class="tunggu"><strong>Giliran kamu.</strong> Selesaikan tiap part di bawah. Tagihan baru bisa dikirim setelah semuanya terpasang atau dibatalkan.</p>`}
${k.status !== 4 && aksiKlaim({ k, peran, usulan, tambahan, batas })}
${jejak.length > 0 && html`<section class="kartu"><div class="baris"><h2>Jejak part</h2><span class="${terpasang === aktif.length ? "cocok" : "redup"}">${aktif.length === 0 ? "Semua dibatalkan" : `${terpasang} dari ${aktif.length} terpasang`}</span></div>${jejak.map((p) => kartuPart(k, p, peran, vendor))}</section>`}
${k.status === 4 && aksiKlaim({ k, peran, usulan, tambahan, batas })}
<section class="kartu"><h2>Bukti</h2><ul class="rapi">${kelompokBukti(dokumen).map((isi) => kartuBukti(isi, nama))}</ul></section>
</div><aside>
<section class="kartu"><h2>Nilai</h2><dl class="nilai"><dt>Estimasi</dt><dd>${rupiah(k.nilai_estimasi)}</dd><dt>Disetujui</dt><dd>${rupiah(k.nilai_disetujui)}</dd>${BigInt(k.nilai_dibatalkan) > 0n && html`<dt>Part dibatalkan</dt><dd>-${rupiah(k.nilai_dibatalkan)}</dd>`}<dt>Tagihan</dt><dd>${rupiah(k.nilai_tagihan)}</dd></dl></section>
<section class="kartu"><h2>Pihak</h2><dl><dt>Bengkel</dt><dd>${nama(k.bengkel)}</dd><dt>Asuransi</dt><dd>${nama(k.asuransi)}</dd><dt>Adjuster</dt><dd>${nama(k.adjuster)}</dd></dl></section>
<section class="kartu"><h2>Cocok dengan blockchain?</h2>${beda === null ? html`<p class="berubah">Belum bisa dicek, blockchain tidak menjawab.</p>` : beda.length === 0 ? html`<p class="cocok">Ya. Database lokal sama dengan catatan blockchain.</p>`
  : html`<p class="berubah">TIDAK cocok. Database lokal sudah diubah.</p><ul class="rapi">${beda.map((b) => html`<li>${b.nama}: lokal ${b.lokal}, blockchain ${b.rantai}</li>`)}</ul>`}</section>
${lipat("Riwayat di blockchain", html`<ul class="rapi">${riwayat.map((r) => html`<li>${r.isi}<div class="redup">${nama(r.oleh)}, ${waktu(r.waktu)} · blok ${r.blok} · <span class="kode">${pendek(r.tx)}</span></div></li>`)}</ul>`)}
</aside></div>`;
}

/** Bukti bahwa jaringannya dijalankan bersama: siapa anggotanya, siapa yang membuat blok. */
export const infoJaringan = ({ besu, blok, peer, kontrak, anggota, validator, terakhir }) => html`
${besu ? html`<p class="pengantar">Ini blockchain <strong>konsorsium</strong>: hanya anggota yang terdaftar boleh ikut, dan blok dibuat bergantian oleh semua anggota. Tidak ada satu pihak yang memegang kendali sendiri.</p>`
  : html`<p class="pesan perhatian">Ini mode simulasi. Blockchain-nya cuma satu node di memori, jadi belum konsorsium. Jalankan mode Besu untuk jaringan 4 node.</p>`}
<section class="kartu"><h2>Keadaan node milik pihak ini</h2><dl><dt>Blok terakhir</dt><dd>${blok.toLocaleString("id-ID")}</dd>${besu && html`<dt>Terhubung ke</dt><dd>${peer} node lain</dd><dt>Pembuat blok</dt><dd>${validator.length} node, minimal ${Math.ceil(validator.length * 2 / 3)} harus setuju</dd>`}<dt>Alamat kontrak</dt><dd class="kode">${kontrak}</dd></dl></section>
<section class="kartu"><h2>Anggota</h2><ul class="rapi">${anggota.map((a) => html`<li><div class="baris"><strong>${a.nama}</strong>${besu && html`<span class="${validator.some((v) => v.nama === a.nama) ? "cocok" : "berubah"}">${validator.some((v) => v.nama === a.nama) ? "Ikut membuat blok" : "Tidak ikut membuat blok"}</span>`}</div><div class="kode redup">${a.alamat}</div></li>`)}</ul></section>
<section class="kartu"><h2>${terakhir.length} blok terakhir</h2><div class="gulir"><table><thead><tr><th>Blok</th><th>Dibuat oleh</th><th>Transaksi</th><th>Waktu</th></tr></thead><tbody>${terakhir.map((b) => html`<tr><td>${b.nomor}</td><td>${b.pembuat}</td><td>${b.transaksi}</td><td>${waktu(b.waktu)}</td></tr>`)}</tbody></table></div></section>
${besu && html`<p class="redup">Untuk purwarupa ini keempat node masih berjalan di satu komputer. Di pemakaian sebenarnya, tiap anggota menjalankan node di komputernya sendiri.</p>`}`;

export const formCek = (hasil) => html`<form class="kartu" method="post" enctype="multipart/form-data" action="/cek"><p>Pilih berkas, lalu sidik jarinya dibandingkan dengan catatan blockchain.</p>
<label>Berkas<input type="file" name="berkas" required></label><button class="utama">Cek berkas</button></form>
${hasil && html`<section class="kartu"><h2>${hasil.klaim ? html`<span class="cocok">Tercatat di blockchain</span>` : html`<span class="berubah">Tidak tercatat</span>`}</h2>
<p>${hasil.klaim ? html`Berkas ini sama persis dengan bukti di <a href="/klaim/${hasil.klaim}">klaim ini</a>.` : "Isinya pernah diubah, atau memang belum pernah dicatat."}</p><p class="kode redup">SHA-256 ${hasil.hash}</p></section>`}`;
