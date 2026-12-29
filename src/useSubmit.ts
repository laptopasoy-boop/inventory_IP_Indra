import { useRef, useState } from "react";
import { run, useStore, type Row } from "./lib";
export function useSubmit() {
  const { refresh, notify, close } = useStore();
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  const last = useRef({ body: "", key: "" }),
    pending = useRef(false);
  async function save(action: string, payload: Row, done?: (r: Row) => void) {
    if (pending.current) return;
    pending.current = true;
    set(true);
    fail("");
    const body = JSON.stringify([action, payload]);
    if (last.current.body !== body)
      last.current = { body, key: crypto.randomUUID() };
    try {
      const result = await run(action, payload, last.current.key);
      last.current = { body: "", key: "" };
      close();
      notify("Tersimpan · " + result.id);
      await refresh();
      done?.(result);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      pending.current = false;
      set(false);
    }
  }
  return { busy, error, save, fail };
}
