import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { localDatabase, query } from "../src/server/db.mjs";
import { exportReport } from "../src/server/reports.mjs";

test("local setup persists entries across starts and generates a local download", async () => {
  const previous = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), "accounting-local-"));
  try {
    process.chdir(dir);
    process.env.NODE_ENV = "development";
    await import("../scripts/local-test.mjs");
    await query("UPDATE accounting_history SET amount = 12345");
    await import("../scripts/local-test.mjs?restart");
    const rows = await query("SELECT date, amount FROM accounting_history");
    assert.equal(rows.length, 1);
    assert.equal(rows[0].amount, 12345);
    const { url } = await exportReport("export_xml", rows[0].date, []);
    assert.match(url, /^\/api\/local-reports\//);
    const [file] = await query("SELECT body FROM local_report WHERE id = ?", [url.split("/").pop()]);
    assert.match(Buffer.from(file.body).toString(), /<amount>12345<\/amount>/);
    process.env.NODE_ENV = "production";
    assert.equal(localDatabase(), false);
  } finally {
    process.chdir(previous);
    rmSync(dir, { recursive: true, force: true });
  }
});
