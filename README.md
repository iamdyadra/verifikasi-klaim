# Sistem verifikasi klaim perbaikan kendaraan

Empat web yang saling terhubung lewat blockchain: Bengkel, Asuransi A, Asuransi B, dan Adjuster. Tiap pihak punya database, kunci, dan node sendiri. Vendor part ikut lewat portal web di http://localhost:3004/vendor, tanpa node.

Intinya: tiap part yang ditagih ke asuransi punya jejak disetujui, dipesan, dikirim, diterima, lalu terpasang. Tagihan ditolak kalau masih ada part yang jejaknya putus.

## Buka lewat browser

1. Nyalakan **Docker Desktop**, tunggu sampai siap. Blockchain-nya ikut menyala sendiri, kecuali terakhir kali dimatikan dengan `npm run besu:mati`.
2. Nyalakan **Laragon**, klik **Start All**.
3. Buka http://localhost:3000, lalu pilih mau masuk sebagai siapa. Halaman itu juga memberi tahu kalau blockchain-nya belum menyala.

Laragon cuma menjalankan webnya (PHP). Blockchain-nya program terpisah, jadi tetap perlu Docker Desktop, atau mode simulasi di bawah. Pemasangan pertama kali juga ada di bawah.

## Jenis blockchain-nya

Ini **blockchain konsorsium** (*permissioned*): dijalankan bersama oleh beberapa organisasi yang saling kenal, bukan terbuka untuk umum seperti Bitcoin, dan bukan milik satu pihak saja.

| Ciri konsorsium | Di sistem ini |
|---|---|
| Anggota terbatas | Cuma node dan akun di daftar izin yang boleh ikut |
| Dijalankan bersama | Bengkel, Asuransi A, Asuransi B, dan Adjuster masing-masing punya satu node |
| Keputusan bersama | Konsensus QBFT, minimal 3 dari 4 node harus setuju |
| Tanpa mata uang kripto | Biaya gas nol |

Buktinya bisa dilihat di menu **Jaringan** di tiap web: siapa anggotanya dan siapa yang membuat blok. Yang konsorsium cuma mode Besu. Mode simulasi memakai satu node di memori, jadi hanya untuk belajar. Di purwarupa ini keempat node juga masih berada di satu komputer.

## Alur satu klaim

| Langkah | Siapa | Di web |
|---|---|---|
| 1. Ajukan estimasi, daftar part, foto kerusakan | Bengkel | 3001 |
| 2. Survei | Adjuster | 3004 |
| 3. Terbitkan SPK berisi part dan harga yang disetujui | Asuransi | 3002 atau 3003 |
| 4. Pesan tiap part ke vendor | Bengkel | 3001 |
| 5. Tanda tangani pengiriman, tempel label QR di barang | Vendor | 3004/vendor |
| 6. Masukkan kode dari label, pasang, unggah foto | Bengkel | 3001 |
| 7. Kirim tagihan | Bengkel | 3001 |
| 8. Cek jejak part, putuskan | Asuransi | 3002 atau 3003 |

Vendor baru: isi nama di portal, didaftarkan adjuster, lalu diaktifkan salah satu asuransi (menu Vendor). Bengkel sengaja tidak ikut, supaya tidak bisa bikin vendor palsu sendiri.

## Pemasangan pertama kali

