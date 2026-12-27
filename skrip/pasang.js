// Memasang (deploy) kontrak dan menulis jaringan.json yang dibaca semua aplikasi.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ethers } from "ethers";
import { AKAR, ANGGOTA, bacaKontrak } from "./config.js";
import { siapkanRahasia } from "./rahasia.js";

const berkas = path.join(AKAR, "jaringan.json");
// Mode belajar menimpa jaringan.json, jadi alamat kontrak Besu punya catatan sendiri di sini.
const catatanBesu = path.join(AKAR, "jaringan-besu", "kontrak.json");
/** Ekor bytecode cuma sidik jari kode sumber, yang berubah walau yang diganti hanya komentar. Jadi tidak ikut dibandingkan. */
const inti = (kode) => kode.slice(0, -2 * (parseInt(kode.slice(-4), 16) + 2));
const tulis = (tujuan, isi) => fs.writeFileSync(tujuan, JSON.stringify(isi, null, 2));

/** Dipakai waktu simulasi berhenti, supaya web kembali membaca klaim yang tersimpan di Besu. */
export function kembaliKeBesu() {
  if (!fs.existsSync(catatanBesu)) return false;
  fs.copyFileSync(catatanBesu, berkas);
  return true;
}

export async function tungguNode(url, batas = 180_000) {
  const mulai = Date.now();
  while (Date.now() - mulai < batas) {
    try {
      const j = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }) });
      if (j.ok) return;
    } catch { /* node belum siap */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Node blockchain di ${url} tidak menjawab.`);
}

export async function pasang(mode) {
  const { anggota } = siapkanRahasia();
  const id = Object.keys(ANGGOTA);
  const rpc = Object.fromEntries(id.map((n, i) => [n, `http://127.0.0.1:${mode === "besu" ? 8545 + i : 8545}`]));
  // Alamat pembuat blok tiap node, supaya halaman Jaringan bisa menyebut namanya.
  const validator = mode === "besu" ? Object.fromEntries(id.map((n) => [n, ethers.computeAddress(anggota[n].kunciNode)])) : {};
  if (mode === "besu") console.log("Menunggu node blockchain siap. Kalau baru dinyalakan, bisa sampai satu menit...");
  await tungguNode(rpc.bengkel);
  const { abi, bytecode, deployedBytecode } = bacaKontrak();
  const provider = new ethers.JsonRpcProvider(rpc.bengkel, undefined, { cacheTimeout: -1, pollingInterval: 500 });

  // Jaringan Besu menyimpan datanya, jadi kontrak yang sudah terpasang dipakai lagi selama aturannya sama.
  if (mode === "besu") {
    const sumber = [catatanBesu, berkas].find((b) => fs.existsSync(b));
    const lama = sumber && { ...JSON.parse(fs.readFileSync(sumber, "utf8")), validator };
    if (lama?.mode === "besu") {
      const terpasang = await provider.getCode(lama.kontrak);
      if (terpasang !== "0x" && inti(terpasang) === inti(deployedBytecode)) {
        tulis(catatanBesu, lama);
        tulis(berkas, lama);
        return lama;
      }
      if (terpasang === "0x") console.log(`Kontrak lama ${lama.kontrak} tidak ada di jaringan Besu ini, jadi dipasang kontrak baru.`);
      else {
        const arsip = path.join(AKAR, "jaringan-besu", `kontrak-${lama.id}.json`);
        tulis(arsip, lama);
        console.log(`Aturan kontraknya berubah, jadi dipasang kontrak baru dan daftar klaim mulai dari kosong.\nKlaim lama tidak dihapus. Alamat kontraknya disimpan di jaringan-besu/${path.basename(arsip)}.`);
      }
    }
  }

  const dompet = Object.fromEntries(id.map((n) => [n, new ethers.Wallet(anggota[n].kunci, provider)]));
  // Di mode belajar gas tidak gratis, jadi akunnya diisi saldo mainan.
  if (mode === "belajar") for (const n of id) await provider.send("hardhat_setBalance", [dompet[n].address, "0x21e19e0c9bab2400000"]);
  const perPeran = (p) => id.filter((n) => ANGGOTA[n].peran === p).map((n) => dompet[n].address);
  const kontrak = await new ethers.ContractFactory(abi, bytecode, dompet.bengkel)
    .deploy(perPeran("bengkel"), perPeran("asuransi"), perPeran("adjuster"), mode === "besu" ? { gasPrice: 0 } : {});
  const struk = await kontrak.deploymentTransaction().wait();
  const jaringan = {
    mode, id: `${mode}-${crypto.randomBytes(4).toString("hex")}`, kontrak: struk.contractAddress, blokAwal: struk.blockNumber,
    rpc, validator, alamat: Object.fromEntries(id.map((n) => [n, dompet[n].address])),
  };
  if (mode === "besu") tulis(catatanBesu, jaringan);
  tulis(berkas, jaringan);
  return jaringan;
}
