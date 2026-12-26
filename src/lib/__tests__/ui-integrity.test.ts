import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";

function getAllTsxFiles(dir: string, list: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (fs.statSync(full).isDirectory()) {
      getAllTsxFiles(full, list);
    } else if (entry.endsWith(".tsx")) {
      list.push(full);
    }
  }
  return list;
}

describe("Web UI & Accessibility Integrity", () => {
  it("ensures every <img> tag across src/ includes an explicit alt attribute", () => {
    const files = getAllTsxFiles(path.join(process.cwd(), "src"));
    const violations: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      const imgRegex = /<img\b([^>]*?)(\/?>)/g;
      let match: RegExpExecArray | null;
      while ((match = imgRegex.exec(content)) !== null) {
        if (!/\balt\s*=/i.test(match[1])) {
          violations.push(path.relative(process.cwd(), file));
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it("ensures AboutStorySection renders separated intro showcase and Mission/Vision without trustbar-section", () => {
    const aboutStoryPath = path.join(process.cwd(), "src/components/AboutStorySection.tsx");
    const content = fs.readFileSync(aboutStoryPath, "utf8");

    expect(content).toContain("aboutStorySection");
    expect(content).toContain("aboutMissionVisionSection");
    expect(content).toContain("Explore Fleet");
    expect(content).toContain("Contact Us");
    expect(content).toContain("section-title-large");
    expect(content).not.toContain("trustbar-section");
  });
});
