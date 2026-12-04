// Django imports can store true as text ('t'); local SQLite uses integer 1.
export const activeFlagSql = "LOWER(CAST(is_active AS TEXT)) IN ('1', 't', 'true')";

export function localDatabase() {
  return process.env.NODE_ENV === "development" && process.env.ACCOUNTING_LOCAL_DB;
}

export async function query(sql, params = []) {
  const localPath = localDatabase();
  if (localPath) {
    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync(localPath);
    try {
      return db.prepare(sql).all(...params);
    } catch (error) {
      if (error.message.includes("UNIQUE constraint failed"))
        throw new ApiError(409, "같은 날짜, 이름, 종류의 항목이 이미 있습니다.");
      throw error;
    } finally {
      db.close();
    }
  }
  const {
    CLOUDFLARE_ACCOUNT_ID: account,
    CLOUDFLARE_DATABASE_ID: database,
    CLOUDFLARE_TOKEN: token,
  } = process.env;
  if (!account || !database || !token)
    throw new Error("D1 configuration missing");
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${database}/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ sql, params }),
      cache: "no-store",
    },
  );
  const body = await response.json();
  if (!response.ok || !body.success || !body.result?.[0]?.success) {
    const duplicate = body.errors?.some((error) =>
      error.message?.includes("UNIQUE constraint failed"),
    );
    if (duplicate)
      throw new ApiError(409, "같은 날짜, 이름, 종류의 항목이 이미 있습니다.");
    throw new Error("D1 query failed");
  }
  return body.result[0].results;
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function endpoint(handler) {
  return async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      await handler(req, res);
    } catch (error) {
      if (!(error instanceof ApiError))
        console.error("Accounting request failed", error.name);
      res.status(error instanceof ApiError ? error.status : 500).json({
        detail:
          error instanceof ApiError
            ? error.message
            : "요청을 처리할 수 없습니다.",
      });
    }
  };
}
