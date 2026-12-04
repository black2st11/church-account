import { endpoint, localDatabase, query } from "../../../server/db.mjs";

export default endpoint(async (req, res) => {
  if (!localDatabase()) return res.status(404).end();
  if (req.method !== "GET") return res.status(405).end();
  const [file] = await query(
    "SELECT filename, body FROM local_report WHERE id = ? AND expires > unixepoch()",
    [req.query.id],
  );
  if (!file) return res.status(404).end();
  res.setHeader("Content-Disposition", "attachment; filename*=UTF-8''" + encodeURIComponent(file.filename));
  res.setHeader("Content-Type", file.filename.endsWith(".xml") ? "application/xml" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.send(Buffer.from(file.body));
});
