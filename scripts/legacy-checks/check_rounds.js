const { Pool } = require("pg");

const pool = new Pool({
  connectionString: "postgresql://cnx:cnx_dev_2026@127.0.0.1:5432/cnx_prod",
});

(async () => {
  const roundCols = await pool.query(
    "select column_name from information_schema.columns where table_name = 'rounds' order by ordinal_position"
  );
  console.log("rounds cols: " + roundCols.rows.map((r) => r.column_name).join(", "));

  const betCols = await pool.query(
    "select column_name from information_schema.columns where table_name = 'bets' order by ordinal_position"
  );
  console.log("bets cols: " + betCols.rows.map((r) => r.column_name).join(", "));

  const counts = await pool.query(
    "select (select count(*) from rounds) as rounds, (select count(*) from users) as users, (select count(*) from bets) as bets, (select count(*) from ledger_entries) as ledger"
  );
  console.log("row counts: " + JSON.stringify(counts.rows[0]));

  const pTypes = await pool.query("select distinct period_type from rounds order by period_type");
  console.log("period types: " + pTypes.rows.map((r) => r.period_type).join(", "));

  await pool.end();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
