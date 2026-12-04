import ExcelJS from "exceljs";
import { randomUUID } from "node:crypto";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { localDatabase, query } from "./db.mjs";
import { weekNumber } from "./calendar.mjs";

export const formats = new Set([
  "export_xml",
  "export_excel_for_dimode",
  "export_excel_by_week",
]);
const defaultOrder = [
  "십일조",
  "주정헌금",
  "감사헌금",
  "선교헌금",
  "생일감사",
  "오병이어",
  "건축헌금",
  "일천번제",
  "성단봉사",
];
const thin = { style: "thin" };
const border = { top: thin, left: thin, bottom: thin, right: thin };

export function xmlReport(rows) {
  const escape = (s) =>
    String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  return (
    "<USERDATA>" +
    rows
      .map(
        (r) =>
          `<USER><name>${escape(r.name)}</name><type>${escape(r.category)}</type><amount>${r.amount}</amount></USER>`,
      )
      .join("") +
    "</USERDATA>"
  );
}

function cell(
  ws,
  row,
  column,
  value,
  {
    fill,
    size = 11,
    bold = false,
    align = "center",
    font = "맑은 고딕",
    framed = true,
  } = {},
) {
  const c = ws.getCell(row, column);
  c.value = value;
  c.font = { name: font, size, bold, color: { argb: "FF000000" } };
  c.alignment = { horizontal: align, vertical: "center", wrapText: true };
  if (framed) c.border = border;
  if (fill)
    c.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFB8B8B8" },
    };
}

export function dimodeReport(date, rows, members) {
  const book = new ExcelJS.Workbook();
  book.addWorksheet("Sheet");
  const ws = book.addWorksheet("헌금입금전표");
  const labels = [
    "회계연도",
    "주",
    "부",
    "날짜",
    "항목1단계",
    "항목2단계",
    "항목3단계",
    "항목4단계",
    "ID",
    "이름",
    "금액",
    "배우자",
    "비고",
    "계전자",
    "은행",
  ];
  const keys = [
    "year",
    "week",
    "part",
    "iodate1",
    "section1",
    "section2",
    "section3",
    "section4",
    "iopersid",
    "iopers",
    "money",
    "partner",
    "etc",
    "countman",
    "obankName",
  ];
  labels.forEach((v, i) => cell(ws, 1, i + 1, v, { size: 9 }));
  keys.forEach((v, i) => cell(ws, 2, i + 1, v, { size: 9 }));
  for (const r of rows)
    ws.addRow([
      Number(date.slice(0, 4)),
      weekNumber(date),
      null,
      date.replaceAll("-", ""),
      r.category,
      null,
      null,
      null,
      members.get(r.name) ?? "None",
      r.name,
      r.amount,
    ]);
  return book;
}

