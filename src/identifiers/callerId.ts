import type { Request } from "express";

export type KeyGenerator = (req: Request) => string;

export const defaultKeyGenerator: KeyGenerator = (req) => {
  return req.ip ?? req.socket.remoteAddress ?? "unidentified-caller";
};