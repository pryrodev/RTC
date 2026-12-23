import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  output: "standalone",
  allowedDevOrigins: ["*.ngrok-free.app"],
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
      };
      config.resolve.alias = {
        ...config.resolve.alias,
        "ort.bundle.min.mjs$": path.join(process.cwd(), "public", "ocr-runtime", "onnx", "ort.bundle.min.mjs"),
      };
    }
    return config;
  },
};

export default nextConfig;
