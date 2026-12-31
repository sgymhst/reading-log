// scripts/deploy.ps1 と、AWS 向けの版の指定を確かめる。AWS には接続しない
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// 手元(Windows)は Windows PowerShell、CI(Ubuntu)は PowerShell 7
const shell = process.platform === "win32" ? "powershell" : "pwsh";

// terraform を偽物に差し替えて deploy.ps1 を実行する。
// 偽物は使われた profile を書き出して失敗するので、ビルドや AWS への操作の前で止まる
function runDeploy(current: string | undefined, args = "") {
  const env = { ...process.env };
  delete env.AWS_PROFILE;
  if (current !== undefined) env.AWS_PROFILE = current;

  const command = [
    "function terraform { [Console]::WriteLine('DURING=' + $env:AWS_PROFILE); $global:LASTEXITCODE = 1 }",
    `try { & '${resolve("scripts/deploy.ps1")}' ${args} } catch {}`,
    "[Console]::WriteLine('AFTER=' + $env:AWS_PROFILE)",
  ].join("; ");
  const result = spawnSync(shell, ["-NoProfile", "-NonInteractive", "-Command", command], { env, encoding: "utf8" });

  return {
    during: /^DURING=(.*?)\r?$/m.exec(result.stdout)?.[1],
    after: /^AFTER=(.*?)\r?$/m.exec(result.stdout)?.[1],
  };
}

describe("deploy.ps1 が使う AWS の profile", { timeout: 30_000 }, () => {
  it.each([
    ["-AwsProfile の指定を優先する", "from-env", "-AwsProfile from-arg", "from-arg"],
    ["指定が無ければ AWS_PROFILE を使う", "from-env", "", "from-env"],
    ["どちらも無ければ既定の profile を使う", undefined, "", "schedule-app-tf"],
  ])("%s", (_label, current, args, expected) => {
    expect(runDeploy(current, args).during).toBe(expected);
  });

  it.each([
    ["指定されていた値", "from-env"],
    ["指定なし", undefined],
  ])("終了後は AWS_PROFILE を元に戻す(%s)", (_label, current) => {
    expect(runDeploy(current, "-AwsProfile from-arg").after).toBe(current ?? "");
  });
});

describe("Node.js の版", () => {
  it("ビルドする版(Dockerfile)と、EC2 で動かす版(variables.tf)が一致する", () => {
    const built = /^FROM node:(\d+\.\d+\.\d+)-/m.exec(readFileSync("scripts/aws/Dockerfile", "utf8"))?.[1];
    const run = /variable "node_version" \{[^}]*?default\s*=\s*"([^"]+)"/.exec(
      readFileSync("infra/app/variables.tf", "utf8"),
    )?.[1];

    expect(built).toBeDefined();
    expect(run).toBe(built);
  });
});
