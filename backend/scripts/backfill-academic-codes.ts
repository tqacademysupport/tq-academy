import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Prisma, PrismaClient } from "@prisma/client";

// Set ACADEMIC_DATABASE_URL explicitly and generate the client for its provider.
// Run with --apply-sqlite-migration to reapply the SQLite SQL outside Prisma Migrate.
// Without the flag, run only the data backfill on an already migrated database.
const args = process.argv.slice(2);
const applySqliteMigration = args.length === 1 && args[0] === "--apply-sqlite-migration";
const databaseUrl = process.env.ACADEMIC_DATABASE_URL;

function statements(sql: string): string[] {
  return sql
    .replace(/^--[^\r\n]*/gm, "")
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.trim())
    .filter(Boolean);
}

async function applySqlite(
  transaction: Prisma.TransactionClient,
  sql: string,
): Promise<void> {
  for (const statement of statements(sql)) {
    if (statement === "BEGIN" || statement === "COMMIT") continue;

    // SQLite cannot guard ALTER TABLE itself. Check each column in the same transaction.
    const column = /^ALTER TABLE "([^"]+)" ADD COLUMN "([^"]+)"/.exec(statement);
    if (column) {
      const existing = await transaction.$queryRaw<Array<{ name: string }>>`
        SELECT name FROM pragma_table_info(${column[1]}) WHERE name = ${column[2]}
      `;
      if (existing.length > 0) continue;
    }

    await transaction.$executeRawUnsafe(statement);
  }
}

async function main(): Promise<void> {
  if (args.length > 0 && !applySqliteMigration) {
    throw new Error("Tham số hợp lệ duy nhất là --apply-sqlite-migration.");
  }
  if (!databaseUrl || !/^(file:|postgres(?:ql)?:\/\/)/.test(databaseUrl)) {
    throw new Error("Đặt ACADEMIC_DATABASE_URL trỏ rõ đến cơ sở dữ liệu cần cập nhật.");
  }

  const sqlite = databaseUrl.startsWith("file:");
  if (applySqliteMigration && !sqlite) {
    throw new Error("--apply-sqlite-migration chỉ dùng với URL SQLite.");
  }

  const filename = sqlite ? "migration.sql" : "migration.postgresql.sql";
  const sql = await readFile(
    new URL(
      "../prisma/migrations/20261210103500_academic_portal_v2/" + filename,
      import.meta.url,
    ),
    "utf8",
  );
  const backfillSql = /-- Backfill academic codes\r?\n([\s\S]+?)-- End backfill academic codes/.exec(sql)?.[1];
  if (!backfillSql) {
    throw new Error("Không tìm thấy phần điền mã học vụ trong migration.");
  }

  let prismaUrl = databaseUrl;
  if (databaseUrl.startsWith("file://")) {
    const fileUrl = new URL(databaseUrl);
    prismaUrl = "file:" + fileURLToPath(fileUrl) + fileUrl.search;
  }
  const prisma = new PrismaClient({ datasources: { db: { url: prismaUrl } } });
  try {
    await prisma.$transaction(async (transaction) => {
      if (applySqliteMigration) {
        await applySqlite(transaction, sql);
        return;
      }
      for (const statement of statements(backfillSql)) {
        await transaction.$executeRawUnsafe(statement);
      }
    }, { timeout: 120_000 });
    console.log(applySqliteMigration ? "Đã chạy migration SQLite." : "Đã điền mã học vụ còn thiếu.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  const safeMessage = databaseUrl ? message.split(databaseUrl).join("[ACADEMIC_DATABASE_URL]") : message;
  console.error(safeMessage);
  process.exitCode = 1;
});
