# Sistem verifikasi klaim perbaikan kendaraan

Empat web yang saling terhubung lewat blockchain: Bengkel, Asuransi A, Asuransi B, dan Adjuster. Tiap pihak punya database, kunci, dan node sendiri. Vendor part ikut lewat portal web di http://localhost:3004/vendor, tanpa node.

Intinya: tiap part yang ditagih ke asuransi punya jejak disetujui, dipesan, dikirim, diterima, lalu terpasang. Tagihan ditolak kalau masih ada part yang jejaknya putus.

## Menyalakan dan mematikan

Klik dua kali **`Mulai Sistem.bat`**, lalu tekan angkanya:

| Pilihan | Yang terjadi |
|---|---|
| **1. Nyalakan sistem** | Database, web, dan 4 node blockchain menyala, lalu http://localhost:3000 terbuka di browser. Biasanya 1 sampai 2 menit |
| **2. Nyalakan mode cadangan** | Blockchain simulasi dengan 1 node, tanpa Docker. Datanya hilang kalau jendelanya ditutup |
| **3. Ganti password** | Mengetik sendiri password tiap pihak. Password awalnya acak, ada di `rahasia/password.txt` |
| **4. Matikan semuanya** | Klaim di pilihan 1 tetap tersimpan. Lakukan ini sebelum mematikan laptop |

Laragon tidak perlu dibuka. Skrip ini langsung menjalankan Apache dan MySQL yang ada di dalam Laragon. Kalau Laragon sudah menyala duluan, yang sudah menyala itu yang dipakai.

Di pojok kanan atas tiap web ada tombol **Pindah pihak**, jadi tidak perlu mengetik alamat lain. Urutan satu klaim dan arti istilahnya ada di menu **Panduan**.

## Akun demo

Tidak ada password bawaan. Saat pertama dinyalakan, sistem membuat password acak untuk tiap pihak di `rahasia/password.txt`. Berkas itu tidak ikut ke GitHub.

| Pihak | Alamat |
|---|---|
| Bengkel | http://localhost:3001 |
| Asuransi A | http://localhost:3002 |
| Asuransi B | http://localhost:3003 |
| Adjuster | http://localhost:3004 |

Supaya gampang diingat waktu mencoba, pilih **3. Ganti password** di `Mulai Sistem.bat`. Portal vendor di http://localhost:3004/vendor memakai kunci vendor, bukan password. Setelah `npm run contoh`, kunci contohnya ada di `rahasia/kunci-vendor-contoh.txt`.

## Dipakai tanpa internet

Setelah pemasangan pertama selesai, sistem ini tidak memakai internet. Smart contract, web, kode QR, database, dan program Besu semuanya sudah ada di laptop.

Latihan sebelum dipakai di tempat tanpa internet:

1. Pilih **1. Nyalakan sistem** sekali selagi masih ada internet, supaya semua yang perlu diunduh sudah lengkap.
2. Restart laptop, matikan Wi-Fi, lalu pilih 1 lagi. Coba satu klaim sampai terverifikasi.
3. Coba juga **2. Nyalakan mode cadangan** dengan Wi-Fi mati. Ini cadangan kalau Docker bermasalah di tempat.
4. Setelah latihan itu berhasil, jangan memperbarui Docker Desktop, Laragon, PHP, atau Node.js dulu.

Di harinya, pasang charger, tutup aplikasi lain, dan nyalakan sistemnya beberapa menit lebih awal. Pilihan 1 memakai sekitar 2,5 GB RAM. Klaim di Besu tidak bisa dihapus, jadi latihan mengisi klaim sebaiknya di mode cadangan.

## Jenis blockchain-nya

Ini **blockchain konsorsium** (*permissioned*): dijalankan bersama oleh beberapa organisasi yang saling kenal, bukan terbuka untuk umum seperti Bitcoin, dan bukan milik satu pihak saja.

| Ciri konsorsium | Di sistem ini |
|---|---|
| Anggota terbatas | Hanya node dan akun di daftar izin yang boleh ikut |
| Dijalankan bersama | Bengkel, Asuransi A, Asuransi B, dan Adjuster masing-masing punya satu node |
| Keputusan bersama | Konsensus QBFT, minimal 3 dari 4 node harus setuju |
| Tanpa mata uang kripto | Biaya gas nol |

Buktinya bisa dilihat di menu **Jaringan** di tiap web: siapa anggotanya dan siapa yang membuat blok. Yang konsorsium hanya pilihan 1 (Besu). Mode cadangan memakai satu node di memori, jadi hanya untuk latihan. Di purwarupa ini keempat node juga masih berada di satu komputer.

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

