// Pelengkap untuk web keempat pihak. Tanpa berkas ini pun semua formulir tetap jalan, hanya kurang nyaman.
const buat = (jenis, isi = {}, ...anak) => {
  const e = Object.assign(document.createElement(jenis), isi);
  e.append(...anak);
  return e;
};

// ---------------------------------------------------------------- Rupiah
const angka = (teks) => teks.replace(/\D/g, "").replace(/^0+/, "");
const bertitik = (digit) => digit.replace(/\B(?=(\d{3})+$)/g, ".");
for (const input of document.querySelectorAll("[data-rupiah]")) {
  input.addEventListener("input", () => {
    // Posisi kursor dihitung dari kanan, supaya tidak meloncat waktu titiknya bertambah.
    const kanan = angka(input.value.slice(input.selectionStart)).length;
    input.value = bertitik(angka(input.value).slice(0, 15));
    let letak = input.value.length;
    for (let sisa = kanan; sisa > 0 && letak > 0; letak--) if (/\d/.test(input.value[letak - 1])) sisa--;
    input.setSelectionRange(letak, letak);
  });
}

// ------------------------------------------------- Daftar part dan totalnya
const pembaruan = [];
for (const biaya of document.querySelectorAll(".biaya")) {
  const baris = () => [...biaya.querySelectorAll(".barang:not(.judul)")];
  const batas = biaya.dataset.batas ? BigInt(biaya.dataset.batas) : null;
  const total = buat("p", { className: "total" });
  total.setAttribute("aria-live", "polite");
  const tombol = buat("button", { type: "button", className: "polos tambah", textContent: "Tambah baris part" });
  const berisi = (b) => [...b.querySelectorAll("input")].some((i) => i.value);
  const perbarui = () => {
    const jumlah = [...biaya.querySelectorAll("[data-rupiah]")].reduce((t, i) => t + BigInt(angka(i.value) || 0), 0n);
    const lewat = batas !== null && jumlah > batas;
    total.replaceChildren(`Total Rp${bertitik(String(jumlah))}`);
    if (batas !== null) total.append(buat("span", { className: lewat ? "berubah" : "redup", textContent: lewat
      ? `Melebihi estimasi bengkel, Rp${bertitik(String(batas))}` : `Estimasi bengkel Rp${bertitik(String(batas))}${jumlah < batas ? `, lebih rendah Rp${bertitik(String(batas - jumlah))}` : ""}` }));
    biaya.querySelector("[name=jasa]").setCustomValidity(lewat ? "Total SPK tidak boleh melebihi estimasi bengkel." : "");
    for (const b of baris()) b.querySelector(".hapus").hidden = !berisi(b);
  };
  const rapikan = () => {
    const terakhir = baris().findLastIndex(berisi);
    baris().forEach((b, i) => { b.hidden = i > Math.max(1, terakhir); });
    tombol.hidden = !baris().some((b) => b.hidden);
    perbarui();
  };
  for (const b of baris()) {
    const hapus = buat("button", { type: "button", className: "hapus", textContent: "Hapus" });
    hapus.addEventListener("click", () => {
      for (const i of b.querySelectorAll("input")) i.value = "";
      // Baris kosong dipindah ke belakang, supaya yang tersisa tetap berurutan.
      baris().at(-1).after(b);
      rapikan();
      (baris().find((x) => !x.hidden && !berisi(x)) ?? baris()[0]).querySelector("input").focus();
    });
    b.append(hapus);
  }
  tombol.addEventListener("click", () => {
    const berikut = baris().find((b) => b.hidden);
    berikut.hidden = false;
    berikut.querySelector("input").focus();
    tombol.hidden = !baris().some((b) => b.hidden);
  });
  biaya.querySelector(".jasa").before(tombol);
  biaya.append(total);
  biaya.addEventListener("input", perbarui);
  pembaruan.push(rapikan);
}

