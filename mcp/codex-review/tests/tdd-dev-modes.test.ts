// Contract tests for Phase 1 Task-Level Development Modes & TDD Implement Loop
// (design ccsop-tdd-dev-modes, D1-D5 + code review r1 C1/I1/I2/I3).

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../../..");

function read(relPath: string): string {
  return readFileSync(resolve(root, relPath), "utf8");
}

function methodologyTargets(filename: string): string[] {
  const producerPath = `docs/methodology/${filename}`;
  return [
    `templates/docs-scaffold/methodology/${filename}`,
    `templates/i18n/zh-CN/docs-scaffold/methodology/${filename}`,
    `templates/i18n/de-DE/docs-scaffold/methodology/${filename}`,
    ...(existsSync(resolve(root, producerPath)) ? [producerPath] : []),
  ];
}

function extractSection(
  text: string,
  startRe: RegExp,
  endRe: RegExp,
  label: string,
): string {
  const normalized = text.replace(/\r\n/g, "\n");
  const startMatch = startRe.exec(normalized);
  expect(startMatch, `${label}: missing start heading ${startRe}`).not.toBeNull();
  const afterStart = normalized.slice(startMatch!.index);
  const tail = afterStart.slice(startMatch![0].length);
  const endMatch = endRe.exec(tail);
  return endMatch
    ? afterStart.slice(0, startMatch![0].length + endMatch.index)
    : afterStart;
}

