import { readFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { describe, it, expect } from "vitest";
import { HOST_SURFACE_CONTRACT_V1 } from "../src/control-surface-contract.js";

const root = resolve(import.meta.dirname, "../../..");
const read = (p: string) => readFileSync(resolve(root, p), "utf8");
const json = (p: string) => JSON.parse(read(p));

describe("Codex native package closure", () => {
  it("selects only the native lifecycle skills and shares released identity with Claude", () => {
    const native = json(".codex-plugin/plugin.json");
    const claude = json(".claude-plugin/plugin.json");
    const contract = HOST_SURFACE_CONTRACT_V1.codex_plugin;
    expect(native.name).toBe(claude.name);
    expect(native.version).toBe(claude.version);
    expect(native.skills).toBe(`./${contract.skills_root}/`);
    expect(native.mcpServers).toEqual({});
    const skills = readdirSync(resolve(root, native.skills), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && existsSync(resolve(root, native.skills, entry.name, "SKILL.md")))
      .map((entry) => entry.name).sort();
    expect(skills).toEqual([...contract.required_entries].sort());
    expect(skills.filter((name) => HOST_SURFACE_CONTRACT_V1.codex_skills.required_entries.includes(name as never))).toEqual([]);
  });

  it("resolves every native skill reference inside the released package", () => {
    for (const name of HOST_SURFACE_CONTRACT_V1.codex_plugin.required_entries) {
      const path = `codex-skills/${name}/SKILL.md`;
      const text = read(path);
      expect(text).toMatch(new RegExp(`^---\\nname: ${name}\\ndescription: .+\\n---\\n`));
      for (const [, target] of text.matchAll(/\]\(([^)]+)\)/g)) {
        const resolved = resolve(root, dirname(path), target);
        expect(resolved.startsWith(root + "/")).toBe(true);
        expect(existsSync(resolved), resolved).toBe(true);
      }
      expect(existsSync(resolve(root, `commands/${name}.md`))).toBe(true);
    }
  });

  it("offers one root catalog entry for the shared package", () => {
    const marketplace = json(".claude-plugin/marketplace.json");
    const entries = marketplace.plugins.filter((entry: { name: string }) => entry.name === "ccsop");
    expect(entries).toHaveLength(1);
    expect(entries[0].source).toBe("./");
    expect(HOST_SURFACE_CONTRACT_V1.codex_plugin.minimum_codex_cli).toBe("0.157.1");
    expect(HOST_SURFACE_CONTRACT_V1.codex_skills.minimum_codex_cli).toBe("0.145.0-alpha.2");
  });
});
