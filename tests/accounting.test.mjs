import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { pbkdf2Sync } from "node:crypto";
import ExcelJS from "exceljs";
import { endpoint } from "../src/server/db.mjs";
import { tokenEndpoint } from "../src/server/auth.mjs";
import { historyEndpoint } from "../src/server/history.mjs";
import { validDate, weekNumber } from "../src/server/calendar.mjs";
import { xmlReport, weekReport, dimodeReport } from "../src/server/reports.mjs";

test("Django account, JWT lifecycle, history operations and active gate on SQLite", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const [key, value] of Object.entries({
    JWT_SIGNING_KEY: "test-key-for-an-isolated-test-only-1234",
    CLOUDFLARE_ACCOUNT_ID: "test",
    CLOUDFLARE_DATABASE_ID: "test",
    CLOUDFLARE_TOKEN: "test",
  }))
    process.env[key] = value;
  db.exec(`CREATE TABLE auth_user (id INTEGER PRIMARY KEY, username TEXT, password TEXT, is_active INTEGER);
    CREATE TABLE accounting_status (name TEXT, is_active INTEGER);
    INSERT INTO accounting_status VALUES ('활성', 1);
    CREATE TABLE accounting_history (id INTEGER PRIMARY KEY, name TEXT, category TEXT, amount INTEGER, date TEXT, deleted TEXT, UNIQUE(category,name,date));`);
  db.prepare("INSERT INTO auth_user VALUES (1,?,?,1)").run(
    "tester",
    "pbkdf2_sha256$1000$salt$" +
      pbkdf2Sync("password", "salt", 1000, 32, "sha256").toString("base64"),
  );
  const d1Fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(
      url,
      "https://api.cloudflare.com/client/v4/accounts/test/d1/database/test/query",
    );
    const { sql, params } = JSON.parse(options.body);
    try {
      const results = db.prepare(sql).all(...params);
      return Response.json({
        success: true,
        result: [{ success: true, results }],
      });
    } catch (err) {
      return Response.json(
        { success: false, errors: [{ message: err.message }] },
        { status: 400 },
      );
    }
  });
  let access;
  async function call(handler, action, method = "GET", body = {}, query = {}) {
    const res = {
      code: 200,
      setHeader() {},
      status(n) {
        this.code = n;
        return this;
      },
      json(value) {
        this.value = value;
      },
      end() {},
    };
    await endpoint(handler)(
      {
        method,
        body,
        query: { action: action ? [action] : [], ...query },
        headers: access ? { authorization: "Bearer " + access } : {},
      },
      res,
    );
    return res;
  }
  const history = (...args) => call(historyEndpoint, ...args);
  const token = (path, body) => call(tokenEndpoint, path, "POST", body);
  assert.equal((await history("")).code, 401);
  const cameraEntry = { name: "카메라", category: "감사", amount: 1000, date: "2026-02-01" };
  assert.equal((await history("camera-entry")).value, true);
  const beforeCameraSave = d1Fetch.mock.callCount();
  assert.equal((await history("camera-entry", "POST", cameraEntry)).code, 201);
  assert.equal(d1Fetch.mock.callCount() - beforeCameraSave, 1);
  assert.equal((await history("camera-entry", "POST", { ...cameraEntry, amount: -1 })).code, 400);
  assert.equal((await history("", "POST", cameraEntry)).code, 401);
  assert.equal((await history("camera-entry", "PUT", cameraEntry)).code, 401);
  assert.equal((await history("get_items")).code, 401);
  db.exec("UPDATE accounting_status SET is_active=0");
  assert.equal((await history("camera-entry")).value, false);
  assert.equal((await history("camera-entry", "POST", cameraEntry)).code, 403);
  db.exec("UPDATE accounting_status SET is_active=1");
  assert.equal(
    (await token("", { username: "tester", password: "wrong" })).code,
    401,
  );
  const login = await token("", { username: "tester", password: "password" });
  assert.equal(login.code, 200);
  access = login.value.access;
  assert.equal((await token("verify", { token: access })).code, 200);
  assert.equal((await token("refresh", { refresh: access })).code, 401);
  assert.equal(
    (await token("refresh", { refresh: login.value.refresh })).code,
    200,
  );
  // Production D1: integer id and text is_active='t'.
  db.exec("UPDATE auth_user SET is_active='t'; UPDATE accounting_status SET is_active='t'");
  const types = db.prepare("SELECT typeof(id) AS id_type, typeof(is_active) AS active_type, is_active FROM auth_user").get();
  assert.deepEqual({...types}, {id_type:"integer", active_type:"text", is_active:"t"});
  const imported = await token("", {username:"tester", password:"password"});
  assert.equal(imported.code, 200);
  access = imported.value.access;
  assert.equal((await token("verify", {token:access})).code, 200);
  const refreshed = await token("refresh", {refresh:imported.value.refresh});
  assert.equal(refreshed.code, 200);
  assert.equal((await token("verify", {token:refreshed.value.access})).code, 200);
  db.exec("UPDATE auth_user SET is_active='f'");
  assert.equal((await history("is_active")).code, 401);
  assert.equal((await history("", "POST", cameraEntry)).code, 401);
  assert.equal((await history("get_items")).code, 401);
  assert.equal((await token("", {username:"tester", password:"password"})).code, 401);
  assert.equal((await token("verify", {token:access})).code, 401);
  assert.equal((await token("refresh", {refresh:imported.value.refresh})).code, 401);
  db.exec("UPDATE auth_user SET is_active='t'");
  const entry = {
    name: "김",
    category: "감사",
    date: "2026-03-01",
    amount: 1200,
  };
  assert.equal((await history("", "POST", { ...entry, amount: -1 })).code, 400);
  const beforeSave = d1Fetch.mock.callCount();
  const saved = await history("", "POST", entry);
  assert.equal(saved.code, 201);
  assert.equal(d1Fetch.mock.callCount() - beforeSave, 2);
  const id = saved.value.id;
  const beforeDetail = d1Fetch.mock.callCount();
  assert.deepEqual((await history(String(id))).value, saved.value);
  assert.equal(d1Fetch.mock.callCount() - beforeDetail, 1);
  assert.equal((await history("", "POST", entry)).code, 409);
  const beforeList = d1Fetch.mock.callCount();
  assert.equal(
    (await history("get_items", "GET", {}, { date: entry.date })).value[
      "감사"
    ][0].amount,
    1200,
  );
  assert.equal(d1Fetch.mock.callCount() - beforeList, 1);
  assert.deepEqual(Object.keys((await history("get_items", "GET", {}, { date: "2000-01-01" })).value), []);
  assert.equal((await history("get_items", "GET", {}, { date: [] })).code, 400);
  assert.equal(
    (await history(String(id), "PUT", { ...entry, amount: 2000 })).value.amount,
    2000,
  );
  assert.equal(
    (await history("discard", "POST", { pk: Array(10).fill(id) })).code,
    400,
  );
  assert.equal((await history("discard", "POST", { pk: [id] })).code, 200);
  assert.deepEqual((await history("")).value.map(row => row.name), [cameraEntry.name]);
  assert.equal((await history("deleted")).value[0].id, id);
  assert.equal(
    (await history("recover", "POST", { pk: id })).value[0].deleted,
    null,
  );
  db.exec("UPDATE accounting_status SET is_active=0");
  assert.equal((await history("is_active")).value, false);
  const inactiveList = await history("get_items", "GET", {}, { date: entry.date });
  assert.equal(inactiveList.code, 200);
  assert.equal(inactiveList.value[entry.category][0].id, id);
  assert.equal((await history(String(id))).code, 403);
  assert.equal((await history(String(id), "DELETE")).code, 403);
  db.exec("UPDATE accounting_status SET is_active=1");
  assert.equal((await history(String(id), "DELETE")).code, 200);
  assert.equal((await history(String(id))).code, 404);
  assert.equal(
    (await history("export_excel_by_week", "GET", {}, { date: entry.date }))
      .code,
    202,
  );
  db.exec("UPDATE auth_user SET is_active=0");
  assert.equal((await token("verify", { token: access })).code, 401);
});