Yang diperlukan: [Laragon](https://laragon.org) dengan Apache dan PHP 8.4 atau lebih baru, serta [Node.js](https://nodejs.org) minimal 22.13. Node.js dipakai untuk menyusun dan mengetes smart contract, bukan untuk webnya.

1. Taruh folder ini di `C:\laragon\www`.
2. Klik dua kali **`Mulai Sistem.bat`**, lalu pilih mode. Pertama kali dijalankan, skrip ini mengunduh pustaka, membuat kunci dan password, memasang kontrak, dan mendaftarkan webnya ke Laragon.
3. Di Laragon klik **Stop**, lalu **Start All**, supaya Apache membaca alamat barunya. Ini cukup sekali.
4. Buka http://localhost:3000. Password tiap web ada di `rahasia/password.txt`.
5. Mau langsung ada isinya? Buka terminal di folder ini, lalu jalankan `npm run contoh`.

Yang ditambahkan ke Laragon cuma satu berkas, `C:\laragon\etc\apache2\sites-enabled\verifikasi-klaim.conf`. Hapus berkas itu kalau mau melepasnya. Kalau versi PHP atau letak foldernya berubah, jalankan `npm run laragon` lagi.

## Mode simulasi (tanpa Docker)

```
npm run mulai
```

Blockchain-nya hidup di memori, jadi jendelanya harus tetap terbuka dan datanya hilang tiap dimatikan dengan `Ctrl+C`. Setelah berhenti, webnya kembali membaca data Besu.

## Yang enak dicoba duluan

- **Part belum lengkap:** coba tagih klaim yang part-nya belum terpasang semua. Tombolnya tidak ada, dan kontraknya juga menolak.
- **Kode asal tebak:** waktu menerima part, isi kode sembarang. Ditolak, karena kodenya cuma ada di label barang.
- **Bukti dobel:** ajukan klaim ke Asuransi A pakai satu foto, lalu ajukan lagi ke Asuransi B pakai foto yang sama. Yang kedua ditolak.
- **Data diubah diam-diam:** buka `data/<jaringan>/bengkel/lokal.db` pakai DB Browser for SQLite, ganti `nilai_disetujui`, simpan, lalu buka lagi klaimnya di web Bengkel. Muncul tulisan TIDAK cocok.
- **Cek berkas:** unduh satu foto dari web, unggah di menu Cek berkas. Lalu edit fotonya sedikit dan unggah lagi.

## Jaringan 4 node (perlu Docker Desktop)

```
npm run besu:siapkan
npm run besu:nyala
npm run mulai:besu
```

Datanya tetap ada walau dimatikan. Kalau aturan di kontraknya diubah, `npm run mulai:besu` memasang kontrak baru dan daftar klaimnya mulai dari kosong. Alamat kontrak lama disimpan di `jaringan-besu/kontrak-<id>.json`. Hentikan jaringannya dengan `npm run besu:mati`. Lakukan itu juga sebelum pindah ke `npm run mulai`, karena dua mode ini memakai port 8545 yang sama. Setelah `besu:mati`, nyalakan lagi dengan `npm run besu:nyala`. Empat node memakai sekitar 1,2 GB RAM waktu baru menyala.

## Pengujian

| Perintah | Isinya |
|---|---|
| `npm test` | 38 tes aturan smart contract |
| `npm run contoh` | Alur lengkap lewat web, 14 pengecekan |
| `npm run uji-web` | 17 pengecekan untuk kesalahan web yang pernah terjadi, termasuk apakah berkas rahasia bisa dibuka |
| `npm run uji-php` | Tanda tangan dan bentuk data blockchain dari PHP dicocokkan dengan ethers.js |
| `npm run bandingkan` | 5 kecurangan dicoba di 4 rancangan: database biasa, rantai hash, tanda tangan, dan sistem ini |
| `npm run ukur` | Waktu simpan blockchain dan SQLite |
| `npm run uji-jaringan` | Akun tak dikenal, 1 node mati, 2 node mati, pulih (khusus Besu) |

Baru pertama kali memakai webnya? Buka menu **Panduan**: isinya urutan satu klaim, bagian tiap pihak, dan arti istilah seperti SPK dan PO.

## Data apa yang masuk blockchain

| Di blockchain, terlihat semua anggota | Di komputer tiap pihak saja |
|---|---|
| Alamat dan peran tiap anggota, alamat dan nama usaha vendor | Password dan kunci privat |
| Nomor acak klaim, bengkel, asuransi, dan adjuster yang terlibat, statusnya | Nomor klaim, nomor polisi, kendaraan, tanggal dan uraian kerusakan |
| Nilai estimasi, tambahan, disetujui, dibatalkan, dan tagihan | Isi SPK, PO, surat jalan, invoice, catatan |
| Tiap part: vendor, status, harga, hash kode label | Nama dan nomor part, kode label aslinya (cuma di label barang) |
| Hash SHA-256 dan jenis tiap berkas | Foto dan PDF-nya |
| Riwayat: siapa melakukan apa, kapan | |

## Isi folder

- `contracts/VerifikasiKlaim.sol`: aturan klaim. Siapa boleh melakukan apa, dan kapan.
- `public/`: satu-satunya folder yang bisa dibuka browser. Semua halaman masuk lewat `index.php`.
- `web/pihak.php`: halaman dan login satu pihak. Berkas yang sama dipakai empat alamat.
- `web/aksi.php`: semua tombol aksi. `web/portal.php`: portal vendor. Kunci vendor dibuat dan disimpan di browsernya sendiri.
- `web/tampilan/`: semua HTML.
- `web/Rantai.php` dan `web/Abi.php`: menandatangani dan mengirim transaksi ke blockchain.
- `web/Sinkron.php`: menyalin catatan blockchain ke database lokal dan mengambil berkas dari pihak lain.
- `web/Penyimpanan.php`: database SQLite dan folder berkas.
- `laragon/klaim.conf`: alamat tiap pihak di Apache.
- `anggota.json`: daftar anggota dan port-nya.
- `skrip/`: memasang kontrak, data contoh, dan pengujian (Node.js).

## Kenapa dibuat begini

- **Foto tidak disimpan di blockchain.** Yang disimpan cuma sidik jarinya (SHA-256). Foto berisi data pribadi dan tidak bisa dihapus kalau sudah masuk blockchain.
- **Tiap pihak punya alamat, database, kunci, dan node sendiri.** Kalau semuanya memakai satu server, pemilik server tetap bisa mengatur semuanya, dan blockchain jadi tidak ada gunanya.
- **Portal vendor ada di adjuster, bukan di bengkel.** Kalau di bengkel, bengkel yang menguasai jalur konfirmasi untuk barang yang dia tagih sendiri. Tanda tangan vendor tetap dicek kontrak, jadi adjuster juga tidak bisa memalsukannya.
- **Kode label tidak dicatat di mana pun.** Yang ada di blockchain cuma hash-nya, jadi bengkel perlu barangnya untuk mengonfirmasi terima.
- **Harga tiap part dicatat di kontrak.** Asuransi mengisinya waktu menerbitkan SPK. Kalau part dibatalkan, kontrak sendiri yang menurunkan batas tagihan, jadi tidak bisa diakali dengan melewati web.
- **Part yang tidak sampai bisa dibatalkan.** Klaimnya tetap bisa lanjut, tapi harganya tidak bisa ditagih dan label lamanya tidak bisa dipakai lagi. Penggantinya diajukan lewat estimasi tambahan, jadi asuransi yang memutuskan.
- **Tidak ada akun admin di kontrak.** Tidak ada yang bisa mengubah klaim diam-diam, termasuk yang memasang kontraknya.

## Batasan yang harus diakui

- Blockchain tidak tahu apakah foto atau harga yang dimasukkan pertama kali itu jujur.
- Foto yang diedit satu piksel saja dianggap foto baru, jadi lolos dari cek bukti dobel.
- Kalau bengkel dan vendor kongkalikong, part palsu tetap bisa tercatat. Vendor juga bisa mengirim kode label lewat chat tanpa mengirim barang.
- Label bisa dipindah ke barang lain. Sistem melacak label, bukan barangnya.
- Part yang sudah diterima bengkel tidak bisa dibatalkan. Kalau ternyata rusak atau salah barang, klaimnya berhenti di situ.
- Kalau bengkel membatalkan part yang sudah dikirim, sistem tidak tahu barangnya benar-benar hilang atau tidak. Pengirimannya tetap terlihat di riwayat.
- Nomor seri pabrik cuma dicatat sebagai keterangan, tidak dicek dobel. Cara penomoran part di bengkel belum dikonfirmasi.
- Kalau adjuster ternyata pegawai asuransi, sisi asuransi memegang 3 dari 4 node.
- Bengkel memilih adjuster dan vendor waktu mengisi form. Di dunia nyata adjuster biasanya ditunjuk asuransi.
- Kunci vendor tersimpan tanpa password di browsernya. Riwayat browser dihapus berarti kuncinya hilang, kecuali sudah diunduh.
- Belum ada retur part, own risk (OR), klaim klien umum, dan cabang bengkel.
- Nilai rupiah, termasuk harga tiap part, dan pihak yang terlibat terlihat oleh semua anggota jaringan, termasuk asuransi lain.
- Daftar anggota dikunci saat kontrak dipasang. Tambah anggota berarti pasang kontrak baru.
- Ini purwarupa di satu komputer. Keempat web dijalankan satu Apache, jadi pemisahannya baru di alamat, database, kunci, dan node. Di pemakaian sebenarnya tiap pihak memasang webnya di server sendiri. Belum ada HTTPS dan akun per karyawan, jadi jangan dibuka ke internet.

## Kalau macet

- `npm` tidak dikenali: tutup terminal, buka lagi setelah memasang Node.js.
- PowerShell menolak menjalankan skrip: pakai Command Prompt (`cmd`).
- http://localhost:3000 tidak bisa dibuka: Laragon belum Start All, atau belum di-Stop lalu Start All setelah pemasangan.
- Laragon tidak mau menyala karena port 3000 sampai 3004 terpakai: tutup program lain yang memakainya.
- Halaman bilang ada kesalahan di sistem: rinciannya ada di `data/web.log`.
- Jangan pindah ke Nginx. Perlindungan folder `rahasia/` memakai `.htaccess`, yang cuma dibaca Apache.

Jangan pernah mengunggah folder `rahasia/` ke GitHub. Folder itu sudah dikecualikan di `.gitignore`.
