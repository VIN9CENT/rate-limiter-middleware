import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();
const envSchema = z.object({
  PORT: z.coerce.number().default(3000),
  REDIS_URL: z.string().default("redis://localhost:6379"),
});

export const env = envSchema.parse(process.env);
