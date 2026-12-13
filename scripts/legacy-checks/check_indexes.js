const { Pool } = require("pg");
const pool = new Pool({
  connectionString: "postgresql://cnx:cnx_dev_2026@127.0.0.1:5432/cnx_prod",
});
(async () => {
  for (const t of ["rounds", "bets", "users", "ledger_entries"]) {
    const res = await pool.query("select indexname from pg_indexes where tablename = $1 order by indexname", [t]);
    console.log(t + ": " + res.rows.map((r) => r.indexname).join(", "));
  }
  // rounds 行状态：1m 的清理了没有
  const p = await pool.query("select period_type, count(*)::int as c, min(start_time)::text as min_t, max(start_time)::text as max_t from rounds group by period_type order by period_type");
  console.log("\nrounds by period_type:");
  p.rows.forEach((r) => console.log("  " + r.period_type + ": " + r.c + " rows, " + r.min_t + " -> " + r.max_t));
  await pool.end();
})().catch((e) => { console.error("ERR: " + e.message); process.exit(1); });
