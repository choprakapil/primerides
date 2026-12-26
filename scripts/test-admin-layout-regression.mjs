import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

console.log("===================================================================");
console.log("PRIMERIDES ADMIN UI DESIGN SYSTEM & LAYOUT REGRESSION CHECKS");
console.log("===================================================================\n");

let passed = 0;
let failed = 0;

function check(condition, testName, details = "") {
  if (condition) {
    console.log(`[PASS] ${testName}`);
    passed++;
  } else {
    console.error(`[FAIL] ${testName}${details ? ` — ${details}` : ""}`);
    failed++;
  }
}

const globalsCss = fs.readFileSync(path.join(rootDir, "src/app/globals.css"), "utf8");
const adminShell = fs.readFileSync(path.join(rootDir, "src/components/admin/AdminShell.tsx"), "utf8");
const adminLayout = fs.readFileSync(path.join(rootDir, "src/app/admin/layout.tsx"), "utf8");
const sidebar = fs.readFileSync(path.join(rootDir, "src/components/admin/Sidebar.tsx"), "utf8");
const adminHeader = fs.readFileSync(path.join(rootDir, "src/components/admin/AdminHeader.tsx"), "utf8");
const adminModal = fs.readFileSync(path.join(rootDir, "src/components/admin/ui/AdminModal.tsx"), "utf8");
const adminButton = fs.readFileSync(path.join(rootDir, "src/components/admin/ui/AdminButton.tsx"), "utf8");
const adminIndex = fs.readFileSync(path.join(rootDir, "src/components/admin/ui/index.ts"), "utf8");

check(
  globalsCss.includes("--admin-sidebar-width: 256px;") &&
    globalsCss.includes("--admin-sidebar-collapsed-width: 74px;") &&
    globalsCss.includes("--admin-header-height: 64px;"),
  "Canonical admin shell dimension tokens exist in globals.css"
);

check(
  globalsCss.includes("--admin-space-1: 4px;") &&
    globalsCss.includes("--admin-space-8: 32px;") &&
    globalsCss.includes("prefers-reduced-motion: reduce"),
  "Spacing scale & reduced-motion media rule exist in globals.css"
);

check(
  globalsCss.includes(".admin-main-container") &&
    globalsCss.includes("min-width: 0;") &&
    globalsCss.includes(".admin-shell-grid"),
  "Two-column CSS grid & min-width: 0 horizontal overflow protection active"
);

check(
  globalsCss.includes(".admin-data-card") &&
    globalsCss.includes(".admin-pill-bar") &&
    globalsCss.includes(".admin-filter-shell"),
  "Card-first operational surface & pill-bar CSS primitives exist"
);

check(
  adminLayout.includes("<AdminShell") &&
    adminLayout.includes("<AdminLayoutProvider>") &&
    adminShell.includes("useAdminLayout"),
  "Root admin layout wraps pages inside AdminShell with AdminLayoutContext"
);

check(
  sidebar.includes("admin-sidebar") &&
    adminShell.includes("<AdminHeader") &&
    adminShell.includes("<Sidebar") &&
    adminHeader.includes("useAdminLayout"),
  "Sidebar and AdminHeader participate cleanly in AdminShell"
);

check(
  adminButton.includes("admin-btn admin-btn-secondary") &&
    !adminButton.includes('"btn-secondary pr-btn-pill"'),
  "AdminButton secondary variant uses theme styling (not dark Bootstrap btn-secondary)"
);

check(
  adminModal.includes("max-h-") &&
    adminIndex.includes("AdminButton") &&
    adminIndex.includes("AdminModal"),
  "AdminModal viewport constraint & canonical barrel exports exist"
);

console.log("\n===================================================================");
console.log(`TOTAL CHECKS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
console.log("===================================================================");

if (failed > 0) {
  process.exit(1);
}
