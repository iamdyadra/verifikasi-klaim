import { fileURLToPath } from "node:url";
import { defineConfig } from "hardhat/config";
import mochaEthers from "@nomicfoundation/hardhat-toolbox-mocha-ethers";

export default defineConfig({
  plugins: [mochaEthers],
  paths: { tests: { mocha: "./uji/kontrak" } },
  solidity: {
    version: "0.8.30",
    // Compiler diambil dari paket npm "solc", jadi tidak perlu unduhan terpisah.
    path: fileURLToPath(new URL("./node_modules/solc/soljson.js", import.meta.url)),
    settings: {
      optimizer: { enabled: true, runs: 200 },
      evmVersion: "london", // disamakan dengan genesis jaringan Besu
    },
  },
});
