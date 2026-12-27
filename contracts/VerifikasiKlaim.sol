// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// @title Verifikasi klaim perbaikan kendaraan dengan jejak part
/// @notice Mencatat siapa menyetujui apa, dan perjalanan tiap part: SPK, dipesan, dikirim, diterima, dipasang.
/// @dev Data pribadi dan isi berkas TIDAK disimpan di sini, hanya hash SHA-256-nya.
///      Tidak ada akun admin: daftar anggota dikunci saat kontrak dipasang.
contract VerifikasiKlaim {
    enum Peran { BukanAnggota, Bengkel, Asuransi, Adjuster }

    enum Status {
        TidakAda,
        Diajukan,           // bengkel mengirim estimasi dan foto
        Disurvei,           // adjuster sudah memeriksa kendaraan
        EstimasiDitolak,    // boleh diajukan ulang
        SpkTerbit,          // asuransi setuju, part boleh dibeli dan perbaikan jalan
        TambahanDiajukan,   // ada kerusakan yang baru kelihatan saat dibongkar
        MenungguVerifikasi, // bengkel melapor selesai dan menagih
        PerluRevisi,        // asuransi minta bukti tambahan
        Terverifikasi,      // akhir: klaim sah
        KlaimDitolak        // akhir: tagihan ditolak
    }

    enum StatusPart { Disetujui, Dipesan, Dikirim, Diterima, Terpasang, Dibatalkan }
    enum StatusVendor { TidakAda, Didaftarkan, Aktif }
    enum Keputusan { Terima, MintaRevisi, Tolak }
    enum Jenis {
        DataKlaim, FotoKerusakan, HasilSurvei, Spk, PesananPart, SuratJalan,
        FotoPasang, FotoProduksi, BuktiSelesai, HasilVerifikasi, EstimasiTambahan
    }

    struct Dokumen {
        bytes32 hash;
        Jenis jenis;
    }

    struct Klaim {
        address bengkel;
        address asuransi;
        address adjuster;
        Status status;
        uint32 jumlahPart;
        uint32 partSelesai; // terpasang atau dibatalkan
        uint256 nilaiEstimasi;
        uint256 nilaiDisetujui;
        uint256 nilaiTagihan;
        uint256 nilaiTambahan;
        uint32 partTambahan;
        uint256 nilaiDibatalkan; // jumlah harga part yang dibatalkan, tidak boleh ditagih
    }

    struct Part {
        address vendor;
        StatusPart status;
        bytes32 unit; // hash dari kode di label QR
        uint256 harga; // yang disetujui asuransi
    }

    struct Vendor {
        string nama;
        StatusVendor status;
    }

    uint256 public constant MAKS_DOKUMEN = 20;
    uint32 public constant MAKS_PART = 100;

    bytes32 private constant _TIPE_DOMAIN =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 private constant _TIPE_KIRIM =
        keccak256("KirimPart(bytes32 klaimId,uint32 baris,bytes32 unit,bytes32 suratJalan)");

    mapping(address => Peran) public peran;
    mapping(address => Vendor) public vendor;
    mapping(bytes32 => Klaim) private _klaim;
    mapping(bytes32 => mapping(uint32 => Part)) private _part;
    /// @notice kode unit => klaim pertama yang memakainya
    mapping(bytes32 => bytes32) public pemilikUnit;
    /// @notice hash berkas => klaim pertama yang memakainya
    mapping(bytes32 => bytes32) public pemilikDokumen;

    event StatusBerubah(bytes32 indexed klaimId, Status dari, Status ke, address indexed oleh);
    event DokumenDicatat(bytes32 indexed klaimId, bytes32 indexed hash, Jenis jenis, address indexed oleh);
    event PartBerubah(bytes32 indexed klaimId, uint32 indexed baris, StatusPart status, address indexed oleh, bytes32 unit);
    event VendorBerubah(address indexed vendor, string nama, StatusVendor status, address indexed oleh);

    error AnggotaTidakValid(address alamat);
    error VendorTidakValid(address alamat);
    error BukanPihakBerwenang();
    error KlaimSudahAda();
    error StatusTidakSesuai(Status sekarang);
    error StatusPartTidakSesuai(StatusPart sekarang);
    error BarisTidakAda();
    error NilaiTidakValid();
    error JumlahPartTidakValid();
    error JumlahDokumenTidakValid();
    error DokumenSudahDipakai(bytes32 hash, bytes32 klaimLain);
    error UnitSudahDipakai(bytes32 klaimLain);
    error UnitTidakCocok();
    error PartBelumLengkap();
    error TandaTanganTidakSah();

    constructor(address[] memory bengkel, address[] memory asuransi, address[] memory adjuster) {
        _daftarkan(bengkel, Peran.Bengkel);
        _daftarkan(asuransi, Peran.Asuransi);
        _daftarkan(adjuster, Peran.Adjuster);
    }

    // ----------------------------------------------------------------- Vendor

    /// @notice Adjuster mendaftarkan vendor, lalu satu asuransi mengaktifkannya.
    ///         Bengkel sengaja tidak dilibatkan, supaya tidak bisa membuat vendor palsu sendiri.
    function daftarkanVendor(address alamat, string calldata nama) external {
        if (peran[msg.sender] != Peran.Adjuster) revert BukanPihakBerwenang();
        if (alamat == address(0) || peran[alamat] != Peran.BukanAnggota || vendor[alamat].status != StatusVendor.TidakAda)
            revert VendorTidakValid(alamat);
        if (bytes(nama).length == 0 || bytes(nama).length > 60) revert VendorTidakValid(alamat);
        vendor[alamat] = Vendor(nama, StatusVendor.Didaftarkan);
        emit VendorBerubah(alamat, nama, StatusVendor.Didaftarkan, msg.sender);
    }

    function aktifkanVendor(address alamat) external {
        if (peran[msg.sender] != Peran.Asuransi) revert BukanPihakBerwenang();
        Vendor storage v = vendor[alamat];
        if (v.status != StatusVendor.Didaftarkan) revert VendorTidakValid(alamat);
        v.status = StatusVendor.Aktif;
        emit VendorBerubah(alamat, v.nama, StatusVendor.Aktif, msg.sender);
    }

    // --------------------------------------------------- Estimasi, survei, SPK

    function ajukanKlaim(bytes32 id, address asuransi, address adjuster, uint256 nilaiEstimasi, Dokumen[] calldata dokumen) external {
        if (peran[msg.sender] != Peran.Bengkel) revert BukanPihakBerwenang();
        if (peran[asuransi] != Peran.Asuransi) revert AnggotaTidakValid(asuransi);
        if (peran[adjuster] != Peran.Adjuster) revert AnggotaTidakValid(adjuster);
        Klaim storage k = _klaim[id];
        if (k.status != Status.TidakAda) revert KlaimSudahAda();
        if (id == bytes32(0) || nilaiEstimasi == 0) revert NilaiTidakValid();
        k.bengkel = msg.sender;
        k.asuransi = asuransi;
        k.adjuster = adjuster;
        k.nilaiEstimasi = nilaiEstimasi;
        _catatDokumen(id, dokumen);
        _ubahStatus(id, k, Status.Diajukan);
    }

    function ajukanUlang(bytes32 id, uint256 nilaiEstimasi, Dokumen[] calldata dokumen) external {
        Klaim storage k = _milik(id, _klaim[id].bengkel, Status.EstimasiDitolak);
        if (nilaiEstimasi == 0) revert NilaiTidakValid();
        k.nilaiEstimasi = nilaiEstimasi;
        _catatDokumen(id, dokumen);
        _ubahStatus(id, k, Status.Diajukan);
    }

    function catatSurvei(bytes32 id, Dokumen[] calldata dokumen) external {
        Klaim storage k = _milik(id, _klaim[id].adjuster, Status.Diajukan);
        _catatDokumen(id, dokumen);
        _ubahStatus(id, k, Status.Disurvei);
    }

    /// @param hargaPart harga tiap part sesuai urutan di SPK. Sisanya sampai nilaiDisetujui adalah jasa.
    function terbitkanSpk(bytes32 id, uint256 nilaiDisetujui, uint256[] calldata hargaPart, Dokumen[] calldata dokumen) external {
        Klaim storage k = _milik(id, _klaim[id].asuransi, Status.Disurvei);
        if (nilaiDisetujui == 0 || nilaiDisetujui > k.nilaiEstimasi) revert NilaiTidakValid();
        k.nilaiDisetujui = nilaiDisetujui;
        _tambahPart(id, k, hargaPart, nilaiDisetujui);
        _catatDokumen(id, dokumen);
        _ubahStatus(id, k, Status.SpkTerbit);
    }

    function tolakEstimasi(bytes32 id, Dokumen[] calldata dokumen) external {
        Klaim storage k = _milik(id, _klaim[id].asuransi, Status.Disurvei);
        _catatDokumen(id, dokumen);
        _ubahStatus(id, k, Status.EstimasiDitolak);
    }

    /// @notice Kerusakan tambahan tidak bisa ditagih diam-diam: harus lewat persetujuan baru.
    function ajukanTambahan(bytes32 id, uint256 nilaiTambahan, uint32 partTambahan, Dokumen[] calldata dokumen) external {
        Klaim storage k = _milik(id, _klaim[id].bengkel, Status.SpkTerbit);
        if (nilaiTambahan == 0) revert NilaiTidakValid();
        if (partTambahan > MAKS_PART || k.jumlahPart + partTambahan > MAKS_PART) revert JumlahPartTidakValid();
        k.nilaiTambahan = nilaiTambahan;
        k.partTambahan = partTambahan;
        _catatDokumen(id, dokumen);
        _ubahStatus(id, k, Status.TambahanDiajukan);
    }

    /// @param hargaPart harga tiap part tambahan. Diisi asuransi, dan hanya dipakai kalau setuju.
    function putuskanTambahan(bytes32 id, bool setuju, uint256[] calldata hargaPart, Dokumen[] calldata dokumen) external {
        Klaim storage k = _milik(id, _klaim[id].asuransi, Status.TambahanDiajukan);
        if (setuju) {
            if (hargaPart.length != k.partTambahan) revert JumlahPartTidakValid();
            k.nilaiDisetujui += k.nilaiTambahan;
            _tambahPart(id, k, hargaPart, k.nilaiTambahan);
        }
        k.nilaiTambahan = 0;
        k.partTambahan = 0;
        _catatDokumen(id, dokumen);
        _ubahStatus(id, k, Status.SpkTerbit);
    }

    // ------------------------------------------------------------- Jejak part

    function pesanPart(bytes32 id, uint32 baris, address alamatVendor, Dokumen[] calldata dokumen) external {
        Part storage p = _barisPart(id, _klaim[id].bengkel, baris, StatusPart.Disetujui);
        if (vendor[alamatVendor].status != StatusVendor.Aktif) revert VendorTidakValid(alamatVendor);
        p.vendor = alamatVendor;
        _catatDokumen(id, dokumen);
        _ubahPart(id, baris, p, StatusPart.Dipesan, msg.sender);
    }

    /// @notice Part yang batal dipakai, atau sudah dikirim tapi tidak sampai. Harganya tidak bisa ditagih lagi.
    ///         Label dari part yang sudah dikirim tetap tercatat di klaim ini, jadi tidak bisa dipakai lagi.
    function batalkanPart(bytes32 id, uint32 baris, Dokumen[] calldata dokumen) external {
        Klaim storage k = _milik(id, _klaim[id].bengkel, Status.SpkTerbit);
        if (baris >= k.jumlahPart) revert BarisTidakAda();
        Part storage p = _part[id][baris];
        if (p.status != StatusPart.Disetujui && p.status != StatusPart.Dipesan && p.status != StatusPart.Dikirim)
            revert StatusPartTidakSesuai(p.status);
        k.partSelesai++;
        k.nilaiDibatalkan += p.harga;
        _catatDokumen(id, dokumen);
        _ubahPart(id, baris, p, StatusPart.Dibatalkan, msg.sender);
    }

    /// @notice Transaksi dikirim lewat anggota mana pun, tapi hanya sah dengan tanda tangan vendornya.
    ///         Jadi vendor tidak perlu menjalankan node, dan bengkel tidak bisa mengaku-aku barang sudah dikirim.
    function konfirmasiKirim(bytes32 id, uint32 baris, bytes32 unit, bytes32 suratJalan, uint8 v, bytes32 r, bytes32 s) external {
        if (peran[msg.sender] == Peran.BukanAnggota) revert BukanPihakBerwenang();
        Part storage p = _barisPart(id, msg.sender, baris, StatusPart.Dipesan);
        if (ecrecover(hashKirim(id, baris, unit, suratJalan), v, r, s) != p.vendor) revert TandaTanganTidakSah();
        if (unit == bytes32(0)) revert UnitTidakCocok();
        if (pemilikUnit[unit] != bytes32(0)) revert UnitSudahDipakai(pemilikUnit[unit]);
        pemilikUnit[unit] = id;
        p.unit = unit;
        _catatSatu(id, suratJalan, Jenis.SuratJalan);
        _ubahPart(id, baris, p, StatusPart.Dikirim, p.vendor);
    }

    /// @param unit hash kode di label yang dipindai bengkel. Harus sama dengan yang ditandatangani vendor.
    function terimaPart(bytes32 id, uint32 baris, bytes32 unit) external {
        Part storage p = _barisPart(id, _klaim[id].bengkel, baris, StatusPart.Dikirim);
        if (p.unit != unit) revert UnitTidakCocok();
        _ubahPart(id, baris, p, StatusPart.Diterima, msg.sender);
    }

    function pasangPart(bytes32 id, uint32 baris, Dokumen[] calldata dokumen) external {
        Part storage p = _barisPart(id, _klaim[id].bengkel, baris, StatusPart.Diterima);
        _klaim[id].partSelesai++;
        _catatDokumen(id, dokumen);
        _ubahPart(id, baris, p, StatusPart.Terpasang, msg.sender);
    }

    function catatProduksi(bytes32 id, Dokumen[] calldata dokumen) external {
        _milik(id, _klaim[id].bengkel, Status.SpkTerbit);
        _catatDokumen(id, dokumen);
    }

    // ------------------------------------------------- Tagihan dan verifikasi

    function laporkanSelesai(bytes32 id, uint256 nilaiTagihan, Dokumen[] calldata dokumen) external {
        Klaim storage k = _klaim[id];
        if (msg.sender != k.bengkel) revert BukanPihakBerwenang();
        if (k.status != Status.SpkTerbit && k.status != Status.PerluRevisi) revert StatusTidakSesuai(k.status);
        if (k.partSelesai != k.jumlahPart) revert PartBelumLengkap();
        uint256 batas = k.nilaiDisetujui - k.nilaiDibatalkan;
        // Tagihan nol hanya untuk menutup klaim yang semua isinya dibatalkan.
        if (nilaiTagihan > batas || (nilaiTagihan == 0 && batas != 0)) revert NilaiTidakValid();
        k.nilaiTagihan = nilaiTagihan;
        _catatDokumen(id, dokumen);
        _ubahStatus(id, k, Status.MenungguVerifikasi);
    }

    function verifikasi(bytes32 id, Keputusan keputusan, Dokumen[] calldata dokumen) external {
        Klaim storage k = _milik(id, _klaim[id].asuransi, Status.MenungguVerifikasi);
        _catatDokumen(id, dokumen);
        if (keputusan == Keputusan.Terima) _ubahStatus(id, k, Status.Terverifikasi);
        else if (keputusan == Keputusan.MintaRevisi) _ubahStatus(id, k, Status.PerluRevisi);
        else _ubahStatus(id, k, Status.KlaimDitolak);
    }

    // ------------------------------------------------------------------- Baca

    function ambilKlaim(bytes32 id) external view returns (Klaim memory) {
        return _klaim[id];
    }

    function ambilPart(bytes32 id) external view returns (Part[] memory daftar) {
        daftar = new Part[](_klaim[id].jumlahPart);
        for (uint32 i; i < daftar.length; i++) daftar[i] = _part[id][i];
    }

    /// @notice Isi yang ditandatangani vendor (EIP-712). Terikat ke jaringan dan kontrak ini,
    ///         jadi tanda tangannya tidak bisa dipakai ulang di tempat lain.
    function hashKirim(bytes32 id, uint32 baris, bytes32 unit, bytes32 suratJalan) public view returns (bytes32) {
        bytes32 domain = keccak256(abi.encode(_TIPE_DOMAIN, keccak256("VerifikasiKlaim"), keccak256("1"), block.chainid, address(this)));
        return keccak256(abi.encodePacked("\x19\x01", domain, keccak256(abi.encode(_TIPE_KIRIM, id, baris, unit, suratJalan))));
    }

    // --------------------------------------------------------------- Internal

    function _daftarkan(address[] memory daftar, Peran p) private {
        if (daftar.length == 0) revert AnggotaTidakValid(address(0));
        for (uint256 i; i < daftar.length; i++) {
            // Satu alamat satu peran, supaya tidak ada yang menyetujui klaimnya sendiri.
            if (daftar[i] == address(0) || peran[daftar[i]] != Peran.BukanAnggota) revert AnggotaTidakValid(daftar[i]);
            peran[daftar[i]] = p;
        }
    }

    function _milik(bytes32 id, address berhak, Status harus) private view returns (Klaim storage k) {
        k = _klaim[id];
        if (msg.sender != berhak) revert BukanPihakBerwenang();
        if (k.status != harus) revert StatusTidakSesuai(k.status);
    }

    function _barisPart(bytes32 id, address berhak, uint32 baris, StatusPart harus) private view returns (Part storage p) {
        Klaim storage k = _milik(id, berhak, Status.SpkTerbit);
        if (baris >= k.jumlahPart) revert BarisTidakAda();
        p = _part[id][baris];
        if (p.status != harus) revert StatusPartTidakSesuai(p.status);
    }

    function _tambahPart(bytes32 id, Klaim storage k, uint256[] calldata hargaPart, uint256 maksimal) private {
        if (k.jumlahPart + hargaPart.length > MAKS_PART) revert JumlahPartTidakValid();
        uint256 total;
        for (uint256 i; i < hargaPart.length; i++) {
            if (hargaPart[i] == 0) revert NilaiTidakValid();
            total += hargaPart[i];
            _part[id][k.jumlahPart++].harga = hargaPart[i];
        }
        if (total > maksimal) revert NilaiTidakValid();
    }

    function _ubahStatus(bytes32 id, Klaim storage k, Status ke) private {
        emit StatusBerubah(id, k.status, ke, msg.sender);
        k.status = ke;
    }

    function _ubahPart(bytes32 id, uint32 baris, Part storage p, StatusPart ke, address oleh) private {
        p.status = ke;
        emit PartBerubah(id, baris, ke, oleh, p.unit);
    }

    function _catatDokumen(bytes32 id, Dokumen[] calldata dokumen) private {
        if (dokumen.length == 0 || dokumen.length > MAKS_DOKUMEN) revert JumlahDokumenTidakValid();
        for (uint256 i; i < dokumen.length; i++) _catatSatu(id, dokumen[i].hash, dokumen[i].jenis);
    }

    function _catatSatu(bytes32 id, bytes32 hash, Jenis jenis) private {
        if (hash == bytes32(0)) revert JumlahDokumenTidakValid();
        // Bukti yang sama persis tidak bisa dipakai dua kali, di klaim mana pun.
        if (pemilikDokumen[hash] != bytes32(0)) revert DokumenSudahDipakai(hash, pemilikDokumen[hash]);
        pemilikDokumen[hash] = id;
        emit DokumenDicatat(id, hash, jenis, msg.sender);
    }
}
