-- ============================================================
-- 能源托管 / 能碳平台 领域模型（energy_* 前缀，与竞猜业务 schema 隔离）
-- 对应文档：docs/舜通云能源托管平台-竞建方案.md
-- 执行：psql -U cnx -d cnx_prod -f sql/010_energy_domain.sql
-- 设计要点：
--   1) org_path 前缀授权，支持 区域→机构→项目→楼栋 四级数据域
--   2) 电价方案版本化，历史账单可重算
--   3) 时序表按月分区，quality 质量码控制是否参与结算
--   4) energy_savings 唯一约束 (project_id, period) 保证重算幂等
-- ============================================================

-- ===== 一、组织与台账 =====

CREATE TABLE IF NOT EXISTS energy_orgs (
  id            SERIAL PRIMARY KEY,
  parent_id     INTEGER REFERENCES energy_orgs(id),
  org_path      TEXT NOT NULL DEFAULT '',              -- 如 '1/12/135/'，前缀匹配做数据域授权
  code          TEXT NOT NULL,
  name          TEXT NOT NULL,
  level         SMALLINT NOT NULL DEFAULT 3,           -- 1区域 2机构 3项目 4楼栋
  org_type      TEXT NOT NULL DEFAULT 'government',    -- government/hospital/school/venue/park/industry
  admin_region  TEXT,                                  -- 行政区划码
  area_m2       NUMERIC(14,2),
  head_count    INTEGER,                               -- 在编/在校/在院人数（人均指标分母）
  bed_count     INTEGER,
  address       TEXT,
  lng           NUMERIC(10,6),
  lat           NUMERIC(10,6),
  status        TEXT NOT NULL DEFAULT 'active',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS energy_orgs_code_uq ON energy_orgs (code);
CREATE INDEX IF NOT EXISTS energy_orgs_path_idx ON energy_orgs (org_path text_pattern_ops);

-- 托管项目（合同台账，对应 287 号文 8 个环节）
CREATE TABLE IF NOT EXISTS energy_projects (
  id                SERIAL PRIMARY KEY,
  org_id            INTEGER NOT NULL REFERENCES energy_orgs(id),
  code              TEXT NOT NULL,
  name              TEXT NOT NULL,
  owner_name        TEXT,                              -- 业主单位
  provider_name     TEXT,                              -- 能源服务商（我方）
  contract_no       TEXT,
  contract_start    DATE,
  contract_end      DATE,
  stage             TEXT NOT NULL DEFAULT 'assessment',-- assessment/procure/sign/implement/adjust/evaluate/asset/settle
  model             TEXT NOT NULL DEFAULT 'share',     -- share 分成型 / fixed 托管费包干型
  baseline_year     SMALLINT,
  committed_rate    NUMERIC(6,3),                      -- 承诺节能率 %
  share_ratio       NUMERIC(6,3),                      -- 服务商分成比例 %
  guarantee_fee     NUMERIC(14,2),                     -- 年度托管费基数
  status            TEXT NOT NULL DEFAULT 'active',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS energy_projects_code_uq ON energy_projects (code);
CREATE INDEX IF NOT EXISTS energy_projects_org_idx ON energy_projects (org_id);

-- 楼栋（带版本，改扩建留痕）
CREATE TABLE IF NOT EXISTS energy_buildings (
  id          SERIAL PRIMARY KEY,
  project_id  INTEGER NOT NULL REFERENCES energy_projects(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  usage_type  TEXT NOT NULL DEFAULT 'office',          -- office/ward/teaching/dorm/canteen/lab
  floors      SMALLINT,
  area_m2     NUMERIC(12,2) NOT NULL,
  version     SMALLINT NOT NULL DEFAULT 1,
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to   DATE,
  UNIQUE (project_id, name, version)
);
CREATE INDEX IF NOT EXISTS energy_buildings_project_idx ON energy_buildings (project_id);

-- ===== 二、设备 / 计量 / 遥测点 =====

CREATE TABLE IF NOT EXISTS energy_devices (
  id           SERIAL PRIMARY KEY,
  project_id   INTEGER NOT NULL REFERENCES energy_projects(id) ON DELETE CASCADE,
  building_id  INTEGER REFERENCES energy_buildings(id),
  parent_id    INTEGER REFERENCES energy_devices(id),   -- 设备层级（开闭所→变电所→回路）
  code         TEXT NOT NULL,
  name         TEXT NOT NULL,
  category     TEXT NOT NULL,                           -- dist/pv/bess/ac/lighting/water/gas/steam/ev
  model        TEXT,
  rated_power  NUMERIC(12,3),
  attrs        JSONB NOT NULL DEFAULT '{}',             -- 光伏容量/储能 SOC 区间/空调匹数等
  gateway_sn   TEXT,
  online       BOOLEAN NOT NULL DEFAULT FALSE,
  last_seen_at TIMESTAMPTZ,
  status       TEXT NOT NULL DEFAULT 'active',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS energy_devices_code_uq ON energy_devices (project_id, code);
CREATE INDEX IF NOT EXISTS energy_devices_category_idx ON energy_devices (category);

CREATE TABLE IF NOT EXISTS energy_meters (
  id          SERIAL PRIMARY KEY,
  device_id   INTEGER NOT NULL REFERENCES energy_devices(id) ON DELETE CASCADE,
  parent_id   INTEGER REFERENCES energy_meters(id),     -- 多级配电拓扑树
  meter_no    TEXT NOT NULL,
  name        TEXT NOT NULL,
  energy_type TEXT NOT NULL DEFAULT 'elec',             -- elec/water/gas/steam/heat
  point_type  TEXT NOT NULL DEFAULT 'sub',              -- main 总表 / sub 分表
  ratio_ct    NUMERIC(10,4) NOT NULL DEFAULT 1,
  ratio_pt    NUMERIC(10,4) NOT NULL DEFAULT 1,
  tariff_plan_id INTEGER,
  status      TEXT NOT NULL DEFAULT 'active'
);
CREATE UNIQUE INDEX IF NOT EXISTS energy_meters_no_uq ON energy_meters (meter_no);
CREATE INDEX IF NOT EXISTS energy_meters_device_idx ON energy_meters (device_id);
CREATE INDEX IF NOT EXISTS energy_meters_parent_idx ON energy_meters (parent_id);

CREATE TABLE IF NOT EXISTS energy_points (
  id         SERIAL PRIMARY KEY,
  meter_id   INTEGER NOT NULL REFERENCES energy_meters(id) ON DELETE CASCADE,
  point_code TEXT NOT NULL,
  metric     TEXT NOT NULL,                              -- ua/ub/uc/ia/ib/ic/p/q/s/pf/ep/pf_kwh
  unit       TEXT NOT NULL DEFAULT 'kW',
  scale      NUMERIC(12,6) NOT NULL DEFAULT 1,
  offset_val NUMERIC(12,6) NOT NULL DEFAULT 0,
  UNIQUE (meter_id, metric)
);

-- ===== 三、时序数据（15 分钟原表按月分区 + 日聚合） =====

CREATE TABLE IF NOT EXISTS energy_ts_15m (
  meter_id    INTEGER NOT NULL,
  ts          TIMESTAMPTZ NOT NULL,
  energy_type TEXT NOT NULL DEFAULT 'elec',
  value       NUMERIC(18,4) NOT NULL,
  quality     SMALLINT NOT NULL DEFAULT 0,              -- 0正常 1插值 2估算 3异常 9人工
  PRIMARY KEY (meter_id, ts)
) PARTITION BY RANGE (ts);

-- 分区示例（生产环境按脚本批量建 24~36 个月分区）
CREATE TABLE IF NOT EXISTS energy_ts_15m_2026m12 PARTITION OF energy_ts_15m
  FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');

CREATE INDEX IF NOT EXISTS energy_ts_15m_ts_brin ON energy_ts_15m USING BRIN (ts);

CREATE TABLE IF NOT EXISTS energy_ts_daily (
  meter_id    INTEGER NOT NULL,
  day         DATE NOT NULL,
  energy_type TEXT NOT NULL DEFAULT 'elec',
  tip_kwh     NUMERIC(18,4) NOT NULL DEFAULT 0,
  peak_kwh    NUMERIC(18,4) NOT NULL DEFAULT 0,
  flat_kwh    NUMERIC(18,4) NOT NULL DEFAULT 0,
  valley_kwh  NUMERIC(18,4) NOT NULL DEFAULT 0,
  total_kwh   NUMERIC(18,4) NOT NULL DEFAULT 0,
  max_demand  NUMERIC(12,4),
  quality     SMALLINT NOT NULL DEFAULT 0,
  PRIMARY KEY (meter_id, day)
);
CREATE INDEX IF NOT EXISTS energy_ts_daily_day_idx ON energy_ts_daily (day);

-- ===== 四、电价与账单（版本化） =====

CREATE TABLE IF NOT EXISTS energy_tariff_plans (
  id             SERIAL PRIMARY KEY,
  name           TEXT NOT NULL,
  region         TEXT,
  category       TEXT NOT NULL DEFAULT 'general',       -- industry/general/agri/resident
  voltage_level  TEXT,                                  -- 1kV/10kV/35kV/110kV
  demand_price   NUMERIC(10,4) NOT NULL DEFAULT 0,      -- 元/kW·月
  capacity_price NUMERIC(10,4) NOT NULL DEFAULT 0,      -- 元/kVA·月
  pf_rule        JSONB NOT NULL DEFAULT '{}',           -- 力调考核规则
  effective_from DATE NOT NULL,
  effective_to   DATE,
  UNIQUE (name, effective_from)
);

CREATE TABLE IF NOT EXISTS energy_tariff_periods (
  id         SERIAL PRIMARY KEY,
  plan_id    INTEGER NOT NULL REFERENCES energy_tariff_plans(id) ON DELETE CASCADE,
  season     TEXT NOT NULL DEFAULT 'all',               -- all/summer/winter
  period_type TEXT NOT NULL,                            -- tip/peak/flat/valley
  start_time TIME NOT NULL,
  end_time   TIME NOT NULL,
  price      NUMERIC(10,4) NOT NULL
);
CREATE INDEX IF NOT EXISTS energy_tariff_periods_plan_idx ON energy_tariff_periods (plan_id);

CREATE TABLE IF NOT EXISTS energy_bills (
  id            SERIAL PRIMARY KEY,
  meter_id      INTEGER REFERENCES energy_meters(id),
  project_id    INTEGER NOT NULL REFERENCES energy_projects(id) ON DELETE CASCADE,
  bill_month    DATE NOT NULL,
  total_kwh     NUMERIC(18,4) NOT NULL DEFAULT 0,
  tip_kwh       NUMERIC(18,4) NOT NULL DEFAULT 0,
  peak_kwh      NUMERIC(18,4) NOT NULL DEFAULT 0,
  flat_kwh      NUMERIC(18,4) NOT NULL DEFAULT 0,
  valley_kwh    NUMERIC(18,4) NOT NULL DEFAULT 0,
  energy_fee    NUMERIC(14,2) NOT NULL DEFAULT 0,
  demand_fee    NUMERIC(14,2) NOT NULL DEFAULT 0,
  capacity_fee  NUMERIC(14,2) NOT NULL DEFAULT 0,
  pf_fee        NUMERIC(14,2) NOT NULL DEFAULT 0,       -- 力调电费，带符号
  other_fee     NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_fee     NUMERIC(14,2) NOT NULL DEFAULT 0,
  max_demand    NUMERIC(12,4),
  source        TEXT NOT NULL DEFAULT 'auto',           -- auto/manual/import
  raw           JSONB NOT NULL DEFAULT '{}',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS energy_bills_uq ON energy_bills (project_id, meter_id, bill_month);

-- ===== 五、基准 / 核算 / 排放因子 =====

CREATE TABLE IF NOT EXISTS energy_baselines (
  id            SERIAL PRIMARY KEY,
  project_id    INTEGER NOT NULL REFERENCES energy_projects(id) ON DELETE CASCADE,
  baseline_year SMALLINT NOT NULL,
  energy_type   TEXT NOT NULL DEFAULT 'elec',
  metric_key    TEXT NOT NULL DEFAULT 'intensity_area', -- intensity_area/absolute/head_count
  baseline_value NUMERIC(18,4) NOT NULL,
  unit          TEXT NOT NULL,
  method        TEXT NOT NULL DEFAULT 'simple',         -- simple/hdd_cdd/regression
  hdd           NUMERIC(10,2),
  cdd           NUMERIC(10,2),
  alpha         NUMERIC(8,5),                           -- 采暖敏感系数
  beta          NUMERIC(8,5),                           -- 制冷敏感系数
  coef_json     JSONB NOT NULL DEFAULT '{}',            -- 回归系数、样本区间、R²
  confidence    TEXT NOT NULL DEFAULT 'medium',
  locked        BOOLEAN NOT NULL DEFAULT FALSE,         -- 签约锁定后禁止改
  UNIQUE (project_id, baseline_year, energy_type, metric_key)
);

CREATE TABLE IF NOT EXISTS energy_savings (
  id              SERIAL PRIMARY KEY,
  project_id      INTEGER NOT NULL REFERENCES energy_projects(id) ON DELETE CASCADE,
  period          TEXT NOT NULL,                        -- '2026-11' 或 '2026'
  baseline_energy NUMERIC(18,4) NOT NULL DEFAULT 0,
  actual_energy   NUMERIC(18,4) NOT NULL DEFAULT 0,
  saved_energy    NUMERIC(18,4) NOT NULL DEFAULT 0,
  saving_rate     NUMERIC(8,4)  NOT NULL DEFAULT 0,
  baseline_cost   NUMERIC(14,2) NOT NULL DEFAULT 0,
  actual_cost     NUMERIC(14,2) NOT NULL DEFAULT 0,
  saved_cost      NUMERIC(14,2) NOT NULL DEFAULT 0,
  -- 四源拆分：①电量节省 ②峰谷转移 ③基本电费/需量 ④力调电费
  breakdown       JSONB NOT NULL DEFAULT '{"energy":0,"peak_valley":0,"demand":0,"pf":0}',
  share_ratio     NUMERIC(6,3),
  provider_share  NUMERIC(14,2) NOT NULL DEFAULT 0,
  owner_share     NUMERIC(14,2) NOT NULL DEFAULT 0,
  method          TEXT NOT NULL DEFAULT 'simple',
  status          TEXT NOT NULL DEFAULT 'draft',        -- draft/confirmed/settled
  recalculated_at TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (project_id, period)
);

CREATE TABLE IF NOT EXISTS emission_factors (
  id          SERIAL PRIMARY KEY,
  year        SMALLINT NOT NULL,
  energy_type TEXT NOT NULL,
  factor      NUMERIC(12,6) NOT NULL,
  unit        TEXT NOT NULL DEFAULT 'kgCO2/kWh',
  ce_factor   NUMERIC(12,6),                            -- 折标煤系数 kgce/单位
  ce_type     TEXT NOT NULL DEFAULT 'equivalent',       -- equivalent 当量 / equal_value 等价值
  source      TEXT,
  UNIQUE (year, energy_type, ce_type)
);

-- ===== 六、控制策略与指令 =====

CREATE TABLE IF NOT EXISTS control_strategies (
  id              SERIAL PRIMARY KEY,
  project_id      INTEGER NOT NULL REFERENCES energy_projects(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  target_type     TEXT NOT NULL,                        -- lighting/ac/bess/pv
  scope           JSONB NOT NULL DEFAULT '{}',          -- 站点/区域/设备白名单
  schedule        JSONB NOT NULL DEFAULT '{}',          -- 执行时段、节假日例外
  params          JSONB NOT NULL DEFAULT '{}',          -- 亮度/温度/风速阈值
  enabled         BOOLEAN NOT NULL DEFAULT FALSE,
  expected_saving NUMERIC(14,2),
  remark          TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS control_strategy_effects (
  id              SERIAL PRIMARY KEY,
  strategy_id     INTEGER NOT NULL REFERENCES control_strategies(id) ON DELETE CASCADE,
  period          TEXT NOT NULL,
  enabled_saving  NUMERIC(18,4) NOT NULL DEFAULT 0,
  potential_saving NUMERIC(18,4) NOT NULL DEFAULT 0,
  before_kwh      NUMERIC(18,4) NOT NULL DEFAULT 0,
  after_kwh       NUMERIC(18,4) NOT NULL DEFAULT 0,
  method          TEXT NOT NULL DEFAULT 'baseline_compare',
  UNIQUE (strategy_id, period)
);

CREATE TABLE IF NOT EXISTS control_commands (
  id          SERIAL PRIMARY KEY,
  project_id  INTEGER NOT NULL REFERENCES energy_projects(id) ON DELETE CASCADE,
  device_id   INTEGER REFERENCES energy_devices(id),
  strategy_id INTEGER REFERENCES control_strategies(id),
  action      TEXT NOT NULL,                            -- set_temp/set_brightness/power
  payload     JSONB NOT NULL DEFAULT '{}',
  operator    TEXT,
  status      TEXT NOT NULL DEFAULT 'pending',          -- pending/sent/acked/failed
  retry       SMALLINT NOT NULL DEFAULT 0,
  ack_at      TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS control_commands_status_idx ON control_commands (status, created_at);

-- ===== 七、末端设备（单灯 / 逐台内机） =====

CREATE TABLE IF NOT EXISTS lighting_devices (
  id            SERIAL PRIMARY KEY,
  device_id     INTEGER NOT NULL REFERENCES energy_devices(id) ON DELETE CASCADE,
  point_no      TEXT NOT NULL,
  floor_name    TEXT,
  rated_power   NUMERIC(8,3),
  brightness    SMALLINT DEFAULT 100,
  run_hours     NUMERIC(10,2) NOT NULL DEFAULT 0,
  energy_total  NUMERIC(14,4) NOT NULL DEFAULT 0,
  online        BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (device_id, point_no)
);

CREATE TABLE IF NOT EXISTS ac_units (
  id            SERIAL PRIMARY KEY,
  device_id     INTEGER NOT NULL REFERENCES energy_devices(id) ON DELETE CASCADE,
  indoor_no     TEXT NOT NULL,
  floor_name    TEXT,
  set_temp      NUMERIC(4,1),
  room_temp     NUMERIC(4,1),
  mode          TEXT DEFAULT 'cool',                    -- cool/heat/fan/dry/auto
  fan_speed     TEXT DEFAULT 'auto',
  online        BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (device_id, indoor_no)
);

-- ===== 八、新能源 =====

CREATE TABLE IF NOT EXISTS pv_plants (
  id              SERIAL PRIMARY KEY,
  project_id      INTEGER NOT NULL REFERENCES energy_projects(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  capacity_kwp    NUMERIC(12,3) NOT NULL,
  grid_meter_id   INTEGER REFERENCES energy_meters(id),
  inverter_count  SMALLINT,
  anti_reverse    BOOLEAN NOT NULL DEFAULT TRUE,
  feed_in_price   NUMERIC(10,4),
  commission_date DATE
);

CREATE TABLE IF NOT EXISTS pv_daily (
  id           SERIAL PRIMARY KEY,
  plant_id     INTEGER NOT NULL REFERENCES pv_plants(id) ON DELETE CASCADE,
  day          DATE NOT NULL,
  generation_kwh NUMERIC(18,4) NOT NULL DEFAULT 0,
  self_use_kwh NUMERIC(18,4) NOT NULL DEFAULT 0,
  export_kwh   NUMERIC(18,4) NOT NULL DEFAULT 0,
  revenue      NUMERIC(14,2) NOT NULL DEFAULT 0,
  quality      SMALLINT NOT NULL DEFAULT 0,
  UNIQUE (plant_id, day)
);

CREATE TABLE IF NOT EXISTS bess_units (
  id             SERIAL PRIMARY KEY,
  project_id     INTEGER NOT NULL REFERENCES energy_projects(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  capacity_kwh   NUMERIC(12,3) NOT NULL,
  power_kw       NUMERIC(12,3) NOT NULL,
  pcs_count      SMALLINT,
  efficiency     NUMERIC(5,4) NOT NULL DEFAULT 0.90    -- 往返效率，用于套利测算
);

CREATE TABLE IF NOT EXISTS bess_records (
  id            SERIAL PRIMARY KEY,
  unit_id       INTEGER NOT NULL REFERENCES bess_units(id) ON DELETE CASCADE,
  day           DATE NOT NULL,
  charge_kwh    NUMERIC(18,4) NOT NULL DEFAULT 0,
  discharge_kwh NUMERIC(18,4) NOT NULL DEFAULT 0,
  soc_start     NUMERIC(5,2),
  soc_end       NUMERIC(5,2),
  arbitrage     NUMERIC(14,2) NOT NULL DEFAULT 0,
  strategy_id   INTEGER REFERENCES control_strategies(id),
  UNIQUE (unit_id, day)
);

-- ===== 九、考核与报表 =====

CREATE TABLE IF NOT EXISTS kpi_targets (
  id          SERIAL PRIMARY KEY,
  org_id      INTEGER NOT NULL REFERENCES energy_orgs(id) ON DELETE CASCADE,
  project_id  INTEGER REFERENCES energy_projects(id) ON DELETE CASCADE,
  year        SMALLINT NOT NULL,
  kpi_code    TEXT NOT NULL,                            -- intensity_energy/intensity_carbon/water_per_capita
  target_value NUMERIC(14,4) NOT NULL,
  actual_value NUMERIC(14,4),
  unit        TEXT NOT NULL,
  baseline_value NUMERIC(14,4),
  status      TEXT NOT NULL DEFAULT 'tracking',
  UNIQUE (org_id, project_id, year, kpi_code)
);

CREATE TABLE IF NOT EXISTS carbon_accounts (
  id          SERIAL PRIMARY KEY,
  project_id  INTEGER NOT NULL REFERENCES energy_projects(id) ON DELETE CASCADE,
  period      TEXT NOT NULL,
  scope1_kg   NUMERIC(18,4) NOT NULL DEFAULT 0,         -- 直接排放（燃气/自备）
  scope2_kg   NUMERIC(18,4) NOT NULL DEFAULT 0,         -- 间接排放（外购电/热）
  total_kg    NUMERIC(18,4) NOT NULL DEFAULT 0,
  intensity   NUMERIC(14,6),                            -- kgCO2/m²
  method      TEXT NOT NULL DEFAULT 'factor',
  UNIQUE (project_id, period)
);

CREATE TABLE IF NOT EXISTS energy_reports (
  id          SERIAL PRIMARY KEY,
  project_id  INTEGER REFERENCES energy_projects(id) ON DELETE CASCADE,
  org_id      INTEGER REFERENCES energy_orgs(id) ON DELETE CASCADE,
  report_type TEXT NOT NULL,                            -- daily/monthly/annual/kpi/diagnosis/feasibility
  period      TEXT NOT NULL,
  file_url    TEXT,
  payload     JSONB NOT NULL DEFAULT '{}',
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ===== 十、运维与数据治理 =====

CREATE TABLE IF NOT EXISTS alarms (
  id          SERIAL PRIMARY KEY,
  project_id  INTEGER NOT NULL REFERENCES energy_projects(id) ON DELETE CASCADE,
  device_id   INTEGER REFERENCES energy_devices(id),
  point_code  TEXT,
  level       SMALLINT NOT NULL DEFAULT 2,              -- 1严重 2重要 3提示
  rule        TEXT NOT NULL,
  message     TEXT,
  triggered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  acked_at    TIMESTAMPTZ,
  recovered_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS alarms_open_idx ON alarms (project_id, recovered_at);

CREATE TABLE IF NOT EXISTS work_orders (
  id          SERIAL PRIMARY KEY,
  project_id  INTEGER NOT NULL REFERENCES energy_projects(id) ON DELETE CASCADE,
  device_id   INTEGER REFERENCES energy_devices(id),
  alarm_id    INTEGER REFERENCES alarms(id),
  order_type  TEXT NOT NULL DEFAULT 'repair',           -- repair/inspect/rectify
  title       TEXT NOT NULL,
  detail      TEXT,
  assignee    TEXT,
  status      TEXT NOT NULL DEFAULT 'open',             -- open/doing/done/closed
  due_at      TIMESTAMPTZ,
  closed_at   TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inspections (
  id          SERIAL PRIMARY KEY,
  project_id  INTEGER NOT NULL REFERENCES energy_projects(id) ON DELETE CASCADE,
  device_id   INTEGER REFERENCES energy_devices(id),
  plan_name   TEXT,
  checklist   JSONB NOT NULL DEFAULT '[]',
  result      JSONB NOT NULL DEFAULT '{}',
  inspector   TEXT,
  inspected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS data_quality_logs (
  id          BIGSERIAL PRIMARY KEY,
  meter_id    INTEGER,
  day         DATE NOT NULL,
  expected_points INTEGER NOT NULL DEFAULT 96,
  actual_points   INTEGER NOT NULL DEFAULT 0,
  online_rate  NUMERIC(6,3),
  complete_rate NUMERIC(6,3),
  rule_hit    JSONB NOT NULL DEFAULT '{}',              -- 负值/跳变/常量/超量程命中计数
  chain_hash  TEXT,                                     -- sha256(prev_hash || day || payload)
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (meter_id, day)
);
CREATE INDEX IF NOT EXISTS data_quality_logs_day_idx ON data_quality_logs (day);

-- ===== 十一、种子：常用排放因子（按年度公告替换，勿硬编码在代码里） =====
INSERT INTO emission_factors (year, energy_type, factor, unit, ce_factor, ce_type, source) VALUES
  (2024, 'elec',  0.536600, 'kgCO2/kWh', 0.122900, 'equivalent',  'GB/T 2589 + 年度电力排放因子公告'),
  (2024, 'gas',   2.162000, 'kgCO2/m3',  1.214300, 'equivalent',  'GB/T 2589 天然气 12.143 tce/万m³'),
  (2024, 'water', 0.168000, 'kgCO2/m3',  0.242900, 'equivalent',  '供水能耗法估算'),
  (2024, 'steam', 0.110000, 'kgCO2/kg',  0.094300, 'equivalent',  '1.0MPa 饱和蒸汽')
ON CONFLICT (year, energy_type, ce_type) DO NOTHING;
