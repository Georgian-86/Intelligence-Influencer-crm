import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: { unoptimized: true },
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
  webpack: (config) => {
    // Vercel builds intermittently crash inside webpack's WebAssembly xxhash64 ("WasmHash.update:
    // Cannot read properties of undefined (reading 'length')"), on both Node 22 and 26. Hash with
    // Node's built-in crypto instead so the wasm hasher is never used.
    config.output = { ...config.output, hashFunction: "sha256" };
    return config;
  },
};

export default nextConfig;
