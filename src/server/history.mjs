import { validDate, weekNumber } from "./calendar.mjs";
import { activeFlagSql, ApiError, query } from "./db.mjs";
import { signedAccessUserId, unauthorized } from "./auth.mjs";
import { exportReport, formats } from "./reports.mjs";

const active =
  `EXISTS (SELECT 1 FROM accounting_status WHERE name = '활성' AND ${activeFlagSql})`;
const statusSql = `SELECT ${active} AS enabled`;
const userStatusSql = `${statusSql} FROM auth_user WHERE id = ? AND ${activeFlagSql}`;
const disabled = () => new ApiError(403, "현재 회계 입력이 비활성 상태입니다.");
const fields = "id, name, category, amount, date, deleted";
const bad = (message) => new ApiError(400, message);
const missing = () => new ApiError(404, "항목을 찾을 수 없습니다.");

function serialize(row) {
  return {
    ...row,
    week: weekNumber(row.date),
    month: Number(row.date.slice(5, 7)),
  };
}

function validateEntry(body) {
  const { name, category, amount, date } = body;
  if (
    ![name, category].every(
      (v) => typeof v === "string" && v.trim() && [...v.trim()].length <= 50,
    )
  )
    throw bad("이름과 종류를 확인해주세요.");
  if (
    !(
      typeof amount === "number" ||
      (typeof amount === "string" && /^\d+$/.test(amount))
    ) ||
    !Number.isSafeInteger(Number(amount)) ||
    Number(amount) < 0 ||
    Number(amount) > 2147483647
  )
    throw bad("금액을 확인해주세요.");
  if (!validDate(date)) throw bad("날짜를 확인해주세요.");
  return [name.trim(), category.trim(), Number(amount), date];
}

function positiveId(id) {
  return (
    (typeof id === "number" || typeof id === "string") &&
    /^[1-9]\d*$/.test(id) &&
    Number.isSafeInteger(Number(id))
  );
}

async function listHistories(req, res, path) {
  const userId = await signedAccessUserId(req);
  const conditions = [path === "deleted" ? "h.deleted IS NOT NULL" : "h.deleted IS NULL"];
  const params = [];
  const single = positiveId(path);
  if (single) {
    conditions.push("h.id = ?");
    params.push(path);
  }
  let invalidFilter = false;
  for (const key of single ? [] : ["date", "category", "name"]) {
    const value = req.query[key];
    if (value === undefined) continue;
    if (typeof value !== "string") {
      invalidFilter = true;
      conditions.push("0");
      break;
    }
    conditions.push(`h.${key} = ?`);
    params.push(value);
  }

  if (path === "get_items") {
    const rows = await query(
      `SELECT h.id, h.name, h.category, h.amount, h.date
       FROM auth_user u LEFT JOIN accounting_history h ON ${conditions.join(" AND ")}
       WHERE u.id = ? AND ${activeFlagSql}
       ORDER BY h.name, h.date, h.id`,
      [...params, userId],
    );
    if (!rows.length) throw unauthorized();
    if (invalidFilter) throw bad("검색 조건을 확인해주세요.");
    const groups = Object.create(null);
    for (const row of rows) {
      if (row.id !== null) (groups[row.category] ??= []).push(row);
    }
    return res.json(groups);
  }

  // Keep the access decision even if no history matches the filter.
  const rows = await query(
    `WITH access_gate AS (${userStatusSql})
     SELECT access_gate.enabled, h.id, h.name, h.category, h.amount, h.date, h.deleted
     FROM access_gate LEFT JOIN accounting_history h
       ON access_gate.enabled AND ${conditions.join(" AND ")}
     ORDER BY h.name, h.date, h.id`,
    [userId, ...params],
  );
  if (!rows.length) throw unauthorized();
  if (!rows[0].enabled) throw disabled();
  if (invalidFilter) throw bad("검색 조건을 확인해주세요.");
  const records = rows[0].id === null ? [] : rows.map(({ enabled, ...row }) => row);
  if (single) {
    if (!records.length) throw missing();
    return res.json(serialize(records[0]));
  }
  return res.json(records.map(serialize));
}

export async function historyEndpoint(req, res) {
  const path = req.query.action?.join("/") || "";
  const method = req.method;
  if (method === "GET" && (positiveId(path) || ["", "get_items", "deleted"].includes(path)))
    return listHistories(req, res, path);
  const camera = path === "camera-entry" && (method === "GET" || method === "POST");
  if (camera && method === "GET") {
    const [status] = await query(statusSql);
    return res.json(Boolean(status.enabled));
  }
  if (!camera) {
    const [status] = await query(userStatusSql, [await signedAccessUserId(req)]);
    if (!status) throw unauthorized();
    if (path === "is_active" && method === "GET") return res.json(Boolean(status.enabled));
    if (!status.enabled) throw disabled();
  }

  if (method === "GET" && formats.has(path)) {
    if (!validDate(req.query.date)) throw bad("날짜를 확인해주세요.");
    const result = await exportReport(
      path,
      req.query.date,
      [req.query.ordering || []].flat(),
    );
    return result ? res.json(result) : res.status(202).end();
  }
  if (["discard", "recover"].includes(path) && method === "POST") {
    const ids = [req.body?.pk].flat();
    if (!ids.length || ids.length >= 10 || !ids.every(positiveId))
      throw bad("한 번에 1~9개의 항목을 선택해주세요.");
    const stamp = path === "recover" ? null : new Date().toISOString();
    const rows = await query(
      `UPDATE accounting_history SET deleted = ? WHERE id IN (${ids.map(() => "?").join(",")}) AND ${active} RETURNING ${fields}`,
      [stamp, ...ids],
    );
    if (!rows.length) throw missing();
    return res.json(rows.map(serialize));
  }
  if ((!path || camera) && method === "POST") {
    let entry;
    try {
      entry = validateEntry(req.body || {});
    } catch (error) {
      if (camera && !(await query(statusSql))[0].enabled) throw disabled();
      throw error;
    }
    const rows = await query(
      `INSERT INTO accounting_history (name, category, amount, date) SELECT ?, ?, ?, ? WHERE ${active} RETURNING ${fields}`,
      entry,
    );
    if (!rows.length)
      throw disabled();
    if (camera) return res.status(201).end();
    return res.status(201).json(serialize(rows[0]));
  }
  if (!positiveId(path)) throw missing();
  let rows;
  switch (method) {
    case "PUT":
      rows = await query(
        `UPDATE accounting_history SET name=?, category=?, amount=?, date=? WHERE id=? AND deleted IS NULL AND ${active} RETURNING ${fields}`,
        [...validateEntry(req.body || {}), path],
      );
      break;
    case "DELETE":
      rows = await query(
        `DELETE FROM accounting_history WHERE id=? AND ${active} RETURNING id`,
        [path],
      );
      if (!rows.length) throw missing();
      return res.status(200).end();
    default:
      throw new ApiError(405, "지원하지 않는 요청입니다.");
  }
  if (!rows.length) throw missing();
  return res.json(serialize(rows[0]));
}
