-- Isi database SATU pihak. Dibuat skrip/database.php, satu database untuk satu pihak.
-- Tabel klaim, part, dokumen, riwayat, dan vendor hanya salinan dari blockchain, jadi bisa disalin ulang kapan saja.
-- Nilai rupiah berupa teks, karena blockchain boleh mencatat angka yang lebih besar dari tipe angka MySQL.

CREATE TABLE penanda (
  nama VARCHAR(20) NOT NULL PRIMARY KEY,
  nilai VARCHAR(40) NOT NULL
) DEFAULT CHARSET = ascii COLLATE = ascii_bin COMMENT = 'Jaringan yang dipakai, dan blok terakhir yang sudah disalin';

CREATE TABLE klaim (
  id CHAR(66) NOT NULL PRIMARY KEY COMMENT 'Nomor acak klaim di blockchain',
  bengkel CHAR(42) NOT NULL COMMENT 'Alamat blockchain bengkel',
  asuransi CHAR(42) NOT NULL COMMENT 'Alamat blockchain asuransi',
  adjuster CHAR(42) NOT NULL COMMENT 'Alamat blockchain adjuster',
  status TINYINT UNSIGNED NOT NULL COMMENT '1 diajukan, 2 disurvei, 3 estimasi ditolak, 4 SPK terbit, 5 tambahan diajukan, 6 menunggu verifikasi, 7 perlu revisi, 8 terverifikasi, 9 klaim ditolak',
  jumlah_part INT UNSIGNED NOT NULL,
  part_selesai INT UNSIGNED NOT NULL COMMENT 'Sudah terpasang atau dibatalkan',
  nilai_estimasi VARCHAR(78) NOT NULL,
  nilai_disetujui VARCHAR(78) NOT NULL COMMENT 'Nilai SPK ditambah estimasi tambahan yang disetujui',
  nilai_tagihan VARCHAR(78) NOT NULL,
  nilai_tambahan VARCHAR(78) NOT NULL COMMENT 'Tambahan yang belum diputuskan asuransi',
  part_tambahan INT UNSIGNED NOT NULL,
  nilai_dibatalkan VARCHAR(78) NOT NULL COMMENT 'Harga part yang dibatalkan, tidak boleh ditagih'
) DEFAULT CHARSET = ascii COLLATE = ascii_bin COMMENT = 'Salinan blockchain: keadaan terakhir tiap klaim';

CREATE TABLE part (
  klaim_id CHAR(66) NOT NULL,
  baris INT UNSIGNED NOT NULL COMMENT 'Urutan di SPK, mulai dari 0',
  vendor CHAR(42) NOT NULL COMMENT 'Alamat blockchain vendor',
  status TINYINT UNSIGNED NOT NULL COMMENT '0 disetujui, 1 dipesan, 2 dikirim, 3 diterima, 4 terpasang, 5 dibatalkan',
  unit CHAR(66) NOT NULL COMMENT 'Hash kode di label barang',
  harga VARCHAR(78) NOT NULL,
  PRIMARY KEY (klaim_id, baris),
  FOREIGN KEY (klaim_id) REFERENCES klaim (id) ON DELETE CASCADE
) DEFAULT CHARSET = ascii COLLATE = ascii_bin COMMENT = 'Salinan blockchain: perjalanan tiap part';

CREATE TABLE dokumen (
  hash CHAR(66) NOT NULL PRIMARY KEY COMMENT 'Sidik jari SHA-256 dari isi berkas',
  klaim_id CHAR(66) NOT NULL,
  jenis TINYINT UNSIGNED NOT NULL COMMENT '0 data klaim, 1 foto kerusakan, 2 hasil survei, 3 SPK, 4 pesanan part, 5 surat jalan, 6 foto pasang, 7 foto produksi, 8 bukti selesai, 9 hasil verifikasi, 10 estimasi tambahan',
  oleh CHAR(42) NOT NULL COMMENT 'Alamat blockchain yang mencatat',
  waktu BIGINT NOT NULL COMMENT 'Detik sejak 1 Januari 1970',
  urutan BIGINT NOT NULL,
  FOREIGN KEY (klaim_id) REFERENCES klaim (id) ON DELETE CASCADE
) DEFAULT CHARSET = ascii COLLATE = ascii_bin COMMENT = 'Salinan blockchain: sidik jari semua berkas';

CREATE TABLE riwayat (
  kunci VARCHAR(90) NOT NULL PRIMARY KEY COMMENT 'Nomor transaksi dan urutan catatannya',
  klaim_id CHAR(66) NOT NULL,
  isi VARCHAR(100) NOT NULL,
  baris INT UNSIGNED COMMENT 'Part yang berubah. Kosong kalau yang berubah klaimnya',
  status TINYINT UNSIGNED COMMENT 'Status klaim atau part setelahnya. Kosong untuk catatan berkas',
  oleh CHAR(42) NOT NULL COMMENT 'Alamat blockchain yang mencatat',
  waktu BIGINT NOT NULL COMMENT 'Detik sejak 1 Januari 1970',
  blok BIGINT NOT NULL,
  tx CHAR(66) NOT NULL COMMENT 'Nomor transaksi di blockchain',
  urutan BIGINT NOT NULL,
  FOREIGN KEY (klaim_id) REFERENCES klaim (id) ON DELETE CASCADE
) DEFAULT CHARSET = ascii COLLATE = ascii_bin COMMENT = 'Salinan blockchain: siapa melakukan apa dan kapan';

CREATE TABLE vendor (
  alamat CHAR(42) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY COMMENT 'Alamat blockchain vendor',
  nama VARCHAR(60) NOT NULL,
  status TINYINT UNSIGNED NOT NULL COMMENT '1 menunggu asuransi, 2 aktif'
) DEFAULT CHARSET = utf8mb4 COMMENT = 'Salinan blockchain: vendor part';

CREATE TABLE berkas (
  hash CHAR(66) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY COMMENT 'Sidik jari SHA-256, sekaligus nama berkasnya di folder data',
  nama VARCHAR(255) NOT NULL COMMENT 'Nama asli waktu diunggah',
  mime VARCHAR(100) NOT NULL
) DEFAULT CHARSET = utf8mb4 COMMENT = 'Berkas yang tersimpan di komputer pihak ini';

CREATE TABLE pendaftaran (
  alamat CHAR(42) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY COMMENT 'Alamat blockchain calon vendor',
  nama VARCHAR(60) NOT NULL,
  waktu BIGINT NOT NULL
) DEFAULT CHARSET = utf8mb4 COMMENT = 'Calon vendor yang belum dicocokkan adjuster';

CREATE TABLE gagal_masuk (
  waktu BIGINT NOT NULL
) COMMENT = 'Percobaan password yang salah dalam satu menit terakhir';
