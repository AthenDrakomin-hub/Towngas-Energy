const { Pool } = require("pg");
const pool = new Pool({
  connectionString: "postgresql://cnx:cnx_dev_2026@127.0.0.1:5432/cnx_prod",
});
(async () => {
  const r = await pool.query(
    "select c.relname as table_name, pg_get_userbyid(c.relowner) as owner from pg_class c where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace order by c.relname"
  );
  r.rows.forEach((row) => console.log(row.table_name, "| owner:", row.owner));
  const roleInfo = await pool.query("select rolname, rolsuper, rolcanlogin from pg_roles");
  console.log("\nroles: " + roleInfo.rows.map((r) => r.rolname + (r.rolsuper ? "(super)" : "") + (r.rolcanlogin ? "(login)" : "")).join(", "));
  const me = await pool.query("select current_user, current_database()");
  console.log("me: " + me.rows[0].current_user + " @ " + me.rows[0].current_database);
  await pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
