import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.create();
const h = (s) => ethers.sha256(ethers.toUtf8Bytes(s));
const S = { Diajukan: 1n, Disurvei: 2n, EstimasiDitolak: 3n, SpkTerbit: 4n, TambahanDiajukan: 5n, MenungguVerifikasi: 6n, PerluRevisi: 7n, Terverifikasi: 8n, KlaimDitolak: 9n };
const P = { Disetujui: 0n, Dipesan: 1n, Dikirim: 2n, Diterima: 3n, Terpasang: 4n, Dibatalkan: 5n };
const ID = h("klaim-1");
const ID2 = h("klaim-2");

describe("VerifikasiKlaim", () => {
  let k, bengkel, asuransi, asuransi2, adjuster, vendor, vendor2, luar;
  let nomor = 0;
  const dok = (jenis = 0, isi = `dok-${nomor++}`) => [{ hash: h(isi), jenis }];
  const galat = (janji, nama) => expect(janji).to.be.revertedWithCustomError(k, nama);
  const status = async (id = ID) => (await k.ambilKlaim(id)).status;
  const statusPart = async (baris = 0, id = ID) => (await k.ambilPart(id))[baris].status;

  const ajukan = (id = ID, dokumen = dok(1), a = asuransi) => k.connect(bengkel).ajukanKlaim(id, a, adjuster, 5_000_000n, dokumen);
  const survei = (id = ID) => k.connect(adjuster).catatSurvei(id, dok(2));
  const spk = (id = ID, nilai = 4_500_000n, part = 1, a = asuransi) => k.connect(a).terbitkanSpk(id, nilai, part, dok(3));
  const sampaiSpk = async (id = ID, part = 1) => { await ajukan(id); await survei(id); await spk(id, 4_500_000n, part); };
  const pesan = (id = ID, baris = 0, v = vendor) => k.connect(bengkel).pesanPart(id, baris, v, dok(4));

  async function tandaTangan(penanda, id, baris, unit, suratJalan, alamatKontrak) {
    const domain = { name: "VerifikasiKlaim", version: "1", chainId: (await ethers.provider.getNetwork()).chainId, verifyingContract: alamatKontrak ?? (await k.getAddress()) };
    const tipe = { KirimPart: [{ name: "klaimId", type: "bytes32" }, { name: "baris", type: "uint32" }, { name: "unit", type: "bytes32" }, { name: "suratJalan", type: "bytes32" }] };
    return ethers.Signature.from(await penanda.signTypedData(domain, tipe, { klaimId: id, baris, unit, suratJalan }));
  }
  async function kirim({ id = ID, baris = 0, unit = h("LABEL-1"), surat = h(`sj-${nomor++}`), penanda = vendor, lewat = adjuster } = {}) {
    const t = await tandaTangan(penanda, id, baris, unit, surat);
    return k.connect(lewat).konfirmasiKirim(id, baris, unit, surat, t.v, t.r, t.s);
  }
  const terima = (unit = h("LABEL-1"), id = ID, baris = 0) => k.connect(bengkel).terimaPart(id, baris, unit);
  const pasang = (id = ID, baris = 0) => k.connect(bengkel).pasangPart(id, baris, dok(6));
  const selesai = (nilai = 4_500_000n) => k.connect(bengkel).laporkanSelesai(ID, nilai, dok(8));

  beforeEach(async () => {
    [bengkel, asuransi, asuransi2, adjuster, vendor, vendor2, luar] = await ethers.getSigners();
    k = await ethers.deployContract("VerifikasiKlaim", [[bengkel], [asuransi, asuransi2], [adjuster]]);
    for (const v of [vendor, vendor2]) {
      await k.connect(adjuster).daftarkanVendor(v, "Vendor Contoh");
      await k.connect(asuransi).aktifkanVendor(v);
    }
  });

  describe("alur klaim", () => {
    it("alur normal dari estimasi sampai terverifikasi", async () => {
      await sampaiSpk();
      await pesan();
      await kirim();
      await terima();
      await pasang();
      await selesai();
      await expect(k.connect(asuransi).verifikasi(ID, 0, dok(9)))
        .to.emit(k, "StatusBerubah").withArgs(ID, S.MenungguVerifikasi, S.Terverifikasi, asuransi.address);
      expect(await statusPart()).to.equal(P.Terpasang);
    });

    it("hanya bengkel terdaftar yang bisa mengajukan, dan nomor klaim tidak bisa dobel", async () => {
      await galat(k.connect(luar).ajukanKlaim(ID, asuransi, adjuster, 1n, dok()), "BukanPihakBerwenang");
      await ajukan();
      await galat(ajukan(), "KlaimSudahAda");
    });

    it("klaim harus menunjuk asuransi dan adjuster yang terdaftar", async () => {
      await galat(k.ajukanKlaim(ID, luar, adjuster, 1n, dok()), "AnggotaTidakValid");
      await galat(k.ajukanKlaim(ID, asuransi, luar, 1n, dok()), "AnggotaTidakValid");
    });

    it("SPK tidak bisa terbit sebelum adjuster survei", async () => {
      await ajukan();
      await galat(spk(), "StatusTidakSesuai");
    });

    it("bengkel tidak bisa survei atau menerbitkan SPK sendiri", async () => {
      await ajukan();
      await galat(k.connect(bengkel).catatSurvei(ID, dok()), "BukanPihakBerwenang");
      await survei();
      await galat(spk(ID, 1n, 0, bengkel), "BukanPihakBerwenang");
    });

    it("asuransi lain tidak bisa memutus klaim yang bukan miliknya", async () => {
      await ajukan();
      await survei();
      await galat(spk(ID, 1n, 0, asuransi2), "BukanPihakBerwenang");
    });

    it("nilai SPK tidak boleh melebihi estimasi", async () => {
      await ajukan();
      await survei();
      await galat(spk(ID, 5_000_001n), "NilaiTidakValid");
    });

    it("estimasi yang ditolak bisa diajukan ulang, lalu disurvei lagi", async () => {
      await ajukan();
      await survei();
      await k.connect(asuransi).tolakEstimasi(ID, dok(3));
      expect(await status()).to.equal(S.EstimasiDitolak);
      await k.connect(bengkel).ajukanUlang(ID, 4_000_000n, dok());
      expect(await status()).to.equal(S.Diajukan);
    });

    it("tagihan tidak boleh melebihi nilai SPK", async () => {
      await sampaiSpk(ID, 0);
      await galat(selesai(4_500_001n), "NilaiTidakValid");
    });

    it("asuransi bisa minta revisi, dan status akhir terkunci", async () => {
      await sampaiSpk(ID, 0);
      await selesai();
      await k.connect(asuransi).verifikasi(ID, 1, dok(9));
      expect(await status()).to.equal(S.PerluRevisi);
      await selesai(4_000_000n);
      await k.connect(asuransi).verifikasi(ID, 2, dok(9));
      expect(await status()).to.equal(S.KlaimDitolak);
      await galat(selesai(), "StatusTidakSesuai");
    });

    it("bukti wajib ada, dan foto yang sama tidak bisa dipakai di klaim lain", async () => {
      await galat(ajukan(ID, []), "JumlahDokumenTidakValid");
      await ajukan(ID, dok(1, "foto-bemper"));
      await expect(ajukan(ID2, dok(1, "foto-bemper"), asuransi2))
        .to.be.revertedWithCustomError(k, "DokumenSudahDipakai").withArgs(h("foto-bemper"), ID);
    });
  });

  describe("estimasi tambahan", () => {
    it("menambah nilai dan daftar part hanya setelah asuransi setuju", async () => {
      await sampaiSpk();
      await k.connect(bengkel).ajukanTambahan(ID, 500_000n, 2, dok(10));
      expect((await k.ambilKlaim(ID)).nilaiDisetujui).to.equal(4_500_000n);
      await galat(selesai(), "StatusTidakSesuai");
      await k.connect(asuransi).putuskanTambahan(ID, true, dok(3));
      const hasil = await k.ambilKlaim(ID);
      expect(hasil.nilaiDisetujui).to.equal(5_000_000n);
      expect(hasil.jumlahPart).to.equal(3n);
    });

    it("yang ditolak tidak mengubah apa pun", async () => {
      await sampaiSpk();
      await k.connect(bengkel).ajukanTambahan(ID, 500_000n, 2, dok(10));
      await k.connect(asuransi).putuskanTambahan(ID, false, dok(3));
      const hasil = await k.ambilKlaim(ID);
      expect(hasil.nilaiDisetujui).to.equal(4_500_000n);
      expect(hasil.jumlahPart).to.equal(1n);
    });
  });

  describe("vendor", () => {
    it("bengkel tidak bisa mendaftarkan atau mengaktifkan vendor", async () => {
      await galat(k.connect(bengkel).daftarkanVendor(luar, "Palsu"), "BukanPihakBerwenang");
      await k.connect(adjuster).daftarkanVendor(luar, "Baru");
      await galat(k.connect(bengkel).aktifkanVendor(luar), "BukanPihakBerwenang");
      await galat(k.connect(adjuster).aktifkanVendor(luar), "BukanPihakBerwenang");
    });

    it("vendor yang belum aktif tidak bisa dipesani", async () => {
      await sampaiSpk();
      await k.connect(adjuster).daftarkanVendor(luar, "Baru");
      await galat(pesan(ID, 0, luar), "VendorTidakValid");
    });

    it("anggota konsorsium tidak bisa merangkap vendor", async () => {
      await galat(k.connect(adjuster).daftarkanVendor(bengkel, "Bengkel"), "VendorTidakValid");
    });
  });

  describe("jejak part", () => {
    beforeEach(async () => { await sampaiSpk(); await pesan(); });

    it("bengkel tidak bisa memalsukan konfirmasi kirim", async () => {
      await galat(kirim({ penanda: bengkel, lewat: bengkel }), "TandaTanganTidakSah");
    });

    it("vendor lain tidak bisa mengonfirmasi pesanan yang bukan miliknya", async () => {
      await galat(kirim({ penanda: vendor2 }), "TandaTanganTidakSah");
    });

    it("isi yang sudah ditandatangani vendor tidak bisa diganti di jalan", async () => {
      const t = await tandaTangan(vendor, ID, 0, h("LABEL-1"), h("sj-asli"));
      await galat(k.connect(adjuster).konfirmasiKirim(ID, 0, h("LABEL-1"), h("sj-palsu"), t.v, t.r, t.s), "TandaTanganTidakSah");
    });

    it("tanda tangan untuk kontrak lain tidak berlaku", async () => {
      const t = await tandaTangan(vendor, ID, 0, h("LABEL-1"), h("sj-x"), luar.address);
      await galat(k.connect(adjuster).konfirmasiKirim(ID, 0, h("LABEL-1"), h("sj-x"), t.v, t.r, t.s), "TandaTanganTidakSah");
    });

    it("orang luar tidak bisa mengirim transaksi walau tanda tangan vendornya benar", async () => {
      await galat(kirim({ lewat: luar }), "BukanPihakBerwenang");
    });

    it("anggota lain bisa meneruskan kalau portal vendor mati", async () => {
      await kirim({ lewat: asuransi });
      expect(await statusPart()).to.equal(P.Dikirim);
    });

    it("satu label tidak bisa dipakai di dua klaim, walau beda asuransi", async () => {
      await kirim();
      await ajukan(ID2, dok(1), asuransi2);
      await survei(ID2);
      await spk(ID2, 1_000_000n, 1, asuransi2);
      await pesan(ID2);
      await expect(kirim({ id: ID2 })).to.be.revertedWithCustomError(k, "UnitSudahDipakai").withArgs(ID);
    });

    it("label yang datang harus sama dengan yang dikirim vendor", async () => {
      await kirim();
      await galat(terima(h("LABEL-LAIN")), "UnitTidakCocok");
    });

    it("urutan part tidak bisa dilompati", async () => {
      await galat(terima(), "StatusPartTidakSesuai");
      await galat(pasang(), "StatusPartTidakSesuai");
      await kirim();
      await galat(pasang(), "StatusPartTidakSesuai");
      await galat(kirim({ unit: h("LABEL-2") }), "StatusPartTidakSesuai");
    });

    it("tidak bisa menagih selama masih ada part yang belum terpasang", async () => {
      await galat(selesai(), "PartBelumLengkap");
      await kirim();
      await terima();
      await galat(selesai(), "PartBelumLengkap");
    });

    it("part di luar daftar SPK tidak bisa dipesan", async () => {
      await galat(pesan(ID, 1), "BarisTidakAda");
    });

    it("part bisa dibatalkan sebelum dikirim, tapi tidak sesudahnya", async () => {
      await sampaiSpk(ID2, 1);
      await k.connect(bengkel).batalkanPart(ID2, 0, dok(4));
      expect(await statusPart(0, ID2)).to.equal(P.Dibatalkan);
      await kirim();
      await galat(k.connect(bengkel).batalkanPart(ID, 0, dok(4)), "StatusPartTidakSesuai");
    });
  });

  it("satu alamat tidak bisa punya dua peran", async () => {
    await galat(ethers.deployContract("VerifikasiKlaim", [[bengkel], [bengkel], [adjuster]]), "AnggotaTidakValid");
  });
});
