import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 開発サーバーが AI 向けの指示ファイル(AGENTS.md)を自動で作らないようにする。指示は CLAUDE.md で管理する
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