// ---------------------------------------------------------- Pilih berkas
// Kotak isian aslinya tetap ada tapi transparan, jadi klik, tarik berkas, dan tombol Tab tetap bekerja bawaan browser.
const ukuran = (b) => (b.size < 1048576 ? `${Math.ceil(b.size / 1024)} KB` : `${(b.size / 1048576).toFixed(1).replace(".", ",")} MB`);
for (const input of document.querySelectorAll('input[type="file"]')) {
  const label = input.closest("label");
  const banyak = input.multiple;
  const tulisan = buat("span", { className: "ajakan" });
  const kotak = buat("span", { className: "kotak" }, tulisan);
  input.before(kotak);
  kotak.append(input);
  const tempat = buat("div", { className: "pratinjau" });
  tempat.setAttribute("aria-live", "polite");
  label.after(tempat);
  let pilihan = [];
  const pasang = () => {
    const isi = new DataTransfer();
    for (const b of pilihan) isi.items.add(b);
    input.files = isi.files;
    const besar = pilihan.find((b) => b.size > 10 * 1024 * 1024);
    input.setCustomValidity(besar ? `"${besar.name}" lebih dari 10 MB.` : pilihan.length > 10 ? "Maksimal 10 berkas sekali kirim." : "");
    tulisan.replaceChildren(buat("strong", { textContent: !pilihan.length ? "Pilih berkas" : banyak ? "Tambah berkas lagi" : "Ganti berkas" }), " atau tarik ke sini");
    for (const lama of tempat.querySelectorAll("img")) URL.revokeObjectURL(lama.src);
    tempat.replaceChildren(...pilihan.map((b, i) => {
      const buang = buat("button", { type: "button", className: "hapus", textContent: "Hapus" });
      buang.setAttribute("aria-label", `Hapus ${b.name}`);
      buang.addEventListener("click", () => { pilihan.splice(i, 1); pasang(); input.focus(); });
      return buat("div", { className: "terpilih" },
        b.type.startsWith("image/") ? buat("img", { src: URL.createObjectURL(b), alt: "", width: 64, height: 48 }) : buat("span", { className: "jenis", textContent: b.name.split(".").at(-1).slice(0, 4).toUpperCase() }),
        buat("span", { className: "nama" }, b.name, buat("span", { className: "redup", textContent: ukuran(b) })), buang);
    }));
    if (input.validationMessage && pilihan.length) input.reportValidity();
  };
  input.addEventListener("change", () => {
    // Memilih dua kali berarti menambah, bukan mengganti. Berkas yang sama tidak dobel.
    const kunci = (b) => `${b.name}|${b.size}|${b.lastModified}`;
    const baru = [...input.files];
    if (baru.length) pilihan = banyak ? [...pilihan, ...baru.filter((b) => !pilihan.some((p) => kunci(p) === kunci(b)))] : baru;
    pasang();
  });
  for (const [kejadian, nyala] of [["dragenter", true], ["dragover", true], ["dragleave", false], ["drop", false]]) kotak.addEventListener(kejadian, () => kotak.classList.toggle("ditarik", nyala));
  pasang();
}

// ------------------------------------------------ Kode label dan keputusan
for (const input of document.querySelectorAll(".isian-kode")) {
  input.addEventListener("blur", () => { input.value = (input.value.toUpperCase().replace(/[^A-Z0-9]/g, "").match(/.{1,4}/g) ?? []).join("-"); });
}
for (const pilihan of document.querySelectorAll(".pilihan")) {
  const catatan = pilihan.form.elements.catatan;
  const boleh = catatan.closest("label").querySelector(".boleh");
  pilihan.addEventListener("change", () => {
    catatan.required = Boolean(pilihan.querySelector(":checked")?.hasAttribute("data-alasan"));
    boleh.textContent = catatan.required ? "(wajib, tulis alasannya)" : "(boleh kosong)";
  });
}

// ------------------------------------------------------- Lihat password
for (const input of document.querySelectorAll('input[type="password"]')) {
  const lihat = buat("button", { type: "button", className: "polos lihat", textContent: "Lihat password" });
  lihat.addEventListener("click", () => {
    const buka = input.type === "password";
    input.type = buka ? "text" : "password";
    lihat.textContent = buka ? "Sembunyikan password" : "Lihat password";
  });
  input.form.querySelector("button.utama").after(lihat);
}

