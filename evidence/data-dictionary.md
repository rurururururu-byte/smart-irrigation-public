# 双库数据字典

按 SQLite 表结构导出。PK 后的数字为主键位置。NOT NULL 仅列显式约束，INTEGER PRIMARY KEY 由 SQLite 分配行号。历史时间按试验当地 UTC+2 显示，模拟时间使用 UTC+8。

## demo.sqlite · commands

| 字段 | 类型 | 主键 | 显式 NOT NULL | 含义 |
|---|---|---|---|---|
| id | TEXT | 1 | — | 运行、命令或源记录编号，按所在表解释 |
| event | TEXT | — | — | 灌溉事件编号，程序关联命令和结算 |
| zone | TEXT | — | — | 分区 A、B、C 或共享环境 shared |
| action | TEXT | — | — | open 开启或 close 关闭 |
| sent_at | TEXT | — | — | 模拟指令发送时间 |
| ack_at | TEXT | — | — | 模拟回执时间 |
| status | TEXT | — | — | 回执状态，基线为 confirmed |

## demo.sqlite · runs

| 字段 | 类型 | 主键 | 显式 NOT NULL | 含义 |
|---|---|---|---|---|
| id | TEXT | 1 | — | 运行、命令或源记录编号，按所在表解释 |
| config | TEXT | — | 是 | 本轮配置 JSON |

## demo.sqlite · samples

| 字段 | 类型 | 主键 | 显式 NOT NULL | 含义 |
|---|---|---|---|---|
| source | TEXT | — | — | 模拟数据文件类别 |
| line | INTEGER | — | — | 模拟表为源行号，历史表为种植带编号 1 至 3 |
| zone | TEXT | 1 | — | 分区 A、B、C 或共享环境 shared |
| ts | TEXT | 3 | — | 带时区的场景采样时间 |
| metric | TEXT | 2 | — | 指标键 |
| raw | TEXT | — | — | 未转换的输入文本 |
| value | REAL | — | — | 校验后数值，异常时为空 |
| unit | TEXT | — | — | 数值单位 |
| quality | TEXT | — | — | ok 正常、range 越界、invalid 无法解析 |

## demo.sqlite · water

| 字段 | 类型 | 主键 | 显式 NOT NULL | 含义 |
|---|---|---|---|---|
| event | TEXT | 1 | — | 灌溉事件编号，程序关联命令和结算 |
| zone | TEXT | — | — | 分区 A、B、C 或共享环境 shared |
| start | TEXT | — | — | 确认开始时间 |
| end | TEXT | — | — | 确认结束时间 |
| volume_l | REAL | — | — | 模拟水量（L） |

## parma_v2.sqlite · environment

| 字段 | 类型 | 主键 | 显式 NOT NULL | 含义 |
|---|---|---|---|---|
| source_row | INTEGER | 1 | — | 原始 CSV 行号，含表头 |
| id | INTEGER | — | — | 运行、命令或源记录编号，按所在表解释 |
| device_identifier | TEXT | — | — | 源设备标识 |
| ts_generation | INTEGER | — | — | Unix 毫秒时间戳 |
| co2 | REAL | — | — | 二氧化碳（ppm） |
| humidity | REAL | — | — | 土壤或空气湿度（源说明 %RH） |
| pressure | REAL | — | — | 气压（hPa） |
| temperature | REAL | — | — | 土壤或空气温度（°C） |
| battery | REAL | — | — | 电池电量（%），缺失保留为空 |

## parma_v2.sqlite · indicators

| 字段 | 类型 | 主键 | 显式 NOT NULL | 含义 |
|---|---|---|---|---|
| source_row | INTEGER | 1 | — | 原始 CSV 行号，含表头 |
| ts_generation | INTEGER | — | — | Unix 毫秒时间戳 |
| gdd | REAL | — | — | 生长度日（°C·日） |
| standard_day_degree | REAL | — | — | 标准日度数指标（°C） |
| daily_mean_temperature | REAL | — | — | 日均温方法指标（°C） |
| daily_max_above_Tbase | REAL | — | — | 日最高温高于基温方法指标（°C） |
| daily_max | REAL | — | — | 日最高温方法指标（°C） |
| daily_max_reduction | REAL | — | — | 考虑上限温度折减的方法指标（°C） |
| ontario_units | REAL | — | — | 安大略热量单位指标（源说明 °C） |

## parma_v2.sqlite · meter

| 字段 | 类型 | 主键 | 显式 NOT NULL | 含义 |
|---|---|---|---|---|
| source_row | INTEGER | 1 | — | 原始 CSV 行号，含表头 |
| id | INTEGER | — | — | 运行、命令或源记录编号，按所在表解释 |
| ts_generation | INTEGER | — | — | Unix 毫秒时间戳 |
| device_identifier | TEXT | — | — | 源设备标识 |
| line | INTEGER | — | — | 模拟表为源行号，历史表为种植带编号 1 至 3 |
| current_volume | REAL | — | — | 水表原始示值，源说明 m³，量级待核实，不直接累加 |

## parma_v2.sqlite · soil

| 字段 | 类型 | 主键 | 显式 NOT NULL | 含义 |
|---|---|---|---|---|
| source_row | INTEGER | 1 | — | 原始 CSV 行号，含表头 |
| id | INTEGER | — | — | 运行、命令或源记录编号，按所在表解释 |
| ts_generation | INTEGER | — | — | Unix 毫秒时间戳 |
| device_identifier | TEXT | — | — | 源设备标识 |
| line | INTEGER | — | — | 模拟表为源行号，历史表为种植带编号 1 至 3 |
| electrical_conductivity | REAL | — | — | 土壤电导率（μS/cm） |
| humidity | REAL | — | — | 土壤或空气湿度（源说明 %RH） |
| temperature | REAL | — | — | 土壤或空气温度（°C） |
| battery | REAL | — | — | 电池电量（%），缺失保留为空 |

## 派生视图

soil_local、environment_local、meter_local、indicators_local 保留对应原始表字段，新增 zone 和 local_time。种植带 1、2、3 映射为 A、B、C。环境和农业指标标为 shared。local_time 是带 +02:00 的 ISO 时间文本。
