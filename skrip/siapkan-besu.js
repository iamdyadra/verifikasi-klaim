// Membuat berkas jaringan Besu: genesis, kunci node, daftar izin, dan docker-compose.
// Empat node (satu per anggota) adalah jumlah minimum supaya QBFT tahan satu node bermasalah.
import fs from "node:fs";
import path from "node:path";
import { ethers } from "ethers";
import { AKAR, ANGGOTA } from "./config.js";
import { siapkanRahasia } from "./rahasia.js";

const VERSI_BESU = "26.12.0";
// Empat node di satu laptop berebut prosesor waktu dinyalakan. Setelan Java ini membuat nyalanya sekitar dua kali lebih cepat dan RAM-nya lebih hemat.
const SETELAN_JAVA = "-Xmx512m -XX:TieredStopAtLevel=1 -XX:+UseSerialGC";
const folder = path.join(AKAR, "jaringan-besu");
if (fs.existsSync(folder)) {
  console.log("Folder jaringan-besu sudah ada, tidak ditimpa. Kalau mau mulai dari nol, matikan jaringan lalu hapus folder itu dan jaringan.json.");
  process.exit(0);
}

const rahasia = siapkanRahasia();
const node = Object.keys(ANGGOTA).map((id, i) => {
  const kunci = new ethers.SigningKey(rahasia.anggota[id].kunciNode);
  const ip = `172.28.5.${11 + i}`;
  return { id, ip, portRpc: 8545 + i, kunci: kunci.privateKey, validator: ethers.computeAddress(kunci), enode: `enode://${kunci.publicKey.slice(4)}@${ip}:30303` };
});

const genesis = {
  config: {
    chainId: 20261, homesteadBlock: 0, eip150Block: 0, eip155Block: 0, eip158Block: 0, byzantiumBlock: 0,
    constantinopleBlock: 0, petersburgBlock: 0, istanbulBlock: 0, berlinBlock: 0, londonBlock: 0,
    zeroBaseFee: true, // transaksi gratis, tidak perlu crypto
    qbft: { blockperiodseconds: 2, epochlength: 30000, requesttimeoutseconds: 4 },
  },
  nonce: "0x0", timestamp: "0x0", gasLimit: "0x1fffffffffffff", difficulty: "0x1",
  mixHash: "0x63746963616c2062797a616e74696e65206661756c7420746f6c6572616e6365",
  coinbase: ethers.ZeroAddress, alloc: {},
  // Daftar validator awal ditulis di blok pertama.
  extraData: ethers.encodeRlp([ethers.ZeroHash, node.map((n) => n.validator), [], "0x", []]),
};

const tulis = (nama, isi) => {
  const tujuan = path.join(folder, nama);
  fs.mkdirSync(path.dirname(tujuan), { recursive: true });
  fs.writeFileSync(tujuan, typeof isi === "string" ? isi : JSON.stringify(isi, null, 2));
};

tulis("genesis.json", genesis);
tulis("static-nodes.json", node.map((n) => n.enode));
// Hanya node dan akun di daftar ini yang boleh ikut. Inilah arti "permissioned".
tulis("permissions_config.toml", [
  `nodes-allowlist=${JSON.stringify(node.map((n) => n.enode))}`,
  `accounts-allowlist=${JSON.stringify(Object.keys(ANGGOTA).map((id) => new ethers.Wallet(rahasia.anggota[id].kunci).address))}`,
].join("\n") + "\n");
for (const n of node) tulis(`kunci/${n.id}`, n.kunci.slice(2));

tulis("docker-compose.yml", `name: klaim
services:
${node.map((n) => `  ${n.id}:
    image: hyperledger/besu:${VERSI_BESU}
    user: root
    restart: unless-stopped
    environment: { BESU_OPTS: "${SETELAN_JAVA}" }
    command:
      - --data-path=/opt/besu/data
      - --genesis-file=/config/genesis.json
      - --node-private-key-file=/config/kunci/${n.id}
      - --static-nodes-file=/config/static-nodes.json
      - --permissions-nodes-config-file-enabled
      - --permissions-accounts-config-file-enabled
      - --p2p-host=${n.ip}
      - --discovery-enabled=false
      - --min-gas-price=0
      - --sync-mode=FULL
      - --data-storage-format=FOREST
      - --rpc-http-enabled
      - --rpc-http-host=0.0.0.0
      - --rpc-http-api=ETH,NET,WEB3,QBFT
      - --host-allowlist=localhost,127.0.0.1
    volumes:
      - ./genesis.json:/config/genesis.json:ro
      - ./static-nodes.json:/config/static-nodes.json:ro
      - ./kunci/${n.id}:/config/kunci/${n.id}:ro
      - ./permissions_config.toml:/opt/besu/data/permissions_config.toml
      - ${n.id}:/opt/besu/data
    ports: ["127.0.0.1:${n.portRpc}:8545"]
    networks: { konsorsium: { ipv4_address: ${n.ip} } }`).join("\n")}
networks:
  konsorsium: { ipam: { config: [{ subnet: 172.28.5.0/24 }] } }
volumes:
${node.map((n) => `  ${n.id}:`).join("\n")}
`);
console.log("Jaringan siap. Lanjut: npm run besu:nyala, lalu npm run mulai:besu");
