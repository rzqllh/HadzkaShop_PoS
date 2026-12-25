import { z } from "zod";

const databaseUrl = z.string().url().refine(
  (value) => /^postgres(?:ql)?:\/\//.test(value),
  "DATABASE_URL must be a PostgreSQL URL",
);
export function readDatabaseUrl() {
  return databaseUrl.parse(process.env.DATABASE_URL);
}
