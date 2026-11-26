# nextskills

[简体中文](README.md) | [English](README.en.md)

DeepSeek Harness（DSH）**多技能插件合集仓库**。一个仓库、多个互不干扰的技能插件：既能整体加进插件市场，也能按子目录单独安装。

## 一个仓库能放多个技能吗？

能，而且这就是本仓库的结构。DSH 的技能以**插件包**（bundle）为单位安装和启用，仓库只是存放这些包的容器，所以：

- 每个技能 = `plugins/` 下的**一个独立 npm 包**，自带 `package.json`、`cordis.patch.yml`、`skills/`、图标和本地化；
- 各包之间**没有依赖关系**，可单独安装、单独升级、单独卸载，互不影响；
- 根目录 `market-index.json` 只是一个**清单**，把所有包列出来供市场发现；它不参与安装逻辑，删掉也不影响任何插件；
- 同一个 `skills/` 目录下可以放多个技能条目，但**建议一个插件只登记一个技能**，这样用户能按需开关。

所以现在仓库里只有第一个技能 `esp-dev-skill`，后续按下面的「新增技能」步骤加第二个、第三个即可。

## 仓库结构

```text
nextskills/
├── market-index.json                  # Format 1 市场索引（列出 plugins/ 下所有包）
├── scripts/
│   ├── validate.mjs                   # 校验所有插件清单 + 市场索引 + 技能同步
│   └── sync-skill.mjs                 # 把独立技能源码同步进插件包
└── plugins/
    ├── dsh-plugin-esp-dev-skill/      # [01] Espressif 全生态开发技能
    │   ├── package.json               # npm 包清单 + dsh.bundle 声明
    │   ├── cordis.patch.yml           # 往 Host 插件树里插入一行
    │   ├── index.js                   # Host 入口（手写 ESM，无依赖、无构建）
    │   ├── icon.svg                   # 插件图标（36×36）
    │   ├── locale/{en,zh}.json        # 展示用的标题、描述、详情页路径
    │   ├── docs/                      # 详情页 Markdown + 配图
    │   ├── README.md / README.en.md
    │   └── skills/
    │       └── esp-dev-skill/         # 技能正文 + 41 个仓库模块
    └── <下一个技能>/
```

## 已收录技能

| # | 插件 | 提供的技能 | 说明 | 版本 |
|---|---|---|---|---|
| 01 | [`dsh-plugin-esp-dev-skill`](plugins/dsh-plugin-esp-dev-skill) | `esp-dev-skill` | Espressif ESP32 / ESP8266 全生态开发技能：41 个 SDK 仓库、554 个场景 recipe | 2.0.0 |

## 安装

### 方式一：从 Git 按提交安装（推荐，可复现）

```bash
# 取当前提交号
git ls-remote https://github.com/zizhennini/nextskills.git refs/heads/main

# 按提交安装（把 <sha> 换成上面输出的 40 位提交号）
dsh plugin --profile desktop add \
  "git+https://github.com/zizhennini/nextskills.git#<sha>&path:/plugins/dsh-plugin-esp-dev-skill"
```

固定提交安装后，仓库再新增技能也不会影响已装版本；想跟着 `main` 走就用
`#main&path:/plugins/dsh-plugin-esp-dev-skill`。

### 方式二：从本地目录安装（开发用）

```bash
dsh plugin --profile desktop add "D:/path/to/nextskills/plugins/dsh-plugin-esp-dev-skill"
```

本地安装是**链接**而非复制，改完源码在 Plugins 里关掉再打开即可生效。

### 方式三：通过插件市场

在 Discover 中添加本仓库的索引地址：

```text
https://raw.githubusercontent.com/zizhennini/nextskills/main/market-index.json
```

> 市场索引需要 DSH 的 `plugin-market` 组件；只装插件不需要。装了之后 `market-index.json`
> 里的每条记录会带着「可安装版本 + 固定提交」出现，点一下即可安装。

安装完成后，在 Plugins 里确认对应条目已启用，然后在新会话里用 `/` → **Skills** 选择技能。

## 新增一个技能

1. **建目录**：`plugins/dsh-plugin-<技能名>/`
2. **必填文件**（缺一个 DSH 就不会把它当成插件包）：

   | 文件 | 作用 | 要点 |
   |---|---|---|
   | `package.json` | npm 包清单 | `type: "module"`、`exports` 要导出 `.`、`./locale/*.json`、`./icon`、`./package.json`；`icon` 指向图标；`dsh.bundle.patch` 指向补丁；`files` 列出运行时需要的全部路径 |
   | `cordis.patch.yml` | 往 Host 插件树插行 | 必须用 `insert:` 列表，`id` 全局唯一，`name` = 包名 |
   | `index.js` | Host 入口 | 导出 `name`、`inject`、`apply(ctx)`；技能类插件用 `ctx.skills.registerProvider` |
   | `icon.svg` | 插件图标 | `width/height/viewBox` 都是 36，单主体、透明背景、不画底纹、不用 `<text>` |
   | `locale/en.json` | 展示元数据 | `meta.title`、`meta.description`（要写清做什么、怎么用、限制）、可选 `meta.detail` |
   | `locale/zh.json` | 中文本地化 | 同上，字段一致 |
   | `skills/<技能名>/SKILL.md` | 技能正文 | frontmatter 至少 `name`（kebab-case）和 `description` |
   | `README.md` | 仓库里给人看的说明 | 可被 `meta.detail` 取代详情页 |

3. **补本地化和文档**：`docs/DETAIL.md` + 配图（`meta.detail` 声明了就必须存在，否则详情页报错）。
4. **登记到市场索引**：在 `market-index.json` 的 `plugins` 数组里加一条，`version` 与包内一致，
   `source.commit` 用推上去之后的提交号。
5. **跑校验**：

   ```bash
   node scripts/validate.mjs
   ```

6. **提交并推送**，然后用上面的「按提交安装」验证一次。

> 技能源码如果来自某个独立仓库（比如 `esp-dev-skill` 的原始工程），用
> `node scripts/sync-skill.mjs --from <源码目录> --to plugins/<插件>/skills/<技能名>` 同步，
> 再跑一次 `validate.mjs` 确认两边一致。

## 校验

`node scripts/validate.mjs` 会检查：

- 每个插件的 `package.json`：包名与目录名一致、`exports`/`main`/`icon`/`dsh.bundle.patch` 指向的文件真实存在；
- `cordis.patch.yml`：能被 YAML 解析且含 `insert`；
- `locale/en.json`、`locale/zh.json`：`meta.title`、`meta.description` 非空，`meta.detail` 指向的文件存在；
- 图标：能被解析，宽高/viewBox 为 36；
- 每个 `skills/*/SKILL.md`：frontmatter 有合法的 `name`（kebab-case）与 `description`；
- `market-index.json`：符合 DSH Format 1（`format: 1`、`title.en`、版本号是 SemVer、`commit` 是 40 位小写十六进制、`path` 合法、`author` 是字符串、`engines.dsh` 范围能被当前 DSH 满足）；
- 索引与包的一致性：索引里每个插件都有对应目录，`version` 与 `package.json` 一致，图标路径在仓库里存在，没有漏登记的插件。

加 `--source <目录>` 可以额外校验某个插件包与独立技能源码是否逐文件一致。

## 许可

各插件元数据以其 `package.json` 为准；技能内容遵循其上游仓库许可（Espressif 各仓库多为 Apache-2.0）。