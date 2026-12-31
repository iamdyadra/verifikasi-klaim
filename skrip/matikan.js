// Mematikan semua yang dinyalakan "Mulai Sistem.bat". Klaim di Besu dan di database tetap tersimpan.
import { matikanSemua } from "./layanan.js";

try {
  await matikanSemua();
} catch (galat) {
  console.error(galat.message);
  process.exitCode = 1;
}
