export type PhotoEnv = {
  PHOTOS?: R2Bucket;
  SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
  SUPABASE_BUCKET?: string;
};

export function photos(env: PhotoEnv) {
  const {
    SUPABASE_URL: url,
    SUPABASE_SECRET_KEY: secret,
    SUPABASE_BUCKET: bucket,
  } = env;
  if (!url && !secret && !bucket && env.PHOTOS) return env.PHOTOS;
  if (
    !url ||
    !/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url) ||
    !secret ||
    !bucket ||
    !/^[a-zA-Z0-9_-]+$/.test(bucket)
  )
    throw new Error("Konfigurasi Supabase Storage tidak lengkap.");

  const base = new URL("/storage/v1/object/", url);
  const request = async (
    key: string,
    method: "POST" | "HEAD" | "GET",
    body?: Uint8Array<ArrayBuffer>,
    mime?: string,
  ) => {
    if (!/^photo-[a-f0-9-]{36}$/.test(key)) throw new Error("Nama foto salah.");
    const path =
      (method === "POST" ? "" : "authenticated/") + bucket + "/" + key;
    const headers = new Headers({ apikey: secret });
    if (mime) headers.set("Content-Type", mime);
    const res = await fetch(new URL(path, base), {
      method,
      headers,
      body,
      redirect: "manual",
    });
    if (method !== "POST" && res.status === 404) return null;
    if (!res.ok) {
      // Supabase Storage also reports missing objects as HTTP 400.
      if (method !== "POST" && res.status === 400) {
        if (method === "HEAD") return null;
        const error = (await res.json()) as { statusCode?: string };
        if (String(error.statusCode) === "404") return null;
      }
      throw new Error("Supabase Storage HTTP " + res.status);
    }
    return res;
  };
  return {
    async put(
      key: string,
      bytes: Uint8Array<ArrayBuffer>,
      options: { httpMetadata: { contentType: string } },
    ) {
      await request(key, "POST", bytes, options.httpMetadata.contentType);
    },
    async head(key: string) {
      return (await request(key, "HEAD")) !== null;
    },
    async get(key: string) {
      const res = await request(key, "GET");
      if (!res) return null;
      return {
        body: res.body,
        httpMetadata: { contentType: res.headers.get("content-type") },
      };
    },
  };
}
