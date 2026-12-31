// Mengganti password web tiap pihak. Jalankan npm run password, atau pilih menunya di "Mulai Sistem.bat".
import readline from "node:readline";
import { ANGGOTA } from "./config.js";
import { gantiPassword } from "./rahasia.js";

const MINIMAL = 6;
const ketikan = readline.createInterface({ input: process.stdin })[Symbol.asyncIterator]();
console.log(`\nKetik password baru untuk tiap pihak, minimal ${MINIMAL} huruf atau angka.`);
console.log("Kalau tidak mau diganti, langsung tekan Enter. Ketikannya kelihatan di layar ini.\n");
for (const [id, a] of Object.entries(ANGGOTA)) {
  for (;;) {
    process.stdout.write(`${a.nama}: `);
    const { value, done } = await ketikan.next();
    const password = (value ?? "").trim();
    if (done || password === "") { console.log("  tidak diganti"); break; }
    if (password.length < MINIMAL) { console.log(`  Terlalu pendek, minimal ${MINIMAL}.`); continue; }
    gantiPassword(id, password);
    console.log("  tersimpan");
    break;
  }
}
console.log("\nSelesai. Yang diganti langsung berlaku.");
process.exit(0);
