/** Маягт илгээхэд серверээс ирэх хариу. */
export type Result<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; message: string; fields: Record<string, string> };
