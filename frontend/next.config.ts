import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  // Para a imagem Docker da instancia estavel (frontend/Dockerfile). Nao
  // muda o `next dev`.
  output: "standalone",
};

export default nextConfig;
