import test from "node:test";
import assert from "node:assert/strict";
import { SignJWT, jwtVerify } from "jose";
import { tokenEndpoint, verify } from "../src/server/auth.mjs";

test("legacy refresh exchange preserves the session deadline and only trusts the new key on normal routes", async t => {
  const now = Math.floor(Date.now() / 1000);
  const cutover = timestamp => new Date(timestamp * 1000).toISOString();
  Object.assign(process.env, {
    JWT_SIGNING_KEY: "new-test-signing-key-at-least-32-bytes",
    LEGACY_JWT_SIGNING_KEY: "short-test-key",
    JWT_CUTOVER_AT: cutover(now - 10),
    CLOUDFLARE_TOKEN: "test", CLOUDFLARE_ACCOUNT_ID: "test", CLOUDFLARE_DATABASE_ID: "test",
  });
  let active = true;
  t.mock.method(globalThis, "fetch", async () => Response.json({
    success:true, result:[{success:true, results:active ? [{id:1}] : []}],
  }));
  const sign = (overrides={}, secret=process.env.LEGACY_JWT_SIGNING_KEY) =>
    new SignJWT({user_id:1, token_type:"refresh", jti:"fixture", iat:now-3600, exp:now+600, ...overrides})
      .setProtectedHeader({alg:"HS256"}).sign(new TextEncoder().encode(secret));
  async function exchange(refresh) {
    let result;
    await tokenEndpoint({method:"POST",query:{action:["refresh"]},body:{refresh}}, {json:value=>{result=value;}});
    return result;
  }
  const oldRefresh = await sign();
  const oldAccess = await sign({token_type:"access"});
  const unauthorized = error => error.status === 401;
  await assert.rejects(verify(oldAccess, "access"), unauthorized);
  await assert.rejects(exchange(oldAccess), unauthorized);
  await assert.rejects(exchange(await sign({exp:now-1})), unauthorized);
  await assert.rejects(exchange(await sign({iat:now-1})), unauthorized);
  await assert.rejects(exchange(await sign({}, "untrusted-test-key")), unauthorized);
  active = false;
  await assert.rejects(exchange(oldRefresh), unauthorized);
  active = true;
  const pair = await exchange(oldRefresh);
  const newKey = new TextEncoder().encode(process.env.JWT_SIGNING_KEY);
  for (const type of ["refresh","access"]) {
    const {payload} = await jwtVerify(pair[type], newKey);
    assert.equal(payload.token_type,type);
    assert.equal(payload.user_id,1);
    assert.equal(payload.exp,now+600);
  }
  process.env.JWT_CUTOVER_AT = cutover(now - 31*86400);
  await assert.rejects(exchange(oldRefresh), unauthorized);
  delete process.env.LEGACY_JWT_SIGNING_KEY;
  const renewed = await exchange(pair.refresh);
  assert.equal((await jwtVerify(renewed.access,newKey)).payload.exp,now+600);
  assert.equal(await verify(renewed.access,"access"),1);
});