test("calendar and report files retain accounting values, layout, and member IDs", async () => {
  assert.equal(validDate("2025-02-29"), false);
  assert.equal(validDate("2024-02-29"), true);
  assert.equal(weekNumber("2026-01-03"), 0);
  assert.equal(weekNumber("2026-01-04"), 1);
  const rows = [
    { name: "A&B", category: "십일조", amount: 1000 },
    { name: "가", category: "감사헌금", amount: 2300 },
  ];
  const roundTrip = async (book) => {
    const result = new ExcelJS.Workbook();
    await result.xlsx.load(await book.xlsx.writeBuffer());
    return result.getWorksheet("헌금입금전표");
  };
  const weekly = await roundTrip(
    weekReport("2026-01-04", rows, {}, ["감사헌금", "십일조"]),
  );
  assert.equal(weekly.getCell("A1").value, "1 주차 헌금입금전표");
  assert.equal(weekly.getCell("D6").value, "3,300");
  assert.equal(weekly.getCell("A13").value, "감사헌금");
  assert.equal(weekly.getCell("C15").value, "A&B");
  assert.equal(weekly.getCell("D44").value, "1,000");
  const dimode = await roundTrip(
    dimodeReport("2026-01-04", rows, new Map([["A&B", 17]])),
  );
  assert.equal(dimode.getCell("I2").value, "iopersid");
  assert.equal(dimode.getCell("D3").value, "20260104");
  assert.equal(dimode.getCell("I3").value, 17);
  assert.equal(dimode.getCell("K4").value, 2300);
  assert.equal(dimode.getCell("I4").value, "None");
  assert.match(
    xmlReport(rows),
    /<name>A&amp;B<\/name><type>십일조<\/type><amount>1000<\/amount>/,
  );
});

