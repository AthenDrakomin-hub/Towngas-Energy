const { Pool } = require("pg");

const pool = new Pool({
  connectionString: "postgresql://cnx:cnx_dev_2026@127.0.0.1:5432/cnx_prod",
});

(async () => {
  const expected = {
    hosting_products: [
      "id", "code", "name", "site_name", "tagline", "baseline_kwh_month",
      "target_rate_bp", "investor_share_bp", "unit_price_fen", "hdd_ref",
      "cdd_ref", "alpha", "beta", "term_days", "min_amount", "total_quota",
      "raised", "risk_level", "status", "allocation_mode", "bid_deadline",
      "start_at", "end_at", "created_at",
    ],
    rounds: [
      "id", "code", "asset_symbol", "period_type", "start_time", "lock_time",
      "settle_time", "status", "total_pool", "up_pool", "down_pool",
      "rake_rate", "rake_amount", "result", "result_source", "settle_car",
      "play_results", "demand_kw", "bid_kw", "clearing_price", "awarded_kw",
      "actual_cut_kw", "performance_bp", "sector_ranking", "sector_winners",
      "sector_leader", "draw_at", "draw_ms",
    ],
  };

  for (const [table, cols] of Object.entries(expected)) {
    const res = await pool.query(
      "select column_name from information_schema.columns where table_name = $1 order by ordinal_position",
      [table]
    );
    const actual = res.rows.map((r) => r.column_name);
    const missing = cols.filter((c) => !actual.includes(c));
    const extra = actual.filter((c) => !cols.includes(c));
    console.log("=== " + table + " ===");
    if (!missing.length && !extra.length) {
      console.log("  MATCHES schema.ts");
    } else {
      if (missing.length) console.log("  MISSING (schema expects): " + missing.join(", "));
      if (extra.length) console.log("  EXTRA (not in schema): " + extra.join(", "));
    }
  }

  const tables = await pool.query(
    "select table_name from information_schema.tables where table_schema = 'public' order by table_name"
  );
  console.log("\n=== all tables in db ===");
  console.log(tables.rows.map((r) => r.table_name).join(", "));

  await pool.end();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
