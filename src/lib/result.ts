export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string; fields?: Record<string, string> };
export const fail = (error: string, fields?: Record<string, string>) => ({ ok: false as const, error, fields });
