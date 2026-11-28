## 1.2.0

- 新增 `resources/version_matrix.md`：整理基准（ESP-IDF v5.5.5 核对）、按写法的**最低版本表**、跨版本断层与排查顺序。
  - `esp_driver_*` 组件名 → **5.3**（5.3 迁移指南：驱动从 `driver` 组件拆出）
  - 新 I2C 主机 API `i2c_new_master_bus` → **5.2**（5.2 迁移指南：I2C 驱动重构）
  - `gptimer_*` / `pcnt_unit_config` 等新驱动 → **5.0**
  - Arduino core 2.x 与 3.x 的 LEDC 写法对照；ESP8266 仅覆盖 RTOS SDK v3.x
- `SKILL.md` 新增 **Version Check** 章节：动手前必须取证工具链与工程版本，并声明回答基于哪个版本；`Stop Conditions` 增加"版本未知时的表述要求"。
- frontmatter `compatibility` 写明版本基线（ESP-IDF 5.x / Arduino core 3.x / ESP8266 RTOS SDK v3.x），版本号升到 1.2.0。
- 清掉 22 个 `resources/` 文件里残留的生成机本地路径（`repos/...`），统一改为技能内相对路径 `repos/<repo>/...`；`esp-idf/resources/api_reference.md` 补充版本基准说明。

## 1.0.0

- 主 `SKILL.md` 作路由：ESP 生态总览 + 分类路由表（6 类）+ 跨仓库原则 + 执行流程。
- 每个分支skill保留在 `repos/<repo>/`（SKILL.md + AGENTS.md + recipes/ + resources/）。
- 顶层 `resources/`：`recipe_index.md`、`repo_index.md`、`glossary.md`。