test("S3 upload and signed downloads isolate concurrent reports", async (t) => {
  const { createServer } = await import("node:http");
  const { exportReport } = await import("../src/server/reports.mjs");
  const objects = new Map();
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    objects.set(
      new URL(req.url, "http://localhost").pathname,
      Buffer.concat(chunks),
    );
    assert.equal(req.method, "PUT");
    assert.equal(req.headers["x-amz-acl"], undefined);
    res.writeHead(200).end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  Object.assign(process.env, {
    AWS_ACCESS_KEY_ID: "test",
    AWS_SECRET_ACCESS_KEY: "test",
    AWS_S3_REGION: "us-east-1",
    S3_BUCKET: "reports",
    AWS_ENDPOINT_URL_S3: "http://127.0.0.1:" + server.address().port,
    CLOUDFLARE_ACCOUNT_ID: "test",
    CLOUDFLARE_DATABASE_ID: "test",
    CLOUDFLARE_TOKEN: "test",
  });
  t.mock.method(globalThis, "fetch", async (_url, { body }) => {
    const { sql } = JSON.parse(body);
    const results = sql.includes("accounting_history")
      ? [{ name: "테스트", category: "십일조", amount: 1000 }]
      : [];
    return Response.json({
      success: true,
      result: [{ success: true, results }],
    });
  });
  const formats = [
    "export_excel_by_week",
    "export_excel_for_dimode",
    "export_xml",
  ];
  const reports = await Promise.all(
    formats.map((format) => exportReport(format, "2026-01-04", [])),
  );
  for (const report of reports) {
    const url = new URL(report.url);
    assert.equal(url.searchParams.get("X-Amz-Expires"), "300");
    assert.ok(url.searchParams.get("X-Amz-Signature"));
    assert.ok(objects.get(url.pathname)?.length);
  }
  assert.equal(objects.size, 3);
});
