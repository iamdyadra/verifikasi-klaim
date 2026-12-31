// Database MySQL tiap pihak. Diurus lewat PHP, karena Node tidak punya penghubung MySQL bawaan.
import { jalankanPhp } from "./laragon.js";

function panggil(perintah, isi = null) {
  const r = jalankanPhp(["skrip/database.php", perintah], { input: JSON.stringify(isi) });
  if (r.status !== 0) throw new Error(r.stderr?.trim() || "Database tidak menjawab. Lihat data/web.log.");
  return JSON.parse(r.stdout);
}

/** Mengembalikan nama database yang baru dibuat. Kosong kalau semuanya sudah siap. */
export const siapkanDatabase = () => panggil("siapkan");
/** Menjalankan SQL memakai akun database satu pihak. */
export const kueri = (id, sql, ...isi) => panggil("kueri", { id, sql, isi });
export const ukurDatabase = (jumlah) => panggil("ukur", jumlah);
