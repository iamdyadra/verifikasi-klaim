// Berjalan di browser vendor. Kunci privat dibuat di sini dan tidak pernah dikirim ke server.
const $ = (id) => document.getElementById(id);
const KUNCI = "kunci-vendor";
const LABEL = "label-vendor";
let dompet = null;
let info = null;

function beri(pesan, salah = false) {
  $("pesan").textContent = pesan;
  $("pesan").className = salah ? "pesan salah" : "pesan";
  $("pesan").hidden = !pesan;
}

async function minta(jalur, isi = {}) {
  const waktu = String(Date.now());
  const jawaban = await fetch(`/vendor/api${jalur}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-waktu": waktu, "x-tanda-tangan": await dompet.signMessage(`Portal vendor /vendor/api${jalur} pada ${waktu}`) },
    body: JSON.stringify(isi),
  });
  const hasil = await jawaban.json();
  if (!jawaban.ok) throw new Error(hasil.galat);
  return hasil;
}

/** 16 huruf acak (80 bit), jadi tidak bisa ditebak dari hash-nya di blockchain. */
function kodeBaru() {
  const huruf = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // tanpa I, O, 0, dan 1 supaya tidak salah baca
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => huruf[b % 32]).join("");
}
const rapikan = (kode) => kode.match(/.{4}/g).join("-");
const daftarLabel = () => JSON.parse(localStorage.getItem(LABEL) ?? "{}");

async function kirimPart(p, form) {
  const kunciLabel = `${p.klaimId}:${p.baris}`;
  // Label disimpan dulu. Kalau koneksi putus setelah tercatat di blockchain, kodenya tidak ikut hilang.
  // Kode lama dipakai lagi waktu mencoba ulang, karena kiriman pertama bisa saja sudah tercatat walau jawabannya tidak sampai.
  const kode = daftarLabel()[kunciLabel] ?? kodeBaru();
  localStorage.setItem(LABEL, JSON.stringify({ ...daftarLabel(), [kunciLabel]: kode }));

  const suratJalan = JSON.stringify({
    baris: p.baris, nomorSuratJalan: form.nomorSuratJalan.value.trim(), namaPart: p.data.namaPart, nomorPart: p.data.nomorPart,
    nomorSeri: form.nomorSeri.value.trim().toUpperCase(), garam: ethers.hexlify(ethers.randomBytes(16)),
  });
  const unit = ethers.sha256(ethers.toUtf8Bytes(kode));
  const tandaTangan = await dompet.signTypedData(
    { name: "VerifikasiKlaim", version: "1", chainId: info.chainId, verifyingContract: info.kontrak },
    { KirimPart: [{ name: "klaimId", type: "bytes32" }, { name: "baris", type: "uint32" }, { name: "unit", type: "bytes32" }, { name: "suratJalan", type: "bytes32" }] },
    { klaimId: p.klaimId, baris: p.baris, unit, suratJalan: ethers.sha256(ethers.toUtf8Bytes(suratJalan)) },
  );
  await minta("/kirim", { klaimId: p.klaimId, baris: p.baris, unit, suratJalan, tandaTangan });
  tampilLabel(p, kode);
}

function tampilLabel(p, kode) {
  const qr = qrcode(0, "M");
  qr.addData(kode);
  qr.make();
  $("qr").innerHTML = qr.createSvgTag({ scalable: true });
  $("kode").textContent = rapikan(kode);
  $("barang").textContent = `${p.data.namaPart} · ${p.data.nomorPo}`;
  $("label").showModal();
}

const buat = (jenis, isi = {}, ...anak) => {
  const e = Object.assign(document.createElement(jenis), isi);
  e.append(...anak);
  return e;
};

function kartuPesanan(p) {
  const kartu = buat("section", { className: "kartu" },
    buat("h2", { textContent: p.data.namaPart }),
    buat("p", { className: "redup", textContent: [p.data.nomorPart, p.data.kendaraan, p.data.nomorPo].filter(Boolean).join(" · ") }));
  const kode = daftarLabel()[`${p.klaimId}:${p.baris}`];
  if (p.bisaKirim) {
    const isian = (label, name, required) => buat("label", { textContent: label }, buat("input", { name, required, maxLength: 60 }));
    const tombol = buat("button", { className: "utama", textContent: "Tanda tangani dan kirim" });
    const form = buat("form", {}, isian("Nomor surat jalan", "nomorSuratJalan", true), isian("Nomor seri pabrik, kalau ada", "nomorSeri", false), tombol);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      tombol.disabled = true;
      beri("Mencatat ke blockchain...");
      try { await kirimPart(p, form); beri("Pengiriman tercatat. Tempel labelnya di barang."); } catch (galat) { beri(galat.message, true); }
      await muat();
    });
    kartu.append(form);
  } else {
    kartu.append(buat("p", { textContent: ["", "Klaimnya sedang ditahan", "Sudah dikirim", "Sudah diterima bengkel", "Sudah terpasang", "Dibatalkan bengkel"][p.status] }));
    if (kode && p.status === 2) {
      const lihat = buat("button", { type: "button", className: "polos", textContent: "Lihat label" });
      lihat.addEventListener("click", () => tampilLabel(p, kode));
      kartu.append(lihat);
    }
  }
  return kartu;
}

async function muat() {
  const simpanan = localStorage.getItem(KUNCI);
  dompet = simpanan ? new ethers.Wallet(simpanan) : null;
  $("daftar").hidden = Boolean(dompet);
  $("status").hidden = !dompet;
  if (!dompet) return;
  $("alamat").textContent = dompet.address;
  if (!info) $("keterangan").textContent = "Mengambil data usaha dan pesanan...";
  try {
    info = await minta("/tugas");
    $("siapa").textContent = info.nama ?? "";
    $("nama").textContent = info.nama ?? "Vendor";
    $("keterangan").textContent = `Status: ${info.keterangan}`;
    // Kunci ada tapi belum terdaftar, misalnya koneksi putus waktu mendaftar.
    $("daftar").hidden = info.nama !== null;
    const urut = info.pesanan.sort((a, b) => a.status - b.status);
    $("pesanan").replaceChildren(...(urut.length ? urut.map(kartuPesanan) : info.status === 2 ? [buat("p", { className: "redup", textContent: "Belum ada pesanan part." })] : []));
  } catch (galat) { beri(galat.message, true); }
}

$("daftar").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!localStorage.getItem(KUNCI)) localStorage.setItem(KUNCI, ethers.hexlify(ethers.randomBytes(32)));
  dompet = new ethers.Wallet(localStorage.getItem(KUNCI));
  try { await minta("/daftar", { nama: e.target.nama.value }); beri("Pendaftaran terkirim. Adjuster akan menghubungi."); } catch (galat) { beri(galat.message, true); }
  await muat();
});
$("pulihkan").addEventListener("click", async () => {
  try {
    const kunci = $("daftar").kunci.value.trim();
    new ethers.Wallet(kunci);
    localStorage.setItem(KUNCI, kunci);
    beri("");
    await muat();
  } catch { beri("Kunci cadangan itu tidak valid.", true); }
});
$("cadangkan").addEventListener("click", () => {
  const tautan = buat("a", { href: URL.createObjectURL(new Blob([localStorage.getItem(KUNCI)])), download: "kunci-vendor.txt" });
  tautan.click();
  beri("Simpan filenya baik-baik. Siapa pun yang memegangnya bisa menandatangani atas nama usahamu.");
});
$("muatUlang").addEventListener("click", async () => { beri(""); await muat(); });
$("cetakLabel").addEventListener("click", () => print());
$("tutup").addEventListener("click", () => $("label").close());
muat();
