#!/bin/bash
set -e
sudo -u postgres psql -d cnx_prod -Atc \
  "select tablename from pg_tables where schemaname='public' and tableowner='postgres' order by tablename" \
  | sed 's/.*/ALTER TABLE & OWNER TO cnx;/' > /tmp/reown.sql
echo "generated $(wc -l < /tmp/reown.sql) statements"
echo "--- applying ---"
sudo -u postgres psql -d cnx_prod -f /tmp/reown.sql
echo "--- verify: postgres-owned tables left (should be 0) ---"
sudo -u postgres psql -d cnx_prod -Atc "select count(*) from pg_tables where schemaname='public' and tableowner='postgres'"
