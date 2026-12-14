import { config as loadEnv } from "dotenv";
import { Pool } from "pg";
import { optionalEnv } from "./env.js";

loadEnv({ path: ".env" });

const connectionString = optionalEnv("DATABASE_URL");
if (!connectionString) {
  console.error("DATABASE_URL is not set.");
}

export const pool = new Pool({
  connectionString,
});

pool.on("error", (error) => {
  console.error("Unexpected database error:", error);
});