# nextskills

[简体中文](README.md) | [English](README.en.md)

DeepSeek Harness（DSH）插件合集。每个技能是 `plugins/` 下的一个独立包，可单独安装，也可通过索引源整体浏览。

## 插件

| 插件 | 提供的技能 | 说明 | 版本 |
|---|---|---|---|
| [`dsh-plugin-esp-dev-skill`](plugins/dsh-plugin-esp-dev-skill) | `esp-dev-skill` | Espressif 全生态开发：41 个 SDK 仓库、554 个场景 recipe，含版本基线与断层表 | 2.1.0 |
| [`dsh-plugin-nexlink-mcp`](plugins/dsh-plugin-nexlink-mcp) | `nexlink` | 通过 MCP 驱动 [NexLink](https://github.com/zizhennini/nexlink)（ESP32-S3 无线调试器）：串口、带时间戳的抓包、PWM/SPI/I2C、复位与 USB 角色 | 0.1.0 |
| [`dsh-plugin-lvgl-workbench`](plugins/dsh-plugin-lvgl-workbench) | `lvgl-workbench` | 在 DSH 侧栏设计 LVGL 9 界面，检查引脚分配、预览控件联动，导出 JSON 工程与 C 代码。 | 0.3.0 |

## 安装

LVGL 工作台原型可直接从固定的 Git 提交安装。

```bash
dsh plugin --profile desktop add "git+https://github.com/zizhennini/nextskills.git#8d85f3428579cd5649e117dc5a56dd4307ca8c7c&path:/plugins/dsh-plugin-lvgl-workbench"
```

从 npm 安装（最快）：

```bash
dsh plugin --profile desktop add dsh-plugin-esp-dev-skill
```

按提交安装（从 GitHub 固定到某个提交，可复现）：

```bash
git ls-remote https://github.com/zizhennini/nextskills.git refs/heads/main

dsh plugin --profile desktop add \
  "git+https://github.com/zizhennini/nextskills.git#<sha>&path:/plugins/dsh-plugin-esp-dev-skill"
```

本地源码安装（开发用，链接而非复制）：

```bash
dsh plugin --profile desktop add "D:/path/to/nextskills/plugins/dsh-plugin-esp-dev-skill"
```

通过索引源（需要 DSH 的 `plugin-market` 组件）：

```text
https://raw.githubusercontent.com/zizhennini/nextskills/main/market-index.json
```

安装后在 Plugins 中确认条目已启用，新会话里用 `/` 选择技能。

## 目录结构

```text
nextskills/
├── market-index.json                 # DSH Format 1 索引
├── scripts/
│   ├── validate.mjs                  # 校验包清单、索引与技能同步
│   └── sync-skill.mjs                # 把独立技能源码同步进插件包
└── plugins/
    └── dsh-plugin-esp-dev-skill/
        ├── package.json              # npm 清单 + dsh.bundle
        ├── cordis.patch.yml          # 插入 Host 插件行
        ├── index.js                  # Host 入口
        ├── icon.svg
        ├── locale/{en,zh}.json       # 展示元数据
        ├── docs/                     # 详情页与配图
        ├── README.md
        └── skills/esp-dev-skill/     # 技能正文与 41 个仓库模块
```

## 新增插件

1. 新建 `plugins/dsh-plugin-<name>/`。
2. 按下表补齐文件。
3. 在 `market-index.json` 的 `plugins` 中登记，`version` 与包内一致。
4. 运行 `node scripts/validate.mjs`。
5. 提交后按「按提交安装」验证一次。

| 文件 | 要求 |
|---|---|
| `package.json` | `type: "module"`；`exports` 导出 `.`、`./locale/*.json`、`./icon`、`./package.json`；`icon` 指向图标；`dsh.bundle.patch` 指向补丁；`files` 覆盖全部运行时文件 |
| `cordis.patch.yml` | 使用 `insert:` 列表；`id` 全局唯一；`name` 为包名 |
| `index.js` | 导出 `name`、`inject`、`apply(ctx)`；技能插件通过 `ctx.skills.registerProvider` 注册 |
| `icon.svg` | `width`、`height`、`viewBox` 均为 36；单主体、透明背景、不画底纹、不用 `<text>` |
| `locale/en.json`、`locale/zh.json` | `meta.title`、`meta.description`，可选 `meta.detail` 与配图 |
| `skills/<name>/SKILL.md` | frontmatter 含 kebab-case `name` 与 `description` |
| `README.md` | 安装与使用说明 |

`meta.detail` 声明的文件必须存在，否则插件详情页报错。技能源码在独立仓库时，先同步再校验：

```bash
node scripts/sync-skill.mjs --from <源码目录> --to plugins/<包>/skills/<技能名>
```

## 发布到插件市场

收录列表由 [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) 维护，提交方式是一个文件：`data/plugins/<owner>__<repo>.yml`。monorepo 子包的 `url` 指向子目录，文件名带子目录 slug：

```yaml
url: https://github.com/zizhennini/nextskills/tree/main/plugins/dsh-plugin-esp-dev-skill
name: zizhennini/nextskills#dsh-plugin-esp-dev-skill
category: skill
description:
  en: Espressif ESP32 and ESP8266 development skill built from 41 SDK repositories, with 554 scenario recipes and API, configuration, and pitfall references.
  zh: 基于 41 个 Espressif SDK 仓库的 ESP32 / ESP8266 开发技能，含 554 个场景 recipe 与 API、配置、陷阱参考。
```

前置条件：包内声明 `dsh.bundle`、仓库创建满 1 天、仓库带 `dsh-plugin` topic、描述与代码一致。合并后 dshmarket 与社区索引自动收录。细节见 [贡献指南](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md)。

## 分类与标签

市场索引里有两套体系，别混用：

| 体系 | 字段 | 数量 | 作用 |
|---|---|---|---|
| 分类 | `metadata.category` | 单选 | 题材筛选：`embedded`、`developer-tools`、`productivity`、`tools` |
| 标签 | `metadata.labels` | 可多个 | 形态徽章：`featured`、`new`、`skill`（技能包）、`tools`（工具与能力） |

两者都必须在 `metadata.categories` / `metadata.labels` 里先声明，插件只能引用已声明的 id。

当前分配：

| 插件 | 分类 | 标签 |
|---|---|---|
| `dsh-plugin-esp-dev-skill` | `embedded` | `featured`、`new`、`skill` |
| `dsh-plugin-nexlink-mcp` | `tools` | `new`、`tools` |

约定：**分类答“讲什么”，标签答“是什么”**。带技能的包打 `skill`；提供工具、MCP 连接、外部设备能力的包打 `tools`，并归到 `tools` 分类下方便筛选。

## 校验

```bash
node scripts/validate.mjs
node scripts/validate.mjs --source <独立技能源码目录>   # 额外校验技能副本逐文件一致
```

检查内容：包名与目录名一致；`exports`、`main`、`icon`、`dsh.bundle.patch` 指向的文件存在；`files` 覆盖运行时文件；locale 元数据与 `meta.detail`；图标规则；`SKILL.md` frontmatter；`market-index.json` 的 Format 1 合规性、版本一致性、图标路径与遗漏登记。

## 许可

[Apache License 2.0](LICENSE) © 2026 zizhennini。

- 你可以自由使用、修改、商用、再分发，需保留版权声明与许可证文本，并在修改过的文件里说明改动。
- 本仓库不提供任何担保（LICENSE 第 7、8 条）。
- 第三方内容与各自许可见 [NOTICE](NOTICE)：技能内容整理自 Espressif 各仓库（多为 Apache-2.0），`dsh-plugin-nexlink-mcp/server/` 来自 [zizhennini/nexlink](https://github.com/zizhennini/nexlink)（Apache-2.0）。
- 各插件的 `package.json` 同样声明 `Apache-2.0`，包内带有一份 `LICENSE`。