export function weekReport(date, rows, config = {}, ordering = []) {
  const book = new ExcelJS.Workbook();
  const ws = book.addWorksheet("헌금입금전표");
  book.addWorksheet("Sheet");
  const money = (n) => n.toLocaleString("en-US");
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.category))
      groups.set(row.category, { rows: [], total: 0 });
    const group = groups.get(row.category);
    group.rows.push(row);
    group.total += row.amount;
  }
  const section = (r, c, v, fill = true, bold = r < 12) =>
    cell(ws, r, c, v, {
      fill,
      bold,
      size: config.normal ?? 11,
      font: config.name,
    });
  const heading = (r, c, width, value) => {
    if (width > 1) ws.mergeCells(r, c, r, c + width - 1);
    section(r, c, value);
  };
  for (let i = 1; i <= 52; i++) ws.getColumn(i).width = 13;
  const [year, month, day] = date.split("-").map(Number);
  for (const [row, title, size] of [
    [1, `${weekNumber(date)} 주차 헌금입금전표`, config.very_big ?? 24],
    [2, `(${year}.${month}.${day}.)`, config.big ?? 16],
    [3, "■ 항목별 헌금 현황", config.small_big ?? 14],
    [12, "■ 개인별 헌금 현황", config.small_big ?? 14],
  ]) {
    ws.mergeCells(row, 1, row, 4);
    cell(ws, row, 1, title, {
      size,
      font: config.name,
      align: "left",
      framed: false,
    });
  }
  const categories = [...groups.keys()].sort();
  const height = Math.min(Math.ceil(categories.length / 2), 6);
  let last = 1;
  let grandTotal = 0;
  categories.forEach((name, i) => {
    last = 1 + 2 * Math.floor(i / height);
    const row = 5 + (i % height);
    if (row === 5) {
      section(4, last, "헌금항목명");
      section(4, last + 1, "금액");
    }
    section(row, last, name, false);
    section(row, last + 1, money(groups.get(name).total), false);
    grandTotal += groups.get(name).total;
  });
  heading(5 + height, 1, last, "헌금 총 합계");
  section(5 + height, last + 1, money(grandTotal));
  for (let r = 4; r <= 5 + height; r++)
    for (let c = 1; c <= last + 1; c++) ws.getCell(r, c).border = border;
  const ordered = ordering.length
    ? ordering
    : new Set([...(config.default_ordering || defaultOrder), ...categories]);
  let col = 1;
  const categoryHeader = (name) => {
    heading(13, col, 2, name);
    section(14, col, "성명");
    section(14, col + 1, "금액");
  };
  for (const name of ordered) {
    if (!groups.has(name)) continue;
    let row = 15;
    categoryHeader(name);
    for (const entry of groups.get(name).rows) {
      section(row, col, entry.name, false);
      section(row, col + 1, money(entry.amount), false);
      if (++row === 44) {
        section(44, col, "");
        section(44, col + 1, "");
        col += 2;
        row = 15;
        categoryHeader(name);
      }
    }
    section(44, col, name);
    section(44, col + 1, money(groups.get(name).total));
    col += 2;
  }
  for (let r = 13; r <= 44; r++)
    for (let c = 1; c < col; c++) ws.getCell(r, c).border = border;
  const signatures = config.signatures || ["담임목사", "회계부장", "회계담당"];
  const signEnd = Math.max(
    col < 10 ? 12 : col,
    last + signatures.length * 2 + 3,
  );
  const labelColumn = signEnd - signatures.length * 2 - 1;
  ws.mergeCells(4, labelColumn, 10, labelColumn);
  section(4, labelColumn, "결\n\n재");
  signatures.forEach((name, i) => {
    const c = signEnd - (i + 1) * 2;
    heading(4, c, 2, name);
    ws.mergeCells(5, c, 10, c + 1);
    ws.getCell(5, c).border = border;
  });
  return book;
}

export async function exportReport(format, date, ordering) {
  const rows = await query(
    "SELECT name, category, amount FROM accounting_history WHERE date=? AND deleted IS NULL ORDER BY name, id",
    [date],
  );
  const xml = format === "export_xml";
  let body;
  if (xml) body = Buffer.from(xmlReport(rows));
  else if (format === "export_excel_for_dimode") {
    const members = await query("SELECT name, no FROM accounting_member");
    body = await dimodeReport(
      date,
      rows,
      new Map(members.map((r) => [r.name, r.no])),
    ).xlsx.writeBuffer();
  } else {
    if (!rows.length) return null;
    const [config] = await query(
      "SELECT value FROM accounting_configuration WHERE name='accounting'",
    );
    body = await weekReport(
      date,
      rows,
      config ? JSON.parse(config.value) : {},
      ordering,
    ).xlsx.writeBuffer();
  }
  const filename = date + "헌금." + (xml ? "xml" : "xlsx");
  if (localDatabase()) {
    const id = randomUUID();
    await query("DELETE FROM local_report WHERE expires <= unixepoch()");
    await query("INSERT INTO local_report VALUES (?, ?, ?, unixepoch() + 300)", [id, filename, Buffer.from(body)]);
    return { url: "/api/local-reports/" + id };
  }
  const object = {
    Bucket: process.env.S3_BUCKET,
    Key: `${xml ? "xml" : "excel"}/${randomUUID()}/${filename}`,
  };
  const client = new S3Client({ region: process.env.AWS_S3_REGION });
  await client.send(
    new PutObjectCommand({
      ...object,
      Body: body,
      ContentType: xml
        ? "application/xml"
        : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ContentDisposition:
        "attachment; filename*=UTF-8''" + encodeURIComponent(filename),
    }),
  );
  return {
    url: await getSignedUrl(client, new GetObjectCommand(object), {
      expiresIn: 300,
    }),
  };
}
