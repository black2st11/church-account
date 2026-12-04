import { validDate, weekNumber } from "./calendar.mjs";
import { activeFlagSql, ApiError, query } from "./db.mjs";
import { requireUser } from "./auth.mjs";
import { exportReport, formats } from "./reports.mjs";

const active =
  `EXISTS (SELECT 1 FROM accounting_status WHERE name = '활성' AND ${activeFlagSql})`;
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

export async function historyEndpoint(req, res) {
  const path = req.query.action?.join("/") || "";
  const method = req.method;
  const camera = path === "camera-entry" && (method === "GET" || method === "POST");
  if (!camera) await requireUser(req);
  const [status] = await query(`SELECT ${active} AS enabled`);
  if ((camera || path === "is_active") && method === "GET")
    return res.json(Boolean(status.enabled));
  if (!status.enabled)
    throw new ApiError(403, "현재 회계 입력이 비활성 상태입니다.");

  if (method === "GET" && formats.has(path)) {
    if (!validDate(req.query.date)) throw bad("날짜를 확인해주세요.");
    const result = await exportReport(
      path,
      req.query.date,
      [req.query.ordering || []].flat(),
    );
    return result ? res.json(result) : res.status(202).end();
  }
  if (method === "GET" && ["", "get_items", "deleted"].includes(path)) {
    const conditions = [
      path === "deleted" ? "deleted IS NOT NULL" : "deleted IS NULL",
    ];
    const params = [];
    for (const key of ["date", "category", "name"]) {
      if (req.query[key] !== undefined) {
        if (typeof req.query[key] !== "string")
          throw bad("검색 조건을 확인해주세요.");
        conditions.push(key + " = ?");
        params.push(req.query[key]);
      }
    }
    const rows = await query(
      `SELECT ${fields} FROM accounting_history WHERE ${conditions.join(" AND ")} ORDER BY name, date, id`,
      params,
    );
    if (path === "get_items") {
      const groups = Object.create(null);
      for (const { deleted, ...row } of rows)
        (groups[row.category] ??= []).push(row);
      return res.json(groups);
    }
    return res.json(rows.map(serialize));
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
    const rows = await query(
      `INSERT INTO accounting_history (name, category, amount, date) SELECT ?, ?, ?, ? WHERE ${active} RETURNING ${fields}`,
      validateEntry(req.body || {}),
    );
    if (!rows.length)
      throw new ApiError(403, "현재 회계 입력이 비활성 상태입니다.");
    if (camera) return res.status(201).end();
    return res.status(201).json(serialize(rows[0]));
  }
  if (!positiveId(path)) throw missing();
  let rows;
  switch (method) {
    case "GET":
      rows = await query(
        `SELECT ${fields} FROM accounting_history WHERE id = ? AND deleted IS NULL`,
        [path],
      );
      break;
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