Vendor baru: isi nama di portal, didaftarkan adjuster, lalu diaktifkan salah satu asuransi (menu Vendor). Bengkel sengaja tidak ikut, supaya tidak bisa membuat vendor palsu sendiri.

## Database

Memakai **MySQL** bawaan Laragon. Satu pihak punya satu database dan satu akun, jadi MySQL sendiri yang melarang Bengkel membuka database Asuransi.

| Pihak | Pilihan 1 (Besu) | Mode cadangan |
|---|---|---|
| Bengkel | `klaim_bengkel` | `simulasi_bengkel` |
| Asuransi A | `klaim_asuransi_a` | `simulasi_asuransi_a` |
| Asuransi B | `klaim_asuransi_b` | `simulasi_asuransi_b` |
| Adjuster | `klaim_adjuster` | `simulasi_adjuster` |

Untuk melihat isinya, buka http://localhost/phpmyadmin, lalu masuk sebagai `root` tanpa password. Tiap tabel dan kolom penting sudah diberi keterangan.

Tabel `klaim`, `part`, `dokumen`, `riwayat`, dan `vendor` hanya salinan dari blockchain. Kalau isinya diubah diam-diam, web menampilkan tulisan TIDAK cocok, dan tombol di situ bisa menyalin ulang yang benar dari blockchain.

## Pemasangan pertama kali (perlu internet)

Yang diperlukan:

