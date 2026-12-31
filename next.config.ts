import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 開発サーバーが AI 向けの指示ファイル(AGENTS.md)を自動で作らないようにする。指示は CLAUDE.md で管理する
  // AWS 向けのビルドだけ、サーバーを1つのフォルダにまとめる(scripts/aws/Dockerfile)。Vercel と手元は変えない
  output: process.env.BUILD_STANDALONE === "1" ? "standalone" : undefined,
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
