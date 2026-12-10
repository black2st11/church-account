import { pbkdf2, timingSafeEqual, randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { errors, jwtVerify, SignJWT } from "jose";
import { activeFlagSql, ApiError, query } from "./db.mjs";

const derive = promisify(pbkdf2);
export const unauthorized = () => new ApiError(401, "인증이 필요합니다.");

export async function passwordMatches(password, encoded) {
  const [algorithm, rounds, salt, digest] = encoded.split("$");
  if (
    !["pbkdf2_sha256", "pbkdf2_sha1"].includes(algorithm) ||
    !/^\d+$/.test(rounds) ||
    !digest
  )
    return false;
  const hash = algorithm.slice(7);
  const actual = await derive(
    password,
    salt,
    Number(rounds),
    hash === "sha256" ? 32 : 20,
    hash,
  );
  const expected = Buffer.from(digest, "base64");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function signingKey() {
  const secret = process.env.JWT_SIGNING_KEY;
  if (!secret || Buffer.byteLength(secret) < 32)
    throw new Error("JWT signing key missing or too short");
  return new TextEncoder().encode(secret);
}

async function issue(id, type, expiration = type === "access" ? "7d" : "30d", claims = {}) {
  return new SignJWT({ ...claims, user_id: id, token_type: type })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setJti(randomUUID())
    .setExpirationTime(expiration)
    .sign(signingKey());
}

const day = 86400;
const verification = {
  algorithms: ["HS256"],
  requiredClaims: ["exp", "user_id", "token_type", "jti"],
};

async function verifyLegacyRefresh(token) {
  const secret = process.env.LEGACY_JWT_SIGNING_KEY;
  const cutover = Date.parse(process.env.JWT_CUTOVER_AT) / 1000;
  const now = Date.now() / 1000;
  if (!secret || !Number.isFinite(cutover) || now < cutover || now >= cutover + 30 * day)
    throw unauthorized();
  const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), verification);
  if (!Number.isSafeInteger(payload.iat) || !Number.isSafeInteger(payload.exp) ||
      payload.iat > cutover || payload.exp <= payload.iat || payload.exp - payload.iat > 30 * day)
    throw unauthorized();
  return payload;
}

async function signedClaims(token, type, allowExchange = false) {
  const key = signingKey();
  let payload;
  let legacy = false;
  try {
    ({ payload } = await jwtVerify(token, key, verification));
  } catch (error) {
    if (!allowExchange || !(error instanceof errors.JWSSignatureVerificationFailed))
      throw unauthorized();
    try {
      payload = await verifyLegacyRefresh(token);
      legacy = true;
    } catch { throw unauthorized(); }
  }
  if (payload.token_type !== type || !Number.isSafeInteger(payload.user_id))
    throw unauthorized();
  return { payload, legacy };
}

async function verifiedClaims(token, type, allowExchange = false) {
  const { payload, legacy } = await signedClaims(token, type, allowExchange);
  const users = await query(
    `SELECT id FROM auth_user WHERE id = ? AND ${activeFlagSql}`,
    [payload.user_id],
  );
  if (!users.length) throw unauthorized();
  return { payload, legacy };
}

export async function verify(token, type) {
  const { payload } = await verifiedClaims(token, type);
  return payload.user_id;
}

function bearerToken(req) {
  return req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
}

// The caller must check this user's active status in its database query.
export async function signedAccessUserId(req) {
  const { payload } = await signedClaims(bearerToken(req), "access");
  return payload.user_id;
}

export async function tokenEndpoint(req, res) {
  if (req.method !== "POST") throw new ApiError(405, "POST 요청이 필요합니다.");
  const action = req.query.action?.join("/") || "";
  const body = req.body || {};
  if (action === "verify") {
    await verify(body.token, "access");
    return res.json({});
  }
  if (action === "refresh") {
    const { payload, legacy } = await verifiedClaims(body.refresh, "refresh", true);
    if (!legacy && !payload.migrated) return res.json({ access: await issue(payload.user_id, "access") });
    const accessExpiry = Math.min(payload.exp, Math.floor(Date.now() / 1000) + 7 * day);
    const access = await issue(payload.user_id, "access", accessExpiry);
    if (legacy) {
      const refresh = await issue(payload.user_id, "refresh", payload.exp, { migrated: true });
      return res.json({ access, refresh });
    }
    return res.json({ access });
  }
  if (action) throw new ApiError(404, "경로를 확인해주세요.");
  if (
    typeof body.username !== "string" ||
    typeof body.password !== "string" ||
    body.password.length > 4096
  )
    throw unauthorized();
  const [user] = await query(
    `SELECT id, password FROM auth_user WHERE username = ? AND ${activeFlagSql}`,
    [body.username],
  );
  const valid = await passwordMatches(
    body.password,
    user?.password ||
      "pbkdf2_sha256$600000$unknown$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
  );
  if (!valid || !user) throw unauthorized();
  return res.json({
    access: await issue(user.id, "access"),
    refresh: await issue(user.id, "refresh"),
  });
}
