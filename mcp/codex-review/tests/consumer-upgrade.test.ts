import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as TOML from "@iarna/toml";
import { describe, expect, it } from "vitest";
import { defaultConfig, makeTempDir, rmDir } from "./test-helpers.js";
import { RuntimeConfigStore } from "../src/runtime-config-store.js";
import { handleCcsopConfigure } from "../src/tools/ccsop-configure.js";
import { CONTROL_SURFACE_CONTRACT_V1, renderTierContract } from "../src/control-surface-contract.js";
import { createReviewProvider } from "../src/providers/factory.js";
import type { StartThreadOptions } from "../src/codex-client.js";

describe("consumer Ultra upgrade", () => {
  it.each([false, true])("preserves user files with an updated local contract=%s", async (refresh) => {
    const root = makeTempDir("ccsop-consumer-upgrade-");
    try {
      mkdirSync(join(root, ".codex-review"));
      const path = join(root, ".codex-review/config.toml");
      const config = defaultConfig();
      config.meta.repo_root = "..";
      config.meta.control_surface_schema = 1;
      config.review.codex.model = "existing-user-model";
      config.review.codex.effort = "xhigh";
      config.codex.default_effort = "high";
      const before = "# User-owned note survives upgrade\n" + TOML.stringify(config as any);
      writeFileSync(path, before);
      const userFile = join(root, "user-data.txt");
      const bytes = Buffer.from("user data\r\nkeep exact bytes\0");
      writeFileSync(userFile, bytes);
      const contractDir = join(root, ".agents/skills/sop-tier/references");
      mkdirSync(contractDir, { recursive: true });
      const contract = join(contractDir, "contract.md");
      const stale = 'Codex effort: ""|minimal|low|medium|high|xhigh|max\n';
      writeFileSync(contract, refresh ? renderTierContract("en") : stale);
      // This fixture proves machine-contract authority over the accepted vocabulary.
      // It does not simulate an agent obeying stale instructions or run sop-update's refresh.
      expect(readFileSync(contract, "utf8").includes("ultra")).toBe(refresh);
      for (const scope of ["codex-review", "codex-dispatch", "codex-default"] as const) {
        expect(CONTROL_SURFACE_CONTRACT_V1.tiers[scope].effort_values).toContain("ultra");
      }

      const initial = handleCcsopConfigure(path, { action: "status" });
      expect(initial.status?.config_valid).toBe(true);
      expect(readFileSync(path, "utf8")).toBe(before);
      for (const scope of ["codex-review", "codex-dispatch", "codex-default"] as const) {
        const oldText = readFileSync(path, "utf8");
        expect(() => handleCcsopConfigure(path, {
          action: "set-tier", scope, effort: "persistent",
          expected_config_sha256: new RuntimeConfigStore(path).inspect().sha256,
        })).toThrow(/invalid codex effort/);
        expect(readFileSync(path, "utf8")).toBe(oldText);
        handleCcsopConfigure(path, {
          action: "set-tier", scope, model: "gpt-6-astra", effort: "ultra",
          expected_config_sha256: new RuntimeConfigStore(path).inspect().sha256,
        });
      }
      const snapshot = new RuntimeConfigStore(path).loadValidated();
      expect(snapshot.config.review.codex.effort).toBe("ultra");
      expect(snapshot.config.implement.effort).toBe("ultra");
      expect(snapshot.config.codex.default_effort).toBe("ultra");
      const seen: StartThreadOptions[] = [];
      const provider = createReviewProvider({
        config: snapshot.config, workingDirectory: root, sessionsDir: join(root, "sessions"),
        codexClient: {
          async startThread(options) {
            seen.push(options);
            return { threadId: "fixture", runTurn: async () => ({ text: "ok", usage: null }) };
          },
          async resumeThread() { throw new Error("not used"); },
          async ping() {},
        },
      });
      await provider.openSession("code", "consumer-upgrade");
      expect(seen[0]).toMatchObject({ model: "gpt-6-astra", effort: "ultra" });
      expect(snapshot.config.review.claude).toEqual(config.review.claude);
      expect(snapshot.config.collaboration).toEqual(config.collaboration);
      expect(readFileSync(path, "utf8")).toContain("# User-owned note survives upgrade");
      expect(readFileSync(userFile)).toEqual(bytes);
      expect(readFileSync(contract, "utf8")).toBe(refresh ? renderTierContract("en") : stale);

      // Repair every new scope using the compatible bridge BEFORE downgrading the bundle.
      for (const scope of ["codex-review", "codex-dispatch", "codex-default"] as const) {
        handleCcsopConfigure(path, {
          action: "set-tier", scope, effort: "xhigh",
          expected_config_sha256: new RuntimeConfigStore(path).inspect().sha256,
        });
      }
      expect(readFileSync(path, "utf8")).not.toContain('"ultra"');
      expect(handleCcsopConfigure(path, { action: "status" }).status?.config_valid).toBe(true);
    } finally { rmDir(root); }
  });
});
