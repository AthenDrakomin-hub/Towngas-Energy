const { Client } = require("pg");
const c = new Client({ connectionString: "postgresql://cnx:cnx_dev_2026@127.0.0.1:5432/cnx_prod" });
(async () => {
  await c.connect();
  const r = await c.query("select has_database_privilege(current_user, current_database(), 'CREATE') as can_db, has_schema_privilege(current_user, 'public', 'USAGE') as can_schema, has_schema_privilege(current_user, 'public', 'CREATE') as can_create");
  console.log("db ALL: " + r.rows[0].can_db + " | schema USAGE: " + r.rows[0].can_schema + " | schema CREATE: " + r.rows[0].can_create);
  const t = await c.query("select tableowner from pg_tables where tablename = 'users' and schemaname = 'public'");
  console.log("users.owner: " + t.rows[0].tableowner);
  const roles = await c.query("select rolname, rolsuper, rolcreatedb, rolcanlogin from pg_roles where rolname in ('cnx','postgres')");
  roles.rows.forEach((row) => console.log("role: " + row.rolname + " super=" + row.rolsuper + " createdb=" + row.rolcreatedb + " login=" + row.rolcanlogin));
  await c.end();
})().catch((e) => { console.error("ERR: " + e.message); process.exit(1); });
