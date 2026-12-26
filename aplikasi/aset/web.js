// Pelengkap untuk web keempat pihak. Tanpa berkas ini pun semua formulir tetap jalan, cuma kurang nyaman.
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
  const baris = [...biaya.querySelectorAll(".barang")];
  const total = buat("p", { className: "total" });
  total.setAttribute("aria-live", "polite");
  const tombol = buat("button", { type: "button", className: "polos tambah", textContent: "Tambah baris part" });
  const berisi = (b) => [...b.querySelectorAll("input")].some((i) => i.value);
  const perbarui = () => {
    const jumlah = [...biaya.querySelectorAll("[data-rupiah]")].reduce((t, i) => t + BigInt(angka(i.value) || 0), 0n);
    total.textContent = `Total Rp${bertitik(String(jumlah))}`;
  };
  const rapikan = () => {
    const terakhir = baris.findLastIndex(berisi);
    baris.forEach((b, i) => { b.hidden = i > Math.max(1, terakhir); });
    tombol.hidden = !baris.some((b) => b.hidden);
    perbarui();
  };
  tombol.addEventListener("click", () => {
    const berikut = baris.find((b) => b.hidden);
    berikut.hidden = false;
    berikut.querySelector("input").focus();
    tombol.hidden = !baris.some((b) => b.hidden);
  });
  baris.at(-1).after(tombol);
  biaya.append(total);
  biaya.addEventListener("input", perbarui);
  pembaruan.push(rapikan);
}

// ------------------------------------------------------ Pratinjau berkas
for (const input of document.querySelectorAll('input[type="file"]')) {
  const tempat = buat("div", { className: "pratinjau" });
  tempat.setAttribute("aria-live", "polite");
  input.closest("label").after(tempat);
  input.addEventListener("change", () => {
    const berkas = [...input.files];
    const besar = berkas.find((b) => b.size > 10 * 1024 * 1024);
    input.setCustomValidity(besar ? `"${besar.name}" lebih dari 10 MB.` : berkas.length > 10 ? "Maksimal 10 berkas sekali kirim." : "");
    for (const lama of tempat.querySelectorAll("img")) URL.revokeObjectURL(lama.src);
    tempat.replaceChildren(...berkas.slice(0, 10).map((b) => (b.type.startsWith("image/")
      ? buat("img", { src: URL.createObjectURL(b), alt: b.name, title: b.name, width: 88, height: 66 }) : buat("span", { textContent: b.name }))));
    if (input.validationMessage) input.reportValidity();
  });
}

// ------------------------------------------------------- Mengirim formulir
const SIMPANAN = "isian-terakhir";
const kunciForm = (form) => `${new URL(form.action).pathname}#${form.elements.baris?.value ?? ""}`;
const ditolak = document.querySelector('[role="alert"]');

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

let mengirim = false;
for (const form of document.querySelectorAll("form[data-catat]")) {
  const tombol = form.querySelector("button.utama");
  const tulisan = tombol.textContent;
  form.addEventListener("submit", (e) => {
    // Satu kiriman saja. Klik dobel bisa membuat catatan ganda, dan yang kedua akan ditolak.
    if (mengirim || (form.dataset.yakin && !confirm(form.dataset.yakin))) return e.preventDefault();
    mengirim = true;
    try { sessionStorage.setItem(SIMPANAN, JSON.stringify({ kunci: kunciForm(form), isi: [...new FormData(form)].filter(([, v]) => typeof v === "string") })); } catch { /* boleh gagal */ }
    tombol.disabled = true;
    tombol.textContent = "Mencatat ke blockchain...";
  });
  // Tombol "kembali" di browser menampilkan halaman lama apa adanya, termasuk tombol yang masih terkunci.
  addEventListener("pageshow", (e) => { if (e.persisted) { mengirim = false; tombol.disabled = false; tombol.textContent = tulisan; } });
}

// ------------------------------------------------ Kabar dari pihak lain
const { versi, klaim } = document.body.dataset;
if (versi !== undefined) {
  const jeda = setInterval(async () => {
    if (document.hidden || mengirim) return;
    try {
      const j = await fetch(`/perubahan${klaim ? `?klaim=${klaim}` : ""}`);
      if (!j.ok || j.redirected || (await j.json()).versi <= Number(versi)) return;
      clearInterval(jeda);
      const kabar = buat("p", { className: "kabar" }, "Ada perubahan baru.", buat("a", { href: klaim ? `/klaim/${klaim}` : "/", textContent: "Muat ulang" }));
      kabar.setAttribute("role", "status");
      document.body.append(kabar);
    } catch { /* server sedang mati, dicoba lagi nanti */ }
  }, 4000);
}
