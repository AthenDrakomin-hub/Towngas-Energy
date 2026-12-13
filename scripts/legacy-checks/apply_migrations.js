/**
 * 一次性迁移执行器 v2：
 *   1) 转移 postgres 拥有的表给 cnx（使后续 ALTER 可执行）
 *   2) 直接执行 sql/011 / 012 / 014 / 016 / 018 / 019
 * 用法：node apply_migrations.js
 */
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

const pool = new Pool({
  connectionString: "postgresql://cnx:cnx_dev_2026@127.0.0.1:5432/cnx_prod",
});

const POSTGRES_TABLES = [
  "users", "sessions", "login_attempts", "accounts", "ledger_entries",
  "deposits", "withdrawals", "rounds", "bets", "round_settlements",
  "result_overrides", "car_results", "collector_runs", "signals",
  "achievements", "user_achievements", "tasks", "user_tasks",
  "announcements", "notifications", "content_configs", "platform_config",
  "admin_logs", "terminal_logs", "error_logs",
];

const SQL_FILES = [
  "sql/011_chase_agent_ledger.sql",
  "sql/012_invest_model.sql",
  "sql/014_auction.sql",
  "sql/016_hosting_auction.sql",
  "sql/018_sector_game.sql",
  "sql/019_sms_login.sql",
];

(async () => {
  // 阶段 1：转移所有权（需要数据库 CREATE 权限，cnx 已有）
  {
    const client = await pool.connect();
    try {
      for (const t of POSTGRES_TABLES) {
        await client.query("ALTER TABLE " + t + " OWNER TO cnx");
        console.log("[owner] " + t + " -> cnx");
      }
    } catch (e) {
      console.log("[owner] FAIL: " + e.message);
      process.exitCode = 1;
    } finally {
      client.release();
    }
  }

  // 阶段 2：执行 SQL 迁移文件
  for (const rel of SQL_FILES) {
    const abs = path.join(__dirname, rel);
    const sqlText = fs.readFileSync(abs, "utf8");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(sqlText);
      await client.query("COMMIT");
      console.log("[OK] " + rel);
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      console.log("[FAIL] " + rel + " -> " + e.message);
      process.exitCode = 1;
    } finally {
      client.release();
    }
  }

  await pool.end();
  console.log("done");
})();