- [Laragon](https://laragon.org) dengan Apache, MySQL, dan PHP 8.4 atau lebih baru.
- [Node.js](https://nodejs.org) minimal 22.13. Dipakai untuk menyusun dan mengetes smart contract, bukan untuk webnya.
- [Docker Desktop](https://www.docker.com) untuk 4 node Besu. Tanpa ini, yang bisa dipakai hanya mode cadangan.

Langkahnya:

1. Taruh folder ini di `C:\laragon\www`.
2. Buka Laragon, klik **Start All** sekali, lalu **Stop**. Ini hanya supaya Laragon mencatat versi PHP yang dipakai.
3. Klik dua kali **`Mulai Sistem.bat`**, lalu pilih 1. Pertama kali dijalankan, skrip ini mengunduh pustaka dan Besu, membuat kunci dan password, memasang kontrak, menyiapkan database, dan mendaftarkan webnya ke Apache.
4. Mau langsung ada isinya? Buka terminal di folder ini, lalu jalankan `npm run contoh`. Hasilnya 4 klaim contoh di tahap yang berbeda-beda.

Yang ditambahkan ke Laragon: satu berkas `C:\laragon\etc\apache2\sites-enabled\verifikasi-klaim.conf`, database di atas, dan empat akun MySQL berawalan `klaim_`. Project lain di Laragon tidak disentuh.

## Skenario yang bisa dicoba

- **Part belum lengkap:** coba tagih klaim yang part-nya belum terpasang semua. Tombolnya tidak ada, dan kontraknya juga menolak.
- **Kode asal tebak:** waktu menerima part, isi kode sembarang. Ditolak, karena kodenya hanya ada di label barang.
- **Bukti ganda:** ajukan klaim ke Asuransi A pakai satu foto, lalu ajukan lagi ke Asuransi B pakai foto yang sama. Yang kedua ditolak.
- **Part rusak:** batalkan part yang sudah diterima. Harganya langsung hilang dari batas tagihan, dan gantinya harus disetujui asuransi.
- **Data diubah diam-diam:** di phpMyAdmin, buka `klaim_bengkel` > `klaim`, ganti `nilai_disetujui`, lalu buka lagi klaimnya di web Bengkel. Muncul tulisan TIDAK cocok.
- **Cek berkas:** unduh satu foto dari web, unggah di menu Cek berkas. Lalu edit fotonya sedikit dan unggah lagi.

Mau mencoba jadi vendor yang sudah punya pesanan? Setelah `npm run contoh`, buka portal vendor, pilih **Sudah pernah daftar di perangkat lain?**, lalu tempel isi `rahasia/kunci-vendor-contoh.txt`.

## Pengujian

Nyalakan dulu sistemnya, kecuali untuk `npm test`.

| Perintah | Isinya |
|---|---|
| `npm test` | 39 tes aturan smart contract |
| `npm run contoh` | Alur lengkap lewat web, 14 pengecekan. Menambah 4 klaim contoh |
| `npm run uji-web` | 28 pengecekan web, termasuk apakah berkas rahasia bisa dibuka. Menambah klaim percobaan, jadi jalankan di mode cadangan |
| `npm run uji-php` | 8 pengecekan bagian PHP: tanda tangan blockchain dicocokkan dengan ethers.js, dan foto HP dikecilkan |
| `npm run bandingkan` | 5 kecurangan dicoba di 4 rancangan: database biasa, rantai hash, tanda tangan, dan sistem ini |
| `npm run ukur` | Waktu simpan blockchain dan MySQL. Menambah klaim ukur di blockchain |
| `npm run uji-jaringan` | 6 pengecekan ketahanan jaringan: akun tak dikenal, 1 node mati, 2 node mati, pulih, port bentrok, dan node separuh menyala. Khusus Besu, sekitar 2 menit |

## Data apa yang masuk blockchain

| Di blockchain, terlihat semua anggota | Di komputer tiap pihak saja |
|---|---|
| Alamat dan peran tiap anggota, alamat dan nama usaha vendor | Password dan kunci privat |
| Nomor acak klaim, bengkel, asuransi, dan adjuster yang terlibat, statusnya | Nomor klaim, nomor polisi, kendaraan, tanggal dan uraian kerusakan |
| Nilai estimasi, tambahan, disetujui, dibatalkan, dan tagihan | Isi SPK, PO, surat jalan, invoice, catatan |
| Tiap part: vendor, status, harga, hash kode label | Nama dan nomor part, kode label aslinya (hanya di label barang) |
| Hash SHA-256 dan jenis tiap berkas | Foto dan PDF-nya |
| Riwayat: siapa melakukan apa, kapan | |

## Isi folder

| Folder atau berkas | Isinya |
|---|---|
| `contracts/` | Smart contract: siapa boleh melakukan apa, dan kapan |
| `public/` | Satu-satunya folder yang bisa dibuka browser: `index.php`, CSS, dan JavaScript |
| `web/halaman/` | Alur tiap halaman: `depan.php` (pilih pihak), `pihak.php` (web satu pihak), `aksi.php` (semua tombol aksi), `portal.php` (vendor) |
| `web/tampilan/` | Semua HTML |
| `web/inti/` | `Blockchain.php` dan `Abi.php` (tanda tangan dan kirim transaksi), `Database.php` (MySQL dan berkas), `Sinkron.php` (menyalin catatan blockchain ke MySQL), `skema.sql` (isi tabel) |
| `skrip/` | Menyalakan, mematikan, dan menyiapkan sistem (Node.js) |
| `uji/` | Semua pengujian dan data contoh. Tes smart contract ada di `uji/kontrak/` |
| `laragon/` | Pengaturan Apache dan PHP untuk tiap alamat web |
| `anggota.json` | Daftar anggota jaringan dan port-nya |

Folder `data/`, `rahasia/`, dan `jaringan-besu/` dibuat otomatis waktu sistem pertama kali dinyalakan, dan tidak ikut ke GitHub.

## Kenapa dibuat begini

- **Foto tidak disimpan di blockchain.** Yang disimpan hanya sidik jarinya (SHA-256). Foto berisi data pribadi dan tidak bisa dihapus kalau sudah masuk blockchain.
- **Database tetap ada walau sudah memakai blockchain.** Blockchain menjaga catatannya tidak bisa diubah sepihak, tapi lambat untuk dicari dan disaring. Jadi web membaca salinannya di MySQL, lalu mencocokkannya dengan blockchain waktu klaimnya dibuka.
- **Tiap pihak punya alamat, database, kunci, dan node sendiri.** Kalau semuanya memakai satu server, pemilik server tetap bisa mengatur semuanya, dan blockchain jadi tidak ada gunanya.
- **Portal vendor ada di adjuster, bukan di bengkel.** Kalau di bengkel, bengkel yang menguasai jalur konfirmasi untuk barang yang dia tagih sendiri. Tanda tangan vendor tetap dicek kontrak, jadi adjuster juga tidak bisa memalsukannya.
- **Kode label tidak dicatat di mana pun.** Yang ada di blockchain hanya hash-nya, jadi bengkel perlu barangnya untuk mengonfirmasi terima.
- **Harga tiap part dicatat di kontrak.** Asuransi mengisinya waktu menerbitkan SPK. Kalau part dibatalkan, kontrak sendiri yang menurunkan batas tagihan, jadi tidak bisa diakali dengan melewati web.
- **Part yang tidak sampai, rusak, atau salah barang bisa dibatalkan.** Klaimnya tetap bisa lanjut, tapi harganya tidak bisa ditagih dan label lamanya tidak bisa dipakai lagi. Penggantinya diajukan lewat estimasi tambahan, jadi asuransi yang memutuskan.
- **Tidak ada akun admin di kontrak.** Tidak ada yang bisa mengubah klaim diam-diam, termasuk yang memasang kontraknya.

## Batasan yang harus diakui

- Blockchain tidak tahu apakah foto atau harga yang dimasukkan pertama kali itu jujur.
- Foto yang diedit satu piksel saja dianggap foto baru, jadi lolos dari cek bukti ganda.
- Kalau bengkel dan vendor bekerja sama berbuat curang, part palsu tetap bisa tercatat. Vendor juga bisa mengirim kode label lewat chat tanpa mengirim barang.
- Label bisa dipindah ke barang lain. Sistem melacak label, bukan barangnya.
- Kalau bengkel membatalkan part yang sudah dikirim atau diterima, sistem tidak tahu barangnya benar-benar hilang atau rusak. Pengirimannya tetap terlihat di riwayat.
- Part yang rusak bisa dibatalkan, tapi pengembalian barang dan uangnya ke vendor tidak dicatat.
- Nomor seri pabrik hanya dicatat sebagai keterangan, tidak dicek kegandaannya. Cara penomoran part di bengkel belum dikonfirmasi.
- Kalau adjuster ternyata pegawai asuransi, sisi asuransi memegang 3 dari 4 node.
- Bengkel memilih adjuster dan vendor waktu mengisi form. Di dunia nyata adjuster biasanya ditunjuk asuransi.
- Kunci vendor tersimpan tanpa password di browsernya. Riwayat browser dihapus berarti kuncinya hilang, kecuali sudah diunduh.
- Belum ada own risk (OR), klaim klien umum, dan cabang bengkel.
- Nilai rupiah, termasuk harga tiap part, dan pihak yang terlibat terlihat oleh semua anggota jaringan, termasuk asuransi lain.
- Daftar anggota dikunci saat kontrak dipasang. Tambah anggota berarti pasang kontrak baru.
- Ini purwarupa di satu komputer. Keempat web dijalankan satu Apache dan satu MySQL, jadi pemisahannya baru di alamat, database, kunci, dan node. Akun `root` MySQL bisa membuka keempat database. Di pemakaian sebenarnya tiap pihak memasang webnya di server sendiri. Belum ada HTTPS dan akun per karyawan, jadi jangan dibuka ke internet.

## Untuk yang mengubah kodenya

- Semua pilihan di `Mulai Sistem.bat` juga ada di terminal: `npm run mulai:besu`, `npm run mulai` (mode cadangan), `npm run password`, dan `npm run matikan`.
- Kalau aturan di kontrak diubah, pilihan 1 memasang kontrak baru dan daftar klaimnya mulai dari kosong. Klaim lama tidak dihapus: alamat kontraknya disimpan di `jaringan-besu/kontrak-<id>.json`, dan tabel lamanya dipindah ke database berawalan `arsip_`.
- Jangan hapus `jaringan-besu/kontrak.json`. Itu catatan alamat kontrak yang sedang dipakai.
- Kalau akun `root` MySQL memakai password, isi dulu `MYSQL_ROOT_PASSWORD` di terminal sebelum menyalakan sistem.

## Kalau macet

- **Port sedang dipakai program lain:** pesannya menyebut nomor port-nya. Tutup program itu, lalu ulangi.
- **Docker Desktop belum siap:** buka Docker Desktop, tunggu sampai tertulis *Engine running*, lalu ulangi. Kalau tetap gagal, pakai mode cadangan.
- **Halaman bilang blockchain atau database belum menyala:** pilih 1 lagi. Yang sudah menyala tidak diulang.
- **Keempat node belum sepakat membuat blok:** cek tanggal dan jam laptop. Kalau jamnya mundur dari blok terakhir, node menolak membuat blok baru. Betulkan jamnya, pilih 4, lalu pilih 1.
- **Lupa password:** pilih 3, lalu ketik yang baru.
- **Halaman bilang ada kesalahan di sistem:** rinciannya ada di `data/web.log`.
- **`npm` tidak dikenali:** tutup terminal, buka lagi setelah memasang Node.js. Kalau PowerShell menolak menjalankannya, pakai Command Prompt (`cmd`).
- **Versi PHP atau letak foldernya berubah:** cukup pilih 1 lagi, pengaturannya ditulis ulang sendiri.
- Jangan pindah ke Nginx. Perlindungan folder `rahasia/` memakai `.htaccess`, yang hanya dibaca Apache.

Jangan pernah mengunggah folder `rahasia/` ke GitHub. Folder itu sudah dikecualikan di `.gitignore`.
