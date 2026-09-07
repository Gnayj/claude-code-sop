import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../../..");
const templateId = "templates/gitattributes-block.txt";
const checker = join(root, "commands/lib/check-gitattributes.mjs");
const template = readFileSync(join(root, templateId));
const sha = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "ccsop-attrs-"));
  dirs.push(dir);
  mkdirSync(join(dir, ".ccsop"));
  const bytes = Buffer.concat([Buffer.from("*.bin binary\n# User rule\n\n"), template, Buffer.from("*.custom -text\n")]);
  const entry = {
    template_id: templateId, path: ".gitattributes", owner: "ccsop", version: "0.3.2",
    language: "en", translation_source: "none(en)", source_sha: sha(template), rendered_sha: sha(bytes),
  };
  const manifest = { files: [entry] };
  const save = () => writeFileSync(join(dir, ".ccsop/manifest.json"), JSON.stringify(manifest));
  writeFileSync(join(dir, ".gitattributes"), bytes);
  save();
  return { dir, bytes, entry, manifest, save };
}

function run(dir: string, program = checker) {
  const result = spawnSync(process.execPath, [program, dir], { cwd: tmpdir(), encoding: "utf8" });
  expect(result.error).toBeUndefined();
  return { code: result.status, body: JSON.parse(result.stdout) };
}

describe("shipped attributes provenance postcondition", () => {
  it("hashes every consumer byte with CRLF normalization and performs no writes", () => {
    const f = fixture();
    const normalized = Buffer.concat([Buffer.from([0x23, 0x20, 0xff, 0x0a]), f.bytes]);
    const raw = Buffer.from(normalized.toString("latin1").replaceAll("\n", "\r\n"), "latin1");
    writeFileSync(join(f.dir, ".gitattributes"), raw);
    f.entry.rendered_sha = sha(normalized);
    f.save();
    const before = readFileSync(join(f.dir, ".ccsop/manifest.json"));
    expect(run(f.dir)).toMatchObject({ code: 0, body: { ok: true, status: "up-to-date", raw_sha: sha(normalized) } });
    expect(readFileSync(join(f.dir, ".gitattributes"))).toEqual(raw);
    expect(readFileSync(join(f.dir, ".ccsop/manifest.json"))).toEqual(before);
  });

  it("rejects the native acceptance failure instead of accepting a block-only baseline", () => {
    const f = fixture();
    f.entry.template_id = "gitattributes-block";
    f.entry.rendered_sha = sha(template);
    f.save();
    const result = run(f.dir);
    expect(result.code).toBe(1);
    expect(result.body.errors).toEqual(expect.arrayContaining([
      "noncanonical template_id; repair with /sop-update",
      "rendered_sha differs from complete LF-normalized raw file",
    ]));
    expect(readFileSync(join(f.dir, ".gitattributes"))).toEqual(f.bytes);
  });

  it("detects edits outside the block and a mismatched block even with a fresh raw baseline", () => {
    const f = fixture();
    writeFileSync(join(f.dir, ".gitattributes"), Buffer.concat([f.bytes, Buffer.from("*.extra binary\n")]));
    expect(run(f.dir).body.errors).toContain("rendered_sha differs from complete LF-normalized raw file");
    const changed = Buffer.from(f.bytes.toString().replace("docs/** text=auto eol=lf", "docs/** -text"));
    writeFileSync(join(f.dir, ".gitattributes"), changed);
    f.entry.rendered_sha = sha(changed);
    f.save();
    expect(run(f.dir)).toMatchObject({ code: 1, body: { errors: ["managed block differs from canonical template"] } });
  });

  it("rejects duplicate provenance and malformed blocks, and preserves explicit overlays", () => {
    const f = fixture();
    f.manifest.files.push({ ...f.entry, path: "./.gitattributes" });
    f.save();
    expect(run(f.dir).code).toBe(1);
    f.manifest.files.pop();
    const broken = Buffer.concat([f.bytes, Buffer.from("# ccsop:end\n")]);
    writeFileSync(join(f.dir, ".gitattributes"), broken);
    f.entry.rendered_sha = sha(broken);
    f.save();
    expect(run(f.dir).body.errors).toContain("expected one complete ccsop attributes block");
    f.entry.owner = "overlay";
    f.save();
    expect(run(f.dir)).toEqual({ code: 0, body: { ok: true, status: "preserved (overlay)" } });
    expect(readFileSync(join(f.dir, ".gitattributes"))).toEqual(broken);
  });

  it("runs from the shipped command/template files without maintainer scripts or dependencies", () => {
    const f = fixture();
    const exported = join(f.dir, "plugin export");
    mkdirSync(join(exported, "commands/lib"), { recursive: true });
    mkdirSync(join(exported, "templates"));
    const copiedChecker = join(exported, "commands/lib/check-gitattributes.mjs");
    copyFileSync(checker, copiedChecker);
    copyFileSync(join(root, templateId), join(exported, templateId));
    expect(run(f.dir, copiedChecker)).toMatchObject({ code: 0, body: { ok: true } });
  });

  it("rejects each neutral-field drift with otherwise valid provenance without changing the entry", () => {
    for (const drift of [{ language: "de-DE" }, { translation_source: "maintained" }, { translation_source_sha: sha(template) }]) {
      const f = fixture();
      Object.assign(f.entry, drift);
      f.save();
      const before = readFileSync(join(f.dir, ".ccsop/manifest.json"));
      expect(run(f.dir)).toMatchObject({ code: 1, body: { errors: [".gitattributes must retain language-neutral provenance"] } });
      expect(readFileSync(join(f.dir, ".gitattributes"))).toEqual(f.bytes);
      expect(readFileSync(join(f.dir, ".ccsop/manifest.json"))).toEqual(before);
    }
  });

  it("rejects an invalid owner without changing otherwise valid file or manifest bytes", () => {
    const f = fixture();
    f.entry.owner = "corrupt-owner";
    f.save();
    const before = readFileSync(join(f.dir, ".ccsop/manifest.json"));
    expect(run(f.dir)).toMatchObject({ code: 1, body: { errors: ["owner must be ccsop or an explicit overlay"] } });
    expect(readFileSync(join(f.dir, ".gitattributes"))).toEqual(f.bytes);
    expect(readFileSync(join(f.dir, ".ccsop/manifest.json"))).toEqual(before);
  });

  it("fails read-only when directly called for an untracked file, which commands must preserve and skip", () => {
    const f = fixture();
    f.manifest.files.length = 0;
    f.save();
    const before = readFileSync(join(f.dir, ".ccsop/manifest.json"));
    expect(run(f.dir)).toMatchObject({ code: 1, body: { errors: ["expected one unambiguous .gitattributes manifest entry"] } });
    expect(readFileSync(join(f.dir, ".gitattributes"))).toEqual(f.bytes);
    expect(readFileSync(join(f.dir, ".ccsop/manifest.json"))).toEqual(before);
  });
});
