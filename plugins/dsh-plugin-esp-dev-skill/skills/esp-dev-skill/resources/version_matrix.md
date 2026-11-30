# 版本基线与差异矩阵

技能内容是**快照**，不绑定某一个 ESP-IDF 版本。本文件记录三件事：整理基准、每类写法的**最低版本**、以及跨版本真正会变的地方。

---

## 1. 整理基准

| 项 | 值 |
|---|---|
| ESP-IDF | **v5.5.5**（核对方式：本机 `frameworks/esp-idf-v5.5.5/components/esp_common/include/esp_idf_version.h` → `5.5.5`） |
| Arduino-ESP32 | **core 3.x** 写法 |
| ESP8266 RTOS SDK | **v3.x** |
| 内容快照时间 | 2026-11 |

一句话：**技能按 ESP-IDF v5.x 写，其中涉及 `esp_driver_*` 组件名、以及新 I2C 驱动作法的配方要求 5.2 / 5.3 以上。**

各 `repos/<repo>/resources/api_reference.md` 里的函数签名是对着快照那一刻的上游源码抄的；**它们不带版本号，所以绝不能当成"你那个版本一定有"的证据**。

---

## 2. 动手前的版本确认（不是可选项）

按顺序取证，任何一步拿不到就说明白"版本未知"，不要靠猜：

1. **工具链版本** —— `idf.py --version`，或 `$IDF_PATH/version.txt`、`$IDF_PATH/components/esp_common/include/esp_idf_version.h`
2. **工程配置** —— `sdkconfig` / `sdkconfig.defaults`（`CONFIG_*` 到底开没开）
3. **组件依赖** —— `idf_component.yml`（组件名与版本约束）
4. **组件引用方式** —— `CMakeLists.txt` 里的 `REQUIRES` / `PRIV_REQUIRES`
5. **Arduino 工程** —— `platformio.ini` 的 `platform`，或 Arduino IDE 里板卡对应的 core 版本
6. **ESP8266** —— SDK 根目录 `version.txt`

与技能基线冲突时：**以用户工程为准**，并明确指出"你的版本与技能基线不同，差异在哪"。

---

## 3. 最低版本表（按写法，不按仓库）

| 写法 / 能力 | 最低版本 | 依据 |
|---|---|---|
| `esp_driver_gpio`、`esp_driver_i2c`、`esp_driver_gptimer`、`esp_driver_ledc`、`esp_driver_uart` 等**组件名** | **5.3** | IDF 5.3 迁移指南 `peripherals.rst`："the original peripheral drivers under the `driver` component were split into separate components"。5.2 及更早这些驱动都在 `driver` 组件里，写 `esp_driver_i2c` 会找不到组件 |
| 新 I2C 主机 API `i2c_new_master_bus` / `i2c_master_bus_add_device` / `i2c_master_transmit_receive` | **5.2** | IDF 5.2 迁移指南 `peripherals.rst`："I2C driver has been redesigned"；`i2c_config_t`、`i2c_mode_t`、`i2c_rw_t` 等旧类型废弃 |
| 旧 I2C API `i2c_driver_install` / `i2c_param_config` / `i2c_cmd_link_create` | 4.x 起可用（5.5 仍在 `components/driver/i2c`，属旧驱动） | 本机 5.5.5 源码 |
| `gptimer_*`（替代 `timer_group_*`）、`pcnt_unit_config`（替代 `pcnt_unit_t`）、`esp_eth_set_default_handlers` 已移除 | **5.0** | IDF 5.0 迁移指南 `peripherals.rst` / `networking.rst` |
| `esp_ble_gattc_enh_open` | 5.x 新增 API（旧的 `esp_ble_gattc_open` 仍在） | 本机 5.5.5 `components/bt/host/bluedroid/api/include/api/esp_gattc_api.h` |

> 配方里出现的 `#include`、组件名、Kconfig 符号，都要落到你 ID 的版本上再核一次。

---

## 4. 明确写死了上游版本的模块

| 模块 | 版本约束 | 出处 |
|---|---|---|
| `esp-zigbee-sdk` | ESP Zigbee SDK **v2.x**，ESP-IDF **≥5.2**，`espressif/esp-zigbee-lib >=2.0.0` | `repos/esp-zigbee-sdk/SKILL.md` |
| `esp-claw` | 案例按 ESP-IDF **v5.5.4** 编译 | `repos/esp-claw/recipes/build_and_flash.md` |
| `esp-lowcode-matter` | 案例按 ESP-IDF **v5.3** | `repos/esp-lowcode-matter/recipes/getting_started.md` |
| `ESP8266_RTOS_SDK` | 仅 **v3.x**；NonOS SDK 与 RTOS SDK v2 的 API 完全不同，不在覆盖范围 | `repos/ESP8266_RTOS_SDK/SKILL.md` |

---

## 5. Arduino-ESP32：core 2.x 与 3.x 不能混用

| 能力 | core 2.x | core 3.x |
|---|---|---|
| LEDC | `ledcSetup(ch, freq, res)` + `ledcAttachPin(pin, ch)` + `ledcWrite(ch, duty)` | `ledcAttach(pin, freq, res)` / `ledcAttachChannel(...)` |
| 底层 | 基于 ESP-IDF 4.x | 基于 ESP-IDF 5.x |
| 技能采用的写法 | — | **3.x**（见 `repos/arduino-esp32/recipes/ledc_pwm.md`） |

Arduino 工程先确认 core 版本；仍是 2.x 的话，配方里的函数名要整套换回旧 API。

---

## 6. 查不到 / 对不上时怎么办

- 每个配方头部的 `Validation:` 行要求对着 selected version 核 API、Kconfig 符号、组件依赖 —— 不许跳过；
- 符号在本文件、`repos/<repo>/resources/`、组件头文件里都找不到 → 标 **unverified**，不要补造；
- 版本冲突时优先级：用户工程的 `sdkconfig` / 头文件 > 本技能快照 > 通用记忆；
- 涉及跨版本行为差异（same API 不同默认值、默认 Kconfig 变化）时，明确写出"该结论基于哪个版本"。

---

## 7. 自检工具

两个脚本都在 `scripts/` 下，不修改任何文件，可直接跑：

```bash
# 1. 先确认环境版本
python scripts/check_env.py
#   → baseline: ESP-IDF 5.5.5 ... ;  ESP-IDF: 5.5.5 [D:/.../esp-idf-v5.5.5]  vs baseline: same-major

# 2. 用真实 IDF 源码核对本技能引用的符号
python scripts/verify_against_idf.py . --idf D:/path/to/esp-idf --glob "repos/esp-idf/**/*.md"
#   → OK: 28 files, 0 unverified, 65 shorthand
```

`verify_against_idf.py` 会建四类索引：头文件里的标识符、`components/` 下的组件名、所有 Kconfig（含根目录与 `tools/`）里的 `CONFIG_*`、以及示例目录名与分区标签。命中任一类即视为已验证。

**适用范围**：只有 `repos/esp-idf/` 的 Kconfig 符号属于 IDF。其它模块（connectedhomeip、esp-adf、esp-matter、arduino-esp32 等）的 `CONFIG_*` 来自各自仓库的 Kconfig，用本脚本扫会产生大量"未验证"——那不代表有问题，去对应仓库的 `Kconfig*` 里查。

已知良性标记写在 `resources/.verify-ignore` 里（choice 名、PHY 型号等），新增时按行追加并注明原因。
