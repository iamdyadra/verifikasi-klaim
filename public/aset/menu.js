// Menu "Pindah pihak" ditutup kalau pengguna mengeklik di luar atau menekan Escape.
for (const menu of document.querySelectorAll("details.pindah")) {
  document.addEventListener("click", (e) => { if (!menu.contains(e.target)) menu.open = false; });
  menu.addEventListener("keydown", (e) => { if (e.key === "Escape" && menu.open) { menu.open = false; menu.querySelector("summary").focus(); } });
}
