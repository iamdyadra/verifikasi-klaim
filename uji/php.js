// Tanda tangan dan bentuk data blockchain di web dihitung kode PHP. Di sini hasilnya dicocokkan dengan ethers.js,
// library yang umum dipakai untuk Ethereum. Tidak perlu blockchain atau Laragon menyala.
import assert from "node:assert/strict";
import { once } from "node:events";
import { Worker } from "node:worker_threads";
import { ethers } from "ethers";
import { bacaKontrak } from "../skrip/config.js";
import { jalankanPhp } from "../skrip/laragon.js";
import { sandikan } from "../skrip/rahasia.js";

const acak = (n = 32) => ethers.hexlify(ethers.randomBytes(n));
const dompet = ethers.Wallet.createRandom();
const kontrak = ethers.getAddress(acak(20));
const abi = new ethers.Interface(bacaKontrak().abi);
const chainId = 20261;
const dok = (n) => Array.from({ length: n }, (_, i) => ({ hash: acak(), jenis: i }));
const orang = () => ethers.getAddress(acak(20));

const panggilan = [
  ["ajukanKlaim", [acak(), orang(), orang(), "5000000", dok(3)]],
  ["terbitkanSpk", [acak(), "999999999999999", ["1", "2500000", "0"], dok(1)]],
  ["terbitkanSpk", [acak(), "800000", [], dok(2)]],
  ["putuskanTambahan", [acak(), true, ["900000"], dok(1)]],
  ["putuskanTambahan", [acak(), false, [], dok(1)]],
  ["daftarkanVendor", [orang(), "Vendor Contoh"]],
  ["daftarkanVendor", [orang(), "Bengkel Jaya é — nama yang lebih panjang dari 32 huruf"]],
  ["ambilPart", [acak()]],
];
const transaksi = Array.from({ length: 24 }, (_, i) => ({ nonce: [0, 1, 127, 128, 255, 256, 70_000][i % 7], hargaGas: i % 3 ? 0 : 1_875_000_000, gas: 60_000 + i, data: i % 2 ? acak(4 + i * 9) : abi.encodeFunctionData(...panggilan[i % panggilan.length]) }));
const pesan = ["", "Portal vendor /vendor/api/tugas pada 1766700000000", "huruf é dan 中文", ...Array.from({ length: 12 }, () => acak(20))];
const tandaTangan = await Promise.all(pesan.map(async (p) => [p, await dompet.signMessage(p)]));
const RUPIAH = { "4.500.000": "4500000", "Rp 1.000": "1000", 750000: "750000", "4.5": null, "1.00": null, "1,000": null, "-5": null, 0: null, "": null, "1e6": null };

// Node tiruan yang menerima transaksi, lalu putus dua kali waktu ditanya hasilnya. Dijalankan terpisah, karena skrip ini berhenti selama PHP bekerja.
const nodeTiruan = new Worker(`
  const { parentPort } = require("node:worker_threads");
  const jawab = { eth_call: "0x", eth_estimateGas: "0x5208", eth_getTransactionCount: "0x0", eth_gasPrice: "0x1", eth_sendRawTransaction: "0x" + "ab".repeat(32), eth_getTransactionReceipt: { status: "0x1" } };
  let putus = 2;
  require("node:http").createServer(async (minta, balas) => {
    const isi = JSON.parse(Buffer.concat(await minta.toArray()));
    if (isi.method === "eth_getTransactionReceipt" && putus-- > 0) return minta.socket.destroy();
    const satu = (m) => ({ jsonrpc: "2.0", id: m.id, result: jawab[m.method] });
    balas.end(JSON.stringify(Array.isArray(isi) ? isi.map(satu) : satu(isi)));
  }).listen(0, "127.0.0.1", function () { parentPort.postMessage(this.address().port); });
`, { eval: true });
const [portTiruan] = await once(nodeTiruan, "message");

const php = jalankanPhp(["uji/hitung.php"], {
  input: JSON.stringify({ rpc: `http://127.0.0.1:${portTiruan}`, simpananPassword: sandikan("rahasia bengkel é"), cobaPassword: ["rahasia bengkel é", "rahasia bengkel e", ""], alamat: dompet.address, kunci: dompet.privateKey, kontrak, chainId, panggilan, transaksi, pesan, tandaTangan: [...tandaTangan, ["x", "0x12"], ["x", `0x${"00".repeat(64)}1b`]], angka: Object.keys(RUPIAH), titik: ["1000", "0", "999", "12345678"] }),
});
await nodeTiruan.terminate();
assert.equal(php.status, 0, `PHP berhenti dengan kesalahan. Lihat data/web.log.\n${php.stderr}`);
const hasil = JSON.parse(php.stdout);
const lapor = (teks) => console.log(`  ok  ${teks}`);

panggilan.forEach(([nama, isi], i) => assert.equal(hasil.sandi[i], abi.encodeFunctionData(nama, isi), nama));
lapor(`${panggilan.length} panggilan kontrak bentuknya sama`);

for (const [i, t] of transaksi.entries()) {
  const harus = await dompet.signTransaction({ type: 0, chainId, nonce: t.nonce, gasPrice: t.hargaGas, gasLimit: t.gas, to: kontrak, value: 0, data: t.data });
  assert.equal(hasil.transaksi[i], harus, `transaksi ${i}`);
}
lapor(`${transaksi.length} tanda tangan transaksi sama persis`);

assert.deepEqual(hasil.pesan, tandaTangan.map((t) => t[1]));
assert.deepEqual(hasil.pemilik, [...pesan.map(() => dompet.address), null, null]);
lapor(`${pesan.length} tanda tangan pesan sama, pemiliknya dikenali, yang rusak ditolak`);

// Node Besu menolak pencarian lebih dari 5.000 blok, jadi harus dipotong tanpa ada blok yang terlewat.
assert.equal(hasil.rentang[0][0], 1);
assert.equal(hasil.rentang.at(-1)[1], 12_345);
hasil.rentang.forEach(([dari, sampai], i) => { assert.ok(sampai - dari < 5_000); if (i) assert.equal(dari, hasil.rentang[i - 1][1] + 1); });
lapor("pencarian di jaringan yang sudah lebih dari 5.000 blok tidak ada yang terlewat");

assert.deepEqual(hasil.angka, Object.keys(RUPIAH).map((k) => RUPIAH[k]));
assert.deepEqual(hasil.titik, ["1.000", "", "999", "12.345.678"]);
lapor("angka rupiah dibaca dan ditulis dengan benar, yang ambigu ditolak");
assert.deepEqual(hasil.password, [true, false, false]);
lapor("password pilihan sendiri dikenali, yang salah ditolak");

assert.deepEqual(hasil.fotoKecil, [{ ukuran: [264, 352], merahDiKiriAtas: true, merahDiKiriBawah: false }, null, null, null]);
lapor("foto dari HP dikecilkan dan ditegakkan, yang rusak atau raksasa dilewati");

assert.equal(hasil.kirimWaktuPutus, "tercatat");
lapor("node yang putus sebentar setelah menerima transaksi tidak dilaporkan sebagai gagal");
console.log("\nHitungan PHP cocok dengan ethers.js.");
