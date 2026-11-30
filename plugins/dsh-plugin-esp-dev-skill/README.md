# dsh-plugin-esp-dev-skill

[简体中文](README.md) | [English](README.en.md)

Espressif（ESP32 / ESP8266）开发技能的 DeepSeek Harness 插件。安装后在技能目录中提供 `esp-dev-skill`，按需加载。

内容来自 41 个 Espressif 官方仓库的文档与源码：554 个场景 recipe，171 份 API / 配置 / 陷阱参考。

## 结构

```text
skills/esp-dev-skill/
├── SKILL.md                 # 路由：定位模块 → 匹配 recipe → 查参考 → 校验
├── agents/openai.yaml       # Codex / ChatGPT 展示元数据（可选）
├── resources/               # 跨仓库索引、术语表、检索策略
├── repos/<repo>/
│   ├── SKILL.md             # 单仓库说明
│   ├── recipes/*.md         # 场景 recipe
│   └── resources/*.md       # API / 配置 / 示例 / 陷阱
└── scripts/                 # 结构校验与符号证据扫描
```

插件注册一个技能条目，正文与资料目录如下：

| 技能名 | 正文 | 资料根目录 |
|---|---|---|
| `esp-dev-skill` | `skills/esp-dev-skill/SKILL.md` | `skills/esp-dev-skill/` |

模型只看到技能名、描述与正文；41 个仓库的正文在需要时才由模型读取。

**版本基线**：ESP-IDF 5.x（内容用 v5.5.5 核对）、Arduino-ESP32 core 3.x、ESP8266 RTOS SDK v3.x。技能不绑定单一 IDF 版本，也不替你猜版本——`esp_driver_*` 组件名需 IDF **5.3+**、新 I2C 主机 API 需 **5.2+**，其余分界见技能内 `resources/version_matrix.md`。`SKILL.md` 的 **Version Check** 章节要求动手前先取证工具链与工程版本。

覆盖范围：

- 核心框架：ESP-IDF、Arduino-ESP32、ESP8266 RTOS SDK
- 协议与连接：Matter、Zigbee、Thread、BLE(NimBLE)、ESP-NOW、MQTT、Modbus、USB
- AI / 语音 / 视觉：ESP-SR、ESP-DL、ESP-Skainet、ESP-DSP、ESP-Vision、ESP-WHO
- 领域框架：ADF/GMF、Brookesia、Claw、IoT Solution、RainMaker、Wasmachine
- 安全：mbedTLS、TF-PSA-Crypto、esp_secure_cert_mgr

## 安装

从 npm 安装：

```bash
dsh plugin --profile desktop add dsh-plugin-esp-dev-skill
```

按提交安装（从 GitHub 固定到某个提交）：

```bash
dsh plugin --profile desktop add \
  "git+https://github.com/zizhennini/nextskills.git#<sha>&path:/plugins/dsh-plugin-esp-dev-skill"
```

本地源码安装（开发用，链接而非复制）：

```bash
dsh plugin --profile desktop add "D:/path/to/nextskills/plugins/dsh-plugin-esp-dev-skill"
```

要求 DSH `>=0.2.2-0`，需提供 `ctx.skills` 服务。

## 使用

安装并启用后，在对话中输入 `/` 于 **Skills** 分组选择 `esp-dev-skill`，或直接描述任务由技能描述触发。

技能生效后，模型先读 `SKILL.md` 的路由规则，再打开 `repos/<repo>/SKILL.md` 与对应 recipe，最后对照 `resources/` 中的 API、配置参考再写代码。

## 自检

技能自带两个只读脚本，用本机 IDF 核对内容：

```bash
# 打印本机 ESP-IDF 版本并与技能基线比较
python skills/esp-dev-skill/scripts/check_env.py

# 把技能里引用的符号对照真实 IDF 源码核验
python skills/esp-dev-skill/scripts/verify_against_idf.py skills/esp-dev-skill \
  --idf <ESP-IDF 路径> --glob "repos/esp-idf/**/*.md"
```

## 实现

- Host 入口 `index.js` 为手写 ESM，无依赖、无构建步骤，Git 安装后直接运行。
- 通过 `ctx.skills.registerProvider` 注册一个 provider，rank 600，`source: custom`。
- 自带 front-matter 解析，只读 `name`、`description`、`whenToUse`，不引入 YAML 依赖。
- 技能文件缺失或解析失败时记录一次警告并从目录移除该条目，不影响技能服务。

## 限制

- 内容是整理时的快照，不代表你本地 checkout 的 ESP-IDF 版本。`SKILL.md` 要求先核对用户工程的 `sdkconfig`、`idf_component.yml`、`CMakeLists.txt`，冲突时以用户工程为准。
- 只读插件自带目录：不联网、不修改项目文件、不执行构建。
- 上游 API 会变化；查不到的符号应标记为未验证，不得补造。

## 许可

[Apache-2.0](LICENSE)。技能内容整理自各上游 Espressif 仓库，其许可多为 Apache-2.0，详见仓库根目录的 [NOTICE](../../NOTICE)。