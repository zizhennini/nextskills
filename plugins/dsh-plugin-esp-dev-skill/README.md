[简体中文](#) | [English](#english)

# dsh-plugin-esp-dev-skill

Espressif 全生态统一 AI 开发技能 — DeepSeek Harness 插件版。

将 **41 个** ESP 框架/SDK 仓库的开发知识（**554 个**场景 recipe + API/配置/陷阱参考）打包为可在 dsh-market 一键安装的 Cordis 插件 Bundle。所有内容均基于各仓库的真实文档与源码。

## 支持芯片

ESP32、ESP32-S2/S3、ESP32-C2/C3/C5/C6/C61、ESP32-H2/H4/H21、ESP32-P4、ESP8266

## 功能特性

- 基于 41 个 Espressif 官方仓库的真实文档与源码
- 覆盖核心框架：ESP-IDF、Arduino-ESP32、ESP8266 RTOS SDK
- 覆盖协议与连接：Matter、Zigbee、Thread、BLE (NimBLE)、ESP-NOW、MQTT、Modbus、USB
- 覆盖 AI/语音/视觉：ESP-SR、ESP-DL、ESP-Skainet、ESP-DSP、ESP-Vision、ESP-Who
- 覆盖领域框架：ADF/GMF 音频、Brookesia、Claw、IoT Solution、RainMaker
- 覆盖安全：mbedTLS、TF-PSA-Crypto、安全认证管理
- 每个子技能含 recipe（完整调用链）、API 速查、配置参考、常见陷阱
- 提供跨仓库 recipe 总索引（554 个场景一表通查）

## 项目结构

```text
dsh-plugin-esp-dev-skill/
├── package.json          # npm 包清单 + dsh.bundle 声明
├── dsh.plugin.json       # DSH 插件注册清单（Discover 页面展示信息）
├── cordis.patch.yml      # Cordis 插件挂载补丁
├── build.mjs             # esbuild 构建脚本
├── market-index.json     # dsh-market 插件市场索引文件（Format 1）
├── src/
│   └── index.ts          # 插件宿主入口（TypeScript 源码）
├── lib/
│   └── index.js          # 预构建产物（ESM，可直接 git 安装）
├── skills/
│   └── esp-dev-skill/    # 完整技能内容（SKILL.md + repos/ + resources/ + scripts/）
├── icons/
│   └── esp-dev-skill.svg # 插件图标
└── locale/
    ├── zh-CN.yml         # 中文本地化
    └── en-US.yml         # 英文本地化
```

## 安装

### 方式一：通过 dsh-market 插件市场

在 DeepSeek Harness 的 **Discover** 标签页中搜索 `esp-dev-skill`，点击安装。

### 方式二：通过 CLI 命令行安装

```bash
# 从 npm 安装
dsh plugin --profile web add dsh-plugin-esp-dev-skill

# 从本地目录安装
dsh plugin --profile desktop add /path/to/dsh-plugin-esp-dev-skill

# 从 Git 仓库子目录安装
dsh plugin --profile web add "git+https://github.com/zizhennini/nextskills.git#path=plugins/dsh-plugin-esp-dev-skill"
```

### 方式三：手动安装技能（无需插件）

如果只需要技能内容而不需要完整插件能力，可以直接复制 `skills/esp-dev-skill/` 目录：

```bash
cp -r skills/esp-dev-skill ~/.agents/skills/
```

## 使用

安装并启用后，在 DSH 对话中输入 `/` 并在 **Skills** 分组中选择 `esp-dev-skill`，然后描述你的 ESP 开发需求即可。

## 开发

```bash
# 安装依赖
pnpm install

# 构建
pnpm run build

# 本地测试
dsh plugin --profile web add .
pnpm dsh web
```

## 覆盖仓库（41 个）

### 核心框架（3）
`esp-idf` · `arduino-esp32` · `ESP8266_RTOS_SDK`

### 领域框架（12）
`esp-adf` · `esp-gmf` · `esp-wdf` · `esp-wasmachine` · `esp-brookesia` · `esp-iot-solution` · `esp-vision` · `esp-who` · `esp-insights` · `esp-claw` · `esp-amp` · `esp-lowcode-matter` · `esp-agents-firmware`

### 协议与连接（13）
`esp-matter` · `esp-zigbee-sdk` · `esp-thread-br` · `connectedhomeip` · `esp-now` · `esp-hosted-mcu` · `esp-nimble` · `esp-mqtt` · `esp-modbus` · `esp-usb` · `tinyusb` · `esp-at` · `esp-protocols`

### AI/语音/视觉/DSP（7）
`esp-skainet` · `esp-sr` · `esp-dl` · `esp-dsp` · `esp-detection` · `esp-video-components` · `esp-rainmaker`

### 安全/加密（3）
`mbedtls` · `TF-PSA-Crypto` · `esp_secure_cert_mgr`

### 其他组件库（2）
`esp-bist` · `esp-serial-flasher`

## 许可

内容遵循各上游仓库许可（多为 Apache-2.0）。本插件元数据 Apache-2.0。

---

<a name="english"></a>

# dsh-plugin-esp-dev-skill (English)

Unified AI development skill for the entire Espressif ecosystem — DeepSeek Harness plugin edition.

Packages development knowledge from **41** ESP framework/SDK repositories (**554** scenario recipes + API/configuration/pitfall references) as a Cordis bundle plugin installable via dsh-market.

## Install

```bash
# Via npm
dsh plugin --profile web add dsh-plugin-esp-dev-skill

# Via local path
dsh plugin --profile desktop add /path/to/dsh-plugin-esp-dev-skill

# Via Git
dsh plugin --profile web add "git+https://github.com/zizhennini/nextskills.git#path=plugins/dsh-plugin-esp-dev-skill"
```

## License

Apache-2.0
