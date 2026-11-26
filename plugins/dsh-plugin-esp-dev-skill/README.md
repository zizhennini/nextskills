# dsh-plugin-esp-dev-skill

[简体中文](README.md) | [English](README.en.md)

把 **Espressif 全生态**的开发知识打包成一个可安装的 DeepSeek Harness 插件。安装后 `esp-dev-skill` 会出现在技能目录里，Agent 处理 ESP32 / ESP8266 固件任务时按需加载。

内容来自 **41 个** Espressif 官方仓库的真实文档与源码：**554 个**场景 recipe、171 份 API / 配置 / 陷阱参考。

## 提供什么

插件在 Host 侧注册一个技能提供者（`ctx.skills.registerProvider`），对外只暴露一个技能条目：

| 字段 | 值 |
|---|---|
| 技能名 | `esp-dev-skill` |
| 正文 | `skills/esp-dev-skill/SKILL.md`（路由器：先定位仓库模块，再进 recipe） |
| 资料根目录 | `skills/esp-dev-skill/`（模型按需读取子目录下的 Markdown） |

模型看到的只是技能名、描述和正文；41 个仓库的正文不会被一次性塞进上下文，只有真正用到时才读。

内容分层：

```text
skills/esp-dev-skill/
├── SKILL.md                 # 路由：定位 → 进模块 → 匹配 recipe → 查参考 → 校验
├── agents/openai.yaml       # Codex / ChatGPT 用的展示元数据（可选）
├── resources/               # 跨仓库总索引、术语表、检索策略、校验脚本说明
├── repos/<repo>/
│   ├── SKILL.md             # 单个仓库的模块说明
│   ├── AGENTS.md
│   ├── recipes/*.md         # 场景 recipe（完整调用链）
│   └── resources/*.md       # API / 配置 / 示例 / 陷阱
└── scripts/                 # 结构校验、符号证据扫描
```

覆盖范围：

- **核心框架** — ESP-IDF、Arduino-ESP32、ESP8266 RTOS SDK
- **协议与连接** — Matter、Zigbee、Thread、BLE(NimBLE)、ESP-NOW、MQTT、Modbus、USB
- **AI / 语音 / 视觉** — ESP-SR、ESP-DL、ESP-Skainet、ESP-DSP、ESP-Vision、ESP-WHO
- **领域框架** — ADF/GMF 音频、Brookesia、Claw、IoT Solution、RainMaker、Wasmachine
- **安全** — mbedTLS、TF-PSA-Crypto、esp_secure_cert_mgr

## 安装

### 从本仓库按固定提交安装（推荐）

```bash
dsh plugin --profile desktop add \
  "git+https://github.com/zizhennini/nextskills.git#<40-hex-commit>&path:/plugins/dsh-plugin-esp-dev-skill"
```

`<40-hex-commit>` 用 `git ls-remote https://github.com/zizhennini/nextskills.git refs/heads/main`
取到的提交号。固定提交后，仓库后续新增技能不会影响这个版本。要跟着 `main` 走，把
`#<commit>&path:/...` 换成 `#main&path:/plugins/dsh-plugin-esp-dev-skill`（pnpm 也接受 `#path=...` 写法）。

### 从本地目录安装（开发用）

```bash
dsh plugin --profile desktop add "D:/path/to/nextskills/plugins/dsh-plugin-esp-dev-skill"
```

本地安装是**链接**而不是复制：改完源码在 Plugins 里关掉再打开，或重启 DSH，即生效，不必重装。

### 通过插件市场安装

把仓库根目录的 `market-index.json` 加为市场的索引地址（Discover → 添加索引）：

```text
https://raw.githubusercontent.com/zizhennini/nextskills/main/market-index.json
```

市场索引需要 DSH 的 `plugin-market` 组件；只装插件不需要。

## 使用

安装并启用后：

1. 对话里输入 `/`，在 **Skills** 分组选择 `esp-dev-skill`；或
2. 直接描述任务（"ESP32-S3 上用新 I2C 主机 API 读 SHT30"、"ESP32-C6 Zigbee 终端设备"、
   "用 esp-matter 做一个灯"），Agent 会按技能描述自动加载。

技能生效时，模型先读 `SKILL.md` 的路由规则，再打开 `repos/<repo>/SKILL.md` 和对应 recipe，
最后对照 `resources/` 里的 API / 配置参考再写代码。

## 关闭与卸载

关闭插件只是移除技能条目，磁盘上的内容不会被删除：

```bash
dsh plugin --profile desktop remove dsh-plugin-esp-dev-skill
```

## 设计上的取舍

- **只注册一个技能，而不是 41 个。** 技能目录会进每一轮请求；41 个条目会长期占住上下文。
  统一入口 + 按需读取文件，token 成本可预期。
- **Host-only，无依赖、无构建。** `index.js` 是手写 ESM，安装时不需要 `pnpm install` 下载任何东西，
  也不需要打包步骤，Git 里的字节就是运行时的字节。
- **自带 front-matter 解析器。** 只解析 `name` / `description` / `whenToUse` 这几个标量，
  因此不必为 YAML 引入依赖。
- **文件缺失不会拖垮 DSH。** 读不到或解析失败只记录一次警告并把条目从目录里去掉，
  不会让技能服务报错。

## 已知限制

- 资料是 2026 年整理的快照，不代表你本地 checkout 的 ESP-IDF 版本。技能要求先核对用户工程的
  `sdkconfig` / `idf_component.yml` / `CMakeLists.txt`，发现冲突以用户工程为准。
- 技能只读插件自带目录，不联网、不修改项目文件、不执行构建。
- 41 个模块的 API 签名随上游变化；`SKILL.md` 里明确要求"查不到就标未验证"，不要凭空补 API。

## 许可

插件元数据 Apache-2.0。技能内容来自各上游 Espressif 仓库（多为 Apache-2.0），以各仓库许可为准。