// ------------------------------------------------------- Besarkan foto
const semuaFoto = [...document.querySelectorAll(".foto a:has(img)")];
if (semuaFoto.length) {
  const gambar = buat("img");
  const judul = buat("p");
  const asli = buat("a", { textContent: "Buka berkas asli", target: "_blank", rel: "noopener" });
  const tombol = (teks, kerja, kelas = "polos") => { const b = buat("button", { type: "button", className: kelas, textContent: teks }); b.addEventListener("click", kerja); return b; };
  let ke = 0;
  const tampil = (i) => {
    ke = (i + semuaFoto.length) % semuaFoto.length;
    gambar.src = asli.href = semuaFoto[ke].href;
    gambar.alt = semuaFoto[ke].querySelector("img").alt;
    judul.textContent = `${gambar.alt} (${ke + 1} dari ${semuaFoto.length})`;
  };
  const kotak = buat("dialog", { className: "besar" }, gambar, judul, buat("div", { className: "tombol" },
    ...(semuaFoto.length > 1 ? [tombol("Sebelumnya", () => tampil(ke - 1)), tombol("Berikutnya", () => tampil(ke + 1))] : []), asli, tombol("Tutup", () => kotak.close(), "utama")));
  kotak.setAttribute("aria-label", "Foto bukti");
  kotak.addEventListener("click", (e) => { if (e.target === kotak) kotak.close(); });
  kotak.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") tampil(ke - 1); if (e.key === "ArrowRight") tampil(ke + 1); });
  document.body.append(kotak);
  semuaFoto.forEach((a, i) => a.addEventListener("click", (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); tampil(i); kotak.showModal(); }));
}

// ------------------------------------------------------- Mengirim formulir
const SIMPANAN = "isian-terakhir";
const kunciForm = (form) => `${new URL(form.action).pathname}#${form.elements.baris?.value ?? ""}`;
const ditolak = document.getElementById("salah");

// Kalau kiriman ditolak, isian sebelumnya dikembalikan supaya tidak mengetik ulang dari awal.
try {
  const lama = JSON.parse(sessionStorage.getItem(SIMPANAN));
  const form = lama && ditolak && [...document.querySelectorAll("form[data-catat]")].find((f) => kunciForm(f) === lama.kunci);
  if (form) {
    const urutan = {};
    for (const [nama, nilai] of lama.isi) {
      const ke = (urutan[nama] = (urutan[nama] ?? -1) + 1);
      const calon = [...form.elements].filter((e) => e.name === nama && e.type !== "file");
      if (calon[0]?.type === "radio") calon.forEach((c) => { c.checked = c.value === nilai; });
      else if (calon[ke]) calon[ke].value = nilai;
    }
    for (let e = form.parentElement; e; e = e.parentElement) if (e.tagName === "DETAILS") e.open = true;
    if (form.querySelector('input[type="file"]')) ditolak.append(" Isian lain sudah dikembalikan, tapi berkasnya perlu dipilih lagi.");
  }
  sessionStorage.removeItem(SIMPANAN);
} catch { /* penyimpanan browser dimatikan, formulirnya tetap bisa dipakai */ }
pembaruan.forEach((f) => f());

