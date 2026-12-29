import { test } from "node:test";
import assert from "node:assert/strict";
import { photos } from "../worker/photos.ts";

test("Foto privat melalui Worker", async (t) => {
  const key = "photo-" + crypto.randomUUID();
  const env = {
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_BUCKET: "photos",
    SUPABASE_SECRET_KEY: crypto.randomUUID(),
  };
  const storage = photos(env);
  const bytes = new Uint8Array([1, 2, 3]);
  const mock = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(init.redirect, "manual");
    assert.equal(init.headers.get("apikey"), env.SUPABASE_SECRET_KEY);
    const prefix = init.method === "POST" ? "" : "authenticated/";
    assert.equal(
      url.href,
      env.SUPABASE_URL + "/storage/v1/object/" + prefix + "photos/" + key,
    );
    if (init.method === "POST") {
      assert.equal(init.headers.get("Content-Type"), "image/png");
      assert.deepEqual(init.body, bytes);
    }
    return new Response(init.method === "GET" ? bytes : null, {
      headers: { "content-type": "image/png" },
    });
  });
  await storage.put(key, bytes, { httpMetadata: { contentType: "image/png" } });
  assert(await storage.head(key));
  const item = await storage.get(key);
  assert.equal(item.httpMetadata.contentType, "image/png");
  assert.deepEqual(
    new Uint8Array(await new Response(item.body).arrayBuffer()),
    bytes,
  );
  await assert.rejects(storage.get("../private"));
  assert.equal(mock.mock.callCount(), 3);
  mock.mock.mockImplementation(async () =>
    Response.json({ statusCode: "404" }, { status: 400 }),
  );
  assert.equal(await storage.get(key), null);
  assert.equal(await storage.head(key), false);
  mock.mock.mockImplementation(async () => new Response(null, { status: 403 }));
  await assert.rejects(storage.get(key), /HTTP 403/);
  assert.throws(() =>
    photos({ ...env, SUPABASE_URL: "https://example.supabase.co.invalid" }),
  );
  assert.throws(() =>
    photos({ ...env, PHOTOS: {}, SUPABASE_SECRET_KEY: undefined }),
  );
});
