import { randomBytes, pbkdf2Sync } from "node:crypto";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const dir = resolve(".local-test");
mkdirSync(dir, { recursive: true, mode: 0o700 });
process.env.ACCOUNTING_LOCAL_DB = resolve(dir, "accounting.sqlite");
process.env.JWT_SIGNING_KEY = randomBytes(48).toString("base64url");

const db = new DatabaseSync(process.env.ACCOUNTING_LOCAL_DB);
try {
  db.exec("BEGIN IMMEDIATE");
  db.exec(`
    CREATE TABLE IF NOT EXISTS auth_user (id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, password TEXT NOT NULL, is_active INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS accounting_status (name TEXT PRIMARY KEY, is_active INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS accounting_member (name TEXT PRIMARY KEY, no INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS accounting_configuration (name TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS accounting_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, category TEXT NOT NULL, date TEXT NOT NULL,
      amount INTEGER NOT NULL CHECK(amount >= 0), deleted TEXT, UNIQUE(category, name, date)
    );
    CREATE TABLE IF NOT EXISTS local_report (id TEXT PRIMARY KEY, filename TEXT NOT NULL, body BLOB NOT NULL, expires INTEGER NOT NULL);
  `);
  if (!db.prepare("SELECT id FROM auth_user WHERE username = 'tester'").get()) {
    const salt = randomBytes(16).toString("hex");
    const hash = pbkdf2Sync("local-test", salt, 600000, 32, "sha256").toString("base64");
    db.prepare("INSERT INTO auth_user (username,password,is_active) VALUES ('tester',?,1)")
      .run(`pbkdf2_sha256$600000$${salt}$${hash}`);
    db.exec("INSERT INTO accounting_status VALUES ('활성',1); INSERT INTO accounting_member VALUES ('테스트교인',101)");
    db.prepare("INSERT INTO accounting_history (name,category,date,amount) VALUES ('테스트교인','감사헌금',?,10000)")
      .run(new Date().toISOString().slice(0,10));
  }
  db.exec("COMMIT");
} finally {
  db.close();
}