/** Ringkasan isi formulir untuk dibaca sekali lagi sebelum dikirim. */
function ringkasan(form) {
  const nilai = form.elements.nilai?.value;
  return [
    form.querySelector(".pilihan :checked")?.closest("label").querySelector("strong").textContent,
    form.querySelector(".total")?.firstChild.textContent, nilai && `Tagihan Rp${nilai}`,
    form.dataset.tentang, form.elements.catatan?.value && `Catatan: ${form.elements.catatan.value}`,
  ].filter(Boolean);
}
function tanyakan(form, tombol) {
  const batal = buat("button", { type: "button", className: "polos", textContent: "Periksa lagi" });
  const lanjut = buat("button", { type: "button", className: "utama", textContent: tombol.textContent });
  const kotak = buat("dialog", { className: "yakin" }, buat("h2", { textContent: `${tombol.textContent}?` }),
    buat("ul", {}, ...ringkasan(form).map((t) => buat("li", { textContent: t }))), buat("p", { textContent: form.dataset.yakin }), buat("div", { className: "tombol" }, lanjut, batal));
  kotak.setAttribute("aria-label", `${tombol.textContent}?`);
  if (form.classList.contains("bahaya")) kotak.classList.add("bahaya");
  batal.addEventListener("click", () => kotak.close());
  lanjut.addEventListener("click", () => { form.dataset.sudahYakin = "1"; kotak.close(); form.requestSubmit(); });
  kotak.addEventListener("close", () => kotak.remove());
  document.body.append(kotak);
  kotak.showModal();
  batal.focus();
}

let mengirim = false;
const tunggu = buat("p", { className: "kabar", hidden: true });
tunggu.setAttribute("role", "status");
document.body.append(tunggu);
for (const form of document.querySelectorAll("form[data-catat]")) {
  const tombol = form.querySelector("button.utama");
  const tulisan = tombol.textContent;
  form.addEventListener("submit", (e) => {
    // Satu kiriman saja. Klik dobel bisa membuat catatan ganda, dan yang kedua akan ditolak.
    if (mengirim) return e.preventDefault();
    if (form.dataset.yakin && !form.dataset.sudahYakin) { e.preventDefault(); return tanyakan(form, tombol); }
    mengirim = true;
    try { sessionStorage.setItem(SIMPANAN, JSON.stringify({ kunci: kunciForm(form), isi: [...new FormData(form)].filter(([, v]) => typeof v === "string") })); } catch { /* boleh gagal */ }
    tombol.disabled = true;
    tombol.textContent = "Mencatat ke blockchain...";
    tunggu.textContent = "Sedang dicatat ke blockchain. Biasanya beberapa detik, jangan tutup halaman ini.";
    tunggu.hidden = false;
  });
  // Tombol "kembali" di browser menampilkan halaman lama apa adanya, termasuk tombol yang masih terkunci.
  addEventListener("pageshow", (e) => { if (e.persisted) { mengirim = false; tunggu.hidden = true; delete form.dataset.sudahYakin; tombol.disabled = false; tombol.textContent = tulisan; } });
}

// ------------------------------------------------ Kabar dari pihak lain
const terbukaAwal = document.querySelectorAll("details[open]").length;
/** Halaman tidak dimuat ulang sendiri selama pengguna mengisi sesuatu, melihat foto, atau membuka rincian. */
function sedangDipakai() {
  const terisi = (i) => (i.type === "file" ? i.files.length > 0 : i.type === "radio" ? i.checked : i.type !== "hidden" && i.value !== i.defaultValue);
  return Boolean(document.querySelector("dialog[open]")) || document.querySelectorAll("details[open]").length !== terbukaAwal
    || [...document.querySelectorAll("main input, main textarea")].some((i) => i === document.activeElement || terisi(i));
}
const { versi, klaim } = document.body.dataset;
if (versi !== undefined) {
  const jeda = setInterval(async () => {
    if (document.hidden || mengirim) return;
    try {
      const j = await fetch(`/perubahan${klaim ? `?klaim=${klaim}` : ""}`);
      if (!j.ok || j.redirected || (await j.json()).versi <= Number(versi)) return;
      clearInterval(jeda);
      const alamat = klaim ? `/klaim/${klaim}` : location.pathname + location.search;
      if (!sedangDipakai()) return location.replace(alamat);
      const kabar = buat("p", { className: "kabar" }, "Ada perubahan baru.", buat("a", { href: alamat, textContent: "Muat ulang" }));
      kabar.setAttribute("role", "status");
      document.body.append(kabar);
    } catch { /* server sedang mati, dicoba lagi nanti */ }
  }, 4000);
}
