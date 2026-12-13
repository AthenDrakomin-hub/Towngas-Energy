const { Pool } = require("pg");
const pool = new Pool({
  connectionString: "postgresql://cnx:cnx_dev_2026@127.0.0.1:5432/cnx_prod",
});
(async () => {
  const tables = [
    "users","accounts","ledger_entries","rounds","bets","round_settlements","car_results",
    "admin_logs","announcements","achievements","user_achievements","sessions","tasks",
    "user_tasks","signals","terminal_logs","platform_config","result_overrides",
    "collector_runs","content_configs","deposits","withdrawals","notifications","error_logs",
    "login_attempts","sms_codes","sms_throttle","user_phones","chase_plans","chase_plan_items",
    "agent_profiles","agent_rebates","fund_holds","hosting_products","hosting_subscriptions",
    "hosting_periods","hosting_payouts","sector_bets",
  ];
  let missing = 0;
  for (const t of tables) {
    const r = await pool.query("select 1 from information_schema.tables where table_name = $1", [t]);
    if (r.rows.length === 0) { console.log("MISSING TABLE: " + t); missing++; }
  }
  console.log(missing === 0 ? "ALL " + tables.length + " TABLES PRESENT" : missing + " tables missing");

  const pairs = [
    ["rounds","result_source"],["rounds","settle_car"],["rounds","play_results"],
    ["rounds","demand_kw"],["rounds","draw_ms"],["bets","play_type"],["bets","idem_key"],
    ["bets","bid_price"],["bets","bond_idem"],["users","referred_by"],
    ["ledger_entries","idem_key"],["hosting_products","allocation_mode"],
    ["hosting_subscriptions","premium_bp"],["sector_bets","odds"],
  ];
  for (const [table, col] of pairs) {
    const r = await pool.query("select 1 from information_schema.columns where table_name = $1 and column_name = $2", [table, col]);
    if (r.rows.length === 0) console.log("MISSING COLUMN: " + table + "." + col);
  }
  console.log("column check done");

  // 再跑一遍之前失败的端点
  for (const u of [
    "http://localhost:3000/api/invest/overview?period=5m",
    "http://localhost:3000/api/invest/products",
    "http://localhost:3000/api/rounds/current?period=5m",
  ]) {
    const r = await fetch(u);
    const body = await r.text();
    console.log("[" + r.status + "] " + u + " -> " + body.slice(0, 120));
  }
  await pool.end();
})().catch((e) => { console.error("ERR: " + e.message); process.exit(1); });
