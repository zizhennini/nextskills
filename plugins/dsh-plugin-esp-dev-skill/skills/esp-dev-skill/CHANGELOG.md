## 1.3.0

用本机 ESP-IDF v5.5.5 对 `repos/esp-idf/` 做符号级核验（头文件 / 组件名 / Kconfig / 示例），修掉以下**真实错误**：

- `CONFIG_SPIFLASH_ENABLE_ENCRYPTED_READ_WRITE` → 正确名是 `CONFIG_SPI_FLASH_ENABLE_ENCRYPTED_READ_WRITE`
- `CONFIG_BT_HFP_ENABLED` → `CONFIG_BT_HFP_ENABLE`
- `CONFIG_LEDC_CTRL_FUNC_IN_RDMA` → `CONFIG_LEDC_CTRL_FUNC_IN_IRAM`
- `CONFIG_PM_SLP_DEFAULT_PARAMS_OPTIMIZE` → `CONFIG_PM_SLP_DEFAULT_PARAMS_OPT`
- `CONFIG_FATFS_LFN_ENABLED` → choice `FATFS_LONG_FILENAMES` 下的 `CONFIG_FATFS_LFN_HEAP` / `_STACK` / `_NONE`
- `CONFIG_IDF_TARGET_ARCH` → 拆成 `CONFIG_IDF_TARGET_ARCH_XTENSA` / `_RISCV`
- `CONFIG_PARTITION_TABLE_TYPE` → 只是 choice 名，实际选项是 `CONFIG_PARTITION_TABLE_SINGLE_APP` / `_TWO_OTA` / `_CUSTOM` 等（3 处）
- `CONFIG_LOG_TIMESTAMP_SOURCE` / `CONFIG_ESP_WIFI_TX_BUFFER` → 均为 choice 名，改为其下的具体选项
- `CONFIG_COMPILER_OPTIMIZATION_*` 的取值更正为 `_DEBUG` / `_SIZE` / `_PERF` / `_NONE`
- `CONFIG_BT_A2DP_CODEC_AAC_ENABLED` **不存在**：IDF 内置 A2DP 只有 SBC，AAC 需 `CONFIG_BT_A2DP_USE_EXTERNAL_CODEC`（3 处）
- `eth_phy_yt8531_specific_init` **不存在**：IDF 5.5 的 esp_eth 没有 YT8531 驱动，改为 generic + `esp_eth_ioctl` 的说法
- `set_xon_q_size` → `esp_mesh_set_xon_qsize`
- 分区 API 头文件路径 `components/spi_flash/include/esp_partition.h` → `components/esp_partition/include/esp_partition.h`
- 示例清单里的 `a2dp_sink_stream_aac` / `a2dp_source_aac` 已不存在，改为 `a2dp_sink_stream` / `a2dp_source`
- PHY 构造函数写法统一为真实函数名：`esp_eth_phy_new_lan87xx` / `esp_eth_phy_new_rtl8201` 等

新增工具：

- `scripts/verify_against_idf.py`：把技能里每个反引号标识符对照真实 IDF 校验（头文件标识符、组件名、Kconfig、示例名与分区标签四类索引；支持 `--config-only`、`--json`、`--glob`、`--strict`，以及 `resources/.verify-ignore` 良性标记表）。
- `scripts/check_env.py`：打印本机 ESP-IDF 版本并与技能基线比较。
- `resources/version_matrix.md` 增加第 7 节「自检工具」，说明两者用法与适用范围。

`repos/esp-idf/` 现为 0 处未验证（28 个文件、65 处合理简写）。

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