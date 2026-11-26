# nextskills

DeepSeek Harness (DSH) 多技能插件合集仓库（Monorepo），支持通过 `dsh-market` 统一索引或按插件子目录独立安装。

## 仓库结构

```text
nextskills/
├── market-index.json                 # dsh-market Format 1 统一市场索引
└── plugins/
    └── dsh-plugin-esp-dev-skill/     # [01] Espressif 全生态开发技能插件
```

## 已收录插件

| 插件名称 | 说明 | 路径 |
|---|---|---|
| `dsh-plugin-esp-dev-skill` | Espressif ESP32/ESP8266 全生态统一 AI 开发技能（41 个仓库、554 个 recipe） | [`plugins/dsh-plugin-esp-dev-skill`](plugins/dsh-plugin-esp-dev-skill) |

## 安装方式

### 方式一：添加自定义市场索引（推荐）

将本仓库根目录的 `market-index.json` 添加到 DeepSeek Harness 的插件市场源，即可在 **Discover** 页面浏览并按需安装本仓库中的所有技能插件。

### 方式二：通过 CLI 单独安装指定插件

```bash
# 安装 esp-dev-skill 插件
dsh plugin --profile web add "git+https://github.com/zizhennini/nextskills.git#path=plugins/dsh-plugin-esp-dev-skill"
```

## 后续扩展新技能

1. 在 `plugins/` 下新增插件目录（如 `plugins/dsh-plugin-<skill-name>/`），包含 `package.json`、`dsh.plugin.json`、`cordis.patch.yml`、`skills/` 等标准文件。
2. 提交插件代码后，获取对应 Commit SHA，并在根目录 `market-index.json` 的 `plugins` 数组中追加该插件条目。