describe("TDD & task-level development modes contract (ccsop-tdd-dev-modes)", () => {
  it("declares §4.A development modes, §4.5 no-bypass precedence, causal Red vs Env Red, characterization rule, and Bug SOP coverage for both tdd & spec-tdd", () => {
    for (const path of methodologyTargets("project-delivery-sop.md")) {
      const text = read(path);
      // Preserves existing core anchors
      expect(text, path).toContain("## 4.1");
      expect(text, path).toContain("### 5.A");
      expect(text, path).toContain("### 9.A");

      // Scoped §4.A contract semantics
      const sec4A = extractSection(text, /^### 4\.A\b[^\n]*/m, /^## 4\.1\b/m, `${path} §4.A`);
      expect(sec4A, `${path} §4.A`).toContain("dev_mode");
      expect(sec4A, `${path} §4.A`).toContain("`tdd`");
      expect(sec4A, `${path} §4.A`).toContain("`spec-tdd`");
      expect(sec4A, `${path} §4.A`).toContain("`spike`");
      // D1: §4.5 triggers always map to spec-tdd with no per-task bypass
      expect(sec4A, `${path} §4.A D1 precedence`).toMatch(
        /§4\.5[^\n]*(?:spec-tdd|design pre-review|Vorprüfung)[^\n]*(?:no per-task bypass|never waives|不得绕过|不存在按任务(?:绕过|放行)|绝不能豁免|keine aufgabenbezogene Umgehung|NIEMALS außer Kraft)/i,
      );
      // D2: causal Behavioral Red (attributable to missing/incorrect target behavior)
      // vs Environmental Red (unrelated deps/toolchain/sandbox/network)
      expect(sec4A, `${path} §4.A D2 Behavioral Red`).toMatch(
        /(?:Behavioral Red|行为红|Verhaltens-Rot)[^\n]*(?:missing|incorrect|直接归因|缺失或错误|fehlend|fehlerhaft)/i,
      );
      expect(sec4A, `${path} §4.A D2 Environmental Red`).toMatch(
        /(?:Environmental Red|环境红|Umgebungs-Rot)[^\n]*(?:unrelated|toolchain|无关依赖|工具链|unabhängig|Toolchain)/i,
      );
      expect(sec4A, `${path} §4.A`).toContain("tdd-exempt:");
      // Legacy refactoring characterization rule distinguishing intended behavior from historical bugs
      expect(sec4A, `${path} §4.A characterization`).toMatch(
        /(?:characterization|表征测试|Charakterisierungstests)[^\n]*(?:historical bugs|历史缺陷|historischen Fehlern)/i,
      );

      // I1: Bug SOP (§12.1) repro-first Behavioral Red applies to BOTH tdd and spec-tdd (P0/P1 hit §4.5)
      const sec12 = extractSection(text, /^## 12\.\s[^\n]*/m, /^## 13\.\s/m, `${path} §12`);
      expect(sec12, `${path} §12 Bug SOP covers both tdd and spec-tdd`).toMatch(
        /dev_mode:\s*tdd[^\n]*spec-tdd[^\n]*(?:Behavioral Red|行为红|Verhaltens-Rot)/i,
      );
    }
  });

  it("preserves split-flow ownership (D3) in §2 and defines scoped Critical anti-weakening + shared-misunderstanding review checks (D4) in §9.A", () => {
    for (const path of methodologyTargets("claude-code-sop-collaboration.md")) {
      const text = read(path);
      expect(text, path).toContain("dev_mode");
      expect(text, path).toContain("`tdd`");
      expect(text, path).toContain("`spec-tdd`");
      expect(text, path).toContain("`spike`");

      // D3: section-scoped split-flow ownership in §2 Roles
      const sec2 = extractSection(text, /^## 2\.\s[^\n]*/m, /^## 3\.\s/m, `${path} §2`);
      expect(sec2, `${path} §2 design_owner retains contract/acceptance/closeout`).toMatch(
        /design_owner[^\n]*(?:contract|acceptance|closeout|契约|验收|Vertrag|Abnahme)/i,
      );
      expect(sec2, `${path} §2 implement_owner writes tests & implementation`).toMatch(
        /implement_owner[^\n]*(?:writes tests and implementation|编写测试与实现|Tests und Implementierung schreibt)/i,
      );

      // D4: section-scoped §9.A spec compliance checks
      const sec9A = extractSection(text, /^### 9\.A\b[^\n]*/m, /^### 9\.B\b/m, `${path} §9.A`);
      expect(sec9A, `${path} §9.A anti-shared-misunderstanding`).toMatch(
        /(?:independent examples|mirroring|独立依据|独立示例|镜像实现|unabhängigen Beispielen|Implementierungsannahmen zu spiegeln)/i,
      );
      expect(sec9A, `${path} §9.A scoped Critical anti-weakening`).toMatch(
        /(?:\.skip|`\.skip`)[^\n]*xit[^\n]*Critical/i,
      );
      expect(sec9A, `${path} §9.A permits documented obsolete/duplicate removal`).toMatch(
        /(?:obsolete|废弃|veralteter)[^\n]*(?:duplicate|重复|doppelter)[^\n]*(?:permitted|允许|zulässig)/i,
      );
      expect(sec9A, `${path} §9.A causal Red->Green`).toMatch(
        /(?:Behavioral Red|行为红|Verhaltens-Rot)[^\n]*(?:Environmental Red|环境红|Umgebungs-Rot)/i,
      );
    }
  });

  it("documents split-flow stage ownership (I2), task-local Red->Green loop, de-DE translation completeness (C1), and anti-gaming failure modes in workflow-overview.md (D5)", () => {
    for (const path of methodologyTargets("workflow-overview.md")) {
      const text = read(path);
      // I2: §1 quick-reference table preserves split-flow ownership (implement_owner implements; design_owner closes out)
      const sec1 = extractSection(text, /^## 1\.\s[^\n]*/m, /^## 2\.\s/m, `${path} §1`);
      expect(sec1, `${path} §1 quick-reference split-flow ownership`).toMatch(
        /implement_owner[^\n]*design_owner/i,
      );
      expect(sec1, `${path} §1 no stale single-driver implement+closeout`).not.toMatch(
        /driver implements \+ closes out|driver implement \+ closeout|Treiber implementiert \+ schließt aus/i,
      );

      const sec2 = extractSection(text, /^## 2\.\s[^\n]*/m, /^## 3\.\s/m, `${path} §2`);
      expect(sec2, `${path} §2`).toContain("dev_mode");
      expect(sec2, `${path} §2`).toContain("tdd");
      expect(sec2, `${path} §2`).toContain("spec-tdd");
      expect(sec2, `${path} §2`).toContain("spike");
      expect(sec2, `${path} §2`).toContain("§4.A");
      expect(sec2, `${path} §2`).toMatch(/Red.*Green|红.*绿|Rot.*Grün/i);
      // I2: stage (2) design/dev_mode owned by design_owner; stage (4)/(6) implement/self-test owned by implement_owner
      expect(sec2, `${path} §2 design_owner owns design & dev_mode`).toMatch(
        /\(2\)[\s\S]*?design_owner[\s\S]*?\(3\)/,
      );
      expect(sec2, `${path} §2 implement_owner owns implement & Red->Green`).toMatch(
        /\(4\)[\s\S]*?implement_owner[\s\S]*?\(5\)/,
      );
      expect(sec2, `${path} §2 implement_owner owns self-test`).toMatch(
        /\(6\)[^\n]*implement_owner/,
      );

      // C1: de-DE workflow step (2) prose must be German, not English copy-through
      if (path.includes("/de-DE/")) {
        expect(sec2, `${path} §2 translated German prose`).toMatch(
          /Entwurf|dev_mode-Auswahl/,
        );
        expect(sec2, `${path} §2 translated German scenarios/invariants`).toMatch(
          /Szenarien.*Invarianten/,
        );
        expect(sec2, `${path} §2 no English copy-through`).not.toContain(
          "Design & dev_mode selection",
        );
        expect(sec2, `${path} §2 no English copy-through`).not.toContain(
          "Driver locks scenarios",
        );
        expect(sec2, `${path} §2 no English copy-through`).not.toContain(
          "never waived if triggered",
        );
      }

      const sec6 = extractSection(text, /^## 6\.\s[^\n]*/m, /^## 7\.\s/m, `${path} §6`);
      expect(sec6, `${path} §6 failure modes`).toMatch(
        /(?:weakening|skipping|削弱断言|跳过测试|Abschwächung|Überspringen)[^\n]*Critical/i,
      );
    }
  });

  it("adds dev_mode, scenarios/invariants, and Red->Green evidence to design & implement plan templates without breaking branch-contract or allowlist anchors", () => {
    const designTemplates = [
      "templates/docs-scaffold/plans/_template-design.txt",
      "templates/i18n/zh-CN/docs-scaffold/plans/_template-design.txt",
      "templates/i18n/de-DE/docs-scaffold/plans/_template-design.txt",
    ];
    for (const path of designTemplates) {
      const text = read(path);
      expect(text, path).toContain("dev_mode:");
      expect(text, path).toContain("tdd");
      expect(text, path).toContain("spec-tdd");
      expect(text, path).toContain("spike");
      expect(text, path).toContain("§4.5");
      expect(text, path).toContain("tdd-exempt:");
      expect(text, path).toMatch(/Red.*Green|红.*绿|Rot.*Grün/i);
      // Preserves machine-parsed / protected anchors verbatim
      expect(text, path).toContain("## Branch contract");
      expect(text, path).toContain("## Review baseline history");
      expect(text, path).toContain("code-home:");
    }

    const implementTemplates = [
      "templates/docs-scaffold/plans/_template-implement.txt",
      "templates/i18n/zh-CN/docs-scaffold/plans/_template-implement.txt",
      "templates/i18n/de-DE/docs-scaffold/plans/_template-implement.txt",
    ];
    for (const path of implementTemplates) {
      const text = read(path);
      expect(text, path).toContain("dev_mode:");
      expect(text, path).toContain("tdd-exempt:");
      expect(text, path).toMatch(/Red.*Green|红.*绿|Rot.*Grün/i);
      expect(text, path).toContain("### 5.A");
      expect(text, path).toContain("```files");
      expect(text, path).toContain("## Branch contract");
      expect(text, path).toContain("## Review baseline history");
      expect(text, path).toContain("code-home:");
    }
  });

  it("aligns design, code, and fix review prompt templates across EN, zh-CN, and de-DE (D4)", () => {
    for (const prefix of [
      "templates/review-prompts",
      "templates/i18n/zh-CN/review-prompts",
      "templates/i18n/de-DE/review-prompts",
    ]) {
      const designTpl = read(`${prefix}/design-review.md.tpl`);
      expect(designTpl, `${prefix}/design-review.md.tpl`).toContain("dev_mode");
      expect(designTpl, `${prefix}/design-review.md.tpl`).toContain("spec-tdd");
      expect(designTpl, `${prefix}/design-review.md.tpl`).toContain("§4.5");
      expect(designTpl, `${prefix}/design-review.md.tpl`).toContain("spike");

      const codeTpl = read(`${prefix}/code-review.md.tpl`);
      expect(codeTpl, `${prefix}/code-review.md.tpl`).toContain("Critical");
      expect(codeTpl, `${prefix}/code-review.md.tpl`).toMatch(/\.skip|xit/);
      expect(codeTpl, `${prefix}/code-review.md.tpl`).toMatch(
        /obsolete|duplicate|废弃|重复|veraltet|doppelt/i,
      );
      expect(codeTpl, `${prefix}/code-review.md.tpl`).toMatch(
        /independent|mirroring|镜像|独立|unabhängig|spiegeln/i,
      );
      expect(codeTpl, `${prefix}/code-review.md.tpl`).toMatch(
        /Red.*Green|红.*绿|Rot.*Grün/i,
      );

      const fixTpl = read(`${prefix}/fix-review.md.tpl`);
      expect(fixTpl, `${prefix}/fix-review.md.tpl`).toContain("Critical");
      expect(fixTpl, `${prefix}/fix-review.md.tpl`).toMatch(
        /weakening|skipping|削弱断言|跳过测试|Abschwächung|Überspringen/i,
      );
      expect(fixTpl, `${prefix}/fix-review.md.tpl`).toMatch(
        /regression|回归|Regression/i,
      );
    }
  });

  it("documents all three modes, task-level Red->Green convergence, and anti-gaming review in all three READMEs and points project-sop skills to §4.A (D5)", () => {
    for (const readmePath of ["README.md", "README.zh-CN.md", "README.de-DE.md"]) {
      const text = read(readmePath);
      expect(text, readmePath).toContain("`tdd`");
      expect(text, readmePath).toContain("`spec-tdd`");
      expect(text, readmePath).toContain("`spike`");
      expect(text, readmePath).toMatch(/Red.*Green|红.*绿|Rot.*Grün/i);
      expect(text, readmePath).toMatch(
        /weakening|anti-gaming|削弱断言|Abschwächung/i,
      );
    }

    const skillPaths = [
      "skills/project-sop/SKILL.md",
      "templates/codex-scaffold/skills/project-sop/SKILL.md",
      "templates/i18n/zh-CN/codex-scaffold/skills/project-sop/SKILL.md",
      "templates/i18n/de-DE/codex-scaffold/skills/project-sop/SKILL.md",
      ...(existsSync(resolve(root, ".agents/skills/project-sop/SKILL.md"))
        ? [".agents/skills/project-sop/SKILL.md"]
        : []),
    ];
    for (const skillPath of skillPaths) {
      const text = read(skillPath);
      expect(text, skillPath).toContain("§4.A");
    }
  });
});
