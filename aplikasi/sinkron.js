// Menyalin catatan blockchain ke database lokal, dan mengambil berkas dari pihak lain.
import { ethers } from "ethers";
import { ANGGOTA, STATUS, STATUS_PART, JENIS } from "./config.js";
import { sidikJari } from "./penyimpanan.js";

/** Siapa boleh membuka berkas klaim? Hanya tiga pihak yang terlibat. Vendor punya jalur sendiri di portal. */
export const bolehLihat = (alamat, klaim) => Boolean(klaim) && [klaim.bengkel, klaim.asuransi, klaim.adjuster].includes(alamat);

export const pesanAkses = (hash, waktu) => `Minta berkas ${hash} pada ${waktu}`;

// Besu menolak pencarian log yang rentangnya lebih dari 5.000 blok, jadi dicari sepotong-sepotong.
const RENTANG = 4_000;

export function buatSinkron(rantai, simpan) {
  const { db } = simpan;
  const { kontrak, provider, jaringan, dompet } = rantai;
  const alamatKe = Object.fromEntries(Object.entries(jaringan.alamat).map(([id, a]) => [a, id]));
  let antrean = Promise.resolve();
  let menunggu = 0;
  // Isi klaim menurut blockchain, terpisah dari database lokal. Dibaca ulang cuma kalau klaimnya punya catatan baru.
  const diRantai = new Map();
  let blokDiperiksa = jaringan.blokAwal - 1;
  let antreanPeriksa = Promise.resolve();

  async function cariPeristiwa(saringan, dari, sampai) {
    const hasil = [];
    for (let awal = dari; awal <= sampai; awal += RENTANG)
      hasil.push(...await kontrak.queryFilter(saringan, awal, Math.min(awal + RENTANG - 1, sampai)));
    return hasil;
  }

  const bacaRantai = () => (antreanPeriksa = antreanPeriksa.catch(() => {}).then(async () => {
    const sekarang = await provider.getBlockNumber();
    const berubah = new Set((await cariPeristiwa("*", blokDiperiksa + 1, sekarang)).map((p) => p.args.klaimId).filter(Boolean));
    await Promise.all([...berubah].map(async (id) => {
      const [klaim, part] = await Promise.all([kontrak.ambilKlaim(id), kontrak.ambilPart(id)]);
      diRantai.set(id, { klaim, part });
    }));
    blokDiperiksa = Math.max(blokDiperiksa, sekarang);
  }));

  /** Membandingkan satu klaim di database lokal dengan isi blockchain yang sudah dibaca. */
  function bandingkan(id) {
    const lokal = db.prepare("SELECT * FROM klaim WHERE id = ?").get(id);
    if (!lokal) return [{ nama: "Klaim", lokal: "hilang", rantai: "ada" }];
    if (!diRantai.has(id)) return [{ nama: "Klaim", lokal: "ada", rantai: "tidak ada" }];
    const { klaim: asli, part: partAsli } = diRantai.get(id);
    const beda = [];
    const cek = (nama, a, b) => String(a) !== String(b) && beda.push({ nama, lokal: String(a), rantai: String(b) });
    cek("Bengkel", lokal.bengkel, asli.bengkel);
    cek("Asuransi", lokal.asuransi, asli.asuransi);
    cek("Adjuster", lokal.adjuster, asli.adjuster);
    cek("Status", STATUS[lokal.status], STATUS[Number(asli.status)]);
    cek("Nilai estimasi", lokal.nilai_estimasi, asli.nilaiEstimasi);
    cek("Nilai disetujui", lokal.nilai_disetujui, asli.nilaiDisetujui);
    cek("Nilai tagihan", lokal.nilai_tagihan, asli.nilaiTagihan);
    cek("Nilai tambahan", lokal.nilai_tambahan, asli.nilaiTambahan);
    cek("Nilai dibatalkan", lokal.nilai_dibatalkan, asli.nilaiDibatalkan);
    cek("Jumlah part", lokal.jumlah_part, asli.jumlahPart);
    cek("Part selesai", lokal.part_selesai, asli.partSelesai);
    const partLokal = new Map(db.prepare("SELECT * FROM part WHERE klaim_id = ?").all(id).map((p) => [p.baris, p]));
    partAsli.forEach((p, baris) => {
      const l = partLokal.get(baris);
      cek(`Part ${baris + 1}`, l ? STATUS_PART[l.status] : "hilang", STATUS_PART[Number(p.status)]);
      if (l) cek(`Vendor part ${baris + 1}`, l.vendor, p.vendor);
      if (l) cek(`Label part ${baris + 1}`, l.unit, p.unit);
      if (l) cek(`Harga part ${baris + 1}`, l.harga, p.harga);
    });
    return beda;
  }

  /** Beda bisa muncul cuma karena ada catatan yang baru masuk. Jadi disinkronkan dan dicek sekali lagi sebelum dilaporkan. */
  async function pastikan(periksa, sinkron) {
    await bacaRantai();
    if (periksa().length === 0) return [];
    await sinkron();
    await bacaRantai();
    return periksa();
  }

  async function sinkronkan() {
    const terakhir = db.prepare("SELECT nilai FROM penanda WHERE nama = 'blok'").get()?.nilai ?? jaringan.blokAwal - 1;
    const sekarang = await provider.getBlockNumber();
    if (sekarang > terakhir) {
      const peristiwa = await cariPeristiwa("*", terakhir + 1, sekarang);
      const waktuBlok = new Map();
      for (const p of peristiwa) {
        if (!waktuBlok.has(p.blockNumber)) waktuBlok.set(p.blockNumber, (await provider.getBlock(p.blockNumber)).timestamp);
      }
      const rincian = new Map();
      for (const id of new Set(peristiwa.map((p) => p.args.klaimId).filter(Boolean)))
        rincian.set(id, { klaim: await kontrak.ambilKlaim(id), part: await kontrak.ambilPart(id) });

      // Satu transaksi database: kalau aplikasi mati di tengah jalan, tidak ada data setengah jadi.
      db.exec("BEGIN");
      try {
        for (const p of peristiwa) {
          const { klaimId, oleh } = p.args;
          if (p.eventName === "VendorBerubah") {
            db.prepare("INSERT OR REPLACE INTO vendor VALUES (?, ?, ?)").run(p.args.vendor, p.args.nama, Number(p.args.status));
            continue;
          }
          const waktu = waktuBlok.get(p.blockNumber);
          const urutan = p.blockNumber * 10_000 + p.index;
          let isi;
          if (p.eventName === "StatusBerubah") isi = `Status menjadi ${STATUS[Number(p.args.ke)]}`;
          if (p.eventName === "PartBerubah") isi = `Part ${Number(p.args.baris) + 1}: ${STATUS_PART[Number(p.args.status)]}`;
          if (p.eventName === "DokumenDicatat") {
            isi = `${JENIS[Number(p.args.jenis)]} dicatat`;
            db.prepare("INSERT OR REPLACE INTO dokumen VALUES (?, ?, ?, ?, ?, ?)").run(p.args.hash, klaimId, Number(p.args.jenis), oleh, waktu, urutan);
          }
          db.prepare("INSERT OR REPLACE INTO riwayat VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
            .run(`${p.transactionHash}:${p.index}`, klaimId, isi, oleh, waktu, p.blockNumber, p.transactionHash, urutan);
        }
        for (const [id, r] of rincian) simpanKlaim(id, r);
        db.prepare("INSERT OR REPLACE INTO penanda VALUES ('blok', ?)").run(sekarang);
        db.exec("COMMIT");
      } catch (galat) {
        db.exec("ROLLBACK");
        throw galat;
      }
    }
    await ambilBerkasKurang();
  }

  function simpanKlaim(id, { klaim: k, part }) {
    db.prepare("INSERT OR REPLACE INTO klaim VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
      id, k.bengkel, k.asuransi, k.adjuster, Number(k.status), Number(k.jumlahPart), Number(k.partSelesai),
      k.nilaiEstimasi.toString(), k.nilaiDisetujui.toString(), k.nilaiTagihan.toString(), k.nilaiTambahan.toString(), Number(k.partTambahan), k.nilaiDibatalkan.toString());
    part.forEach((p, baris) => db.prepare("INSERT OR REPLACE INTO part VALUES (?, ?, ?, ?, ?, ?)").run(id, baris, p.vendor, Number(p.status), p.unit, p.harga.toString()));
  }

  async function ambilBerkasKurang() {
    const kurang = db.prepare(`SELECT d.* FROM dokumen d LEFT JOIN berkas b ON b.hash = d.hash WHERE b.hash IS NULL AND d.oleh != ?`).all(dompet.address);
    for (const d of kurang) {
      const klaim = db.prepare("SELECT * FROM klaim WHERE id = ?").get(d.klaim_id);
      if (!alamatKe[d.oleh] || !bolehLihat(dompet.address, klaim)) continue;
      try {
        // Permintaan ditandatangani, jadi pihak lain tahu siapa yang meminta tanpa berbagi password.
        const waktu = Date.now();
        const jawaban = await fetch(`http://127.0.0.1:${ANGGOTA[alamatKe[d.oleh]].port}/antar-pihak/berkas/${d.hash}`, {
          headers: { "x-waktu": String(waktu), "x-tanda-tangan": await dompet.signMessage(pesanAkses(d.hash, waktu)) },
          signal: AbortSignal.timeout(5000),
        });
        if (!jawaban.ok) continue;
        const isi = Buffer.from(await jawaban.arrayBuffer());
        // Jangan percaya kiriman begitu saja: hash-nya harus sama dengan yang di blockchain.
        if (sidikJari(isi) !== d.hash) {
          console.warn(`Berkas ${d.hash} dari ${alamatKe[d.oleh]} tidak cocok dengan blockchain, dibuang.`);
          continue;
        }
        simpan.simpanBerkas(isi, decodeURIComponent(jawaban.headers.get("x-nama") ?? "berkas"), jawaban.headers.get("content-type"));
      } catch {
        // Aplikasi pihak lain sedang mati. Dicoba lagi di putaran berikutnya.
      }
    }
  }

  return {
    /** Dijalankan bergantian, supaya yang memanggil setelah transaksi pasti melihat hasil terbarunya. */
    sinkron() {
      menunggu++;
      return (antrean = antrean.catch(() => {}).then(sinkronkan).finally(() => menunggu--));
    },
    sibuk: () => menunggu > 0,
    /** Membandingkan database lokal dengan blockchain, klaim per klaim. */
    async periksaKlaim(id) {
      return pastikan(() => bandingkan(id), this.sinkron);
    },
    /** Semua klaim pihak ini menurut blockchain, termasuk yang hilang dari database lokal. */
    async periksaSemua() {
      return pastikan(() => [...diRantai].filter(([, r]) => bolehLihat(dompet.address, r.klaim))
        .map(([id]) => ({ id, rincian: bandingkan(id) })).filter((b) => b.rincian.length), this.sinkron);
    },
    verifikasiPeminta: (hash, waktu, tandaTangan) => pemilikTandaTangan(pesanAkses(hash, waktu), waktu, tandaTangan),
  };
}

/** Alamat yang menandatangani pesan, atau null kalau tanda tangannya rusak atau sudah lewat satu menit. */
export function pemilikTandaTangan(pesan, waktu, tandaTangan) {
  if (!(Math.abs(Date.now() - Number(waktu)) < 60_000)) return null;
  try {
    return ethers.verifyMessage(pesan, tandaTangan);
  } catch {
    return null;
  }
}
