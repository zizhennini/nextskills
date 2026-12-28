# nextskills

[简体中文](README.md) | [English](README.en.md)

DeepSeek Harness (DSH) plugin collection. Each skill is an independent package under `plugins/`, installable on its own or browsable through an index source.

## Plugins

| Plugin | Provides | Summary | Version |
|---|---|---|---|
| [`dsh-plugin-esp-dev-skill`](plugins/dsh-plugin-esp-dev-skill) | `esp-dev-skill` | Espressif development across 41 SDK repositories and 554 scenario recipes, with version floors and breakpoints | 2.1.0 |
| [`dsh-plugin-nexlink-mcp`](plugins/dsh-plugin-nexlink-mcp) | `nexlink` | Drive a [NexLink](https://github.com/zizhennini/nexlink) ESP32-S3 wireless debugger over MCP: serial, timestamped captures, PWM/SPI/I2C, reset, USB role | 0.1.0 |
| [`dsh-plugin-lvgl-workbench`](plugins/dsh-plugin-lvgl-workbench) | `lvgl-workbench` | Design LVGL 9 screens in the DSH sidebar, check pin assignments, preview interactions and export JSON and C. | 0.3.0 |

## Install

Install the LVGL Workbench prototype from its pinned Git revision.

```bash
dsh plugin --profile desktop add "git+https://github.com/zizhennini/nextskills.git#8d85f3428579cd5649e117dc5a56dd4307ca8c7c&path:/plugins/dsh-plugin-lvgl-workbench"
```

From npm (fastest):

```bash
dsh plugin --profile desktop add dsh-plugin-esp-dev-skill
```

Pinned to a commit (from GitHub, reproducible):

```bash
git ls-remote https://github.com/zizhennini/nextskills.git refs/heads/main

dsh plugin --profile desktop add \
  "git+https://github.com/zizhennini/nextskills.git#<sha>&path:/plugins/dsh-plugin-esp-dev-skill"
```

From a local checkout (development; linked, not copied):

```bash
dsh plugin --profile desktop add "D:/path/to/nextskills/plugins/dsh-plugin-esp-dev-skill"
```

Through an index source (requires DSH's `plugin-market` component):

```text
https://raw.githubusercontent.com/zizhennini/nextskills/main/market-index.json
```

Enable the entry in Plugins, then pick the skill with `/` in a new session.

## Layout

```text
nextskills/
├── market-index.json                 # DSH format 1 index
├── scripts/
│   ├── validate.mjs                  # validates manifests, index, and skill sync
│   └── sync-skill.mjs                # copies a standalone skill source into a package
└── plugins/
    └── dsh-plugin-esp-dev-skill/
        ├── package.json              # npm manifest + dsh.bundle
        ├── cordis.patch.yml          # inserts the Host plugin row
        ├── index.js                  # Host entry
        ├── icon.svg
        ├── locale/{en,zh}.json       # display metadata
        ├── docs/                     # detail page and illustration
        ├── README.md
        └── skills/esp-dev-skill/     # skill body and 41 repository modules
```

## Adding a plugin

1. Create `plugins/dsh-plugin-<name>/`.
2. Add the files listed below.
3. Register it in `market-index.json`, with a `version` matching the package.
4. Run `node scripts/validate.mjs`.
5. Commit, then verify with a pinned install.

| File | Requirement |
|---|---|
| `package.json` | `type: "module"`; export `.`, `./locale/*.json`, `./icon`, `./package.json`; `icon` names the icon; `dsh.bundle.patch` names the patch; `files` covers every runtime file |
| `cordis.patch.yml` | an `insert:` list; globally unique `id`; `name` equal to the package name |
| `index.js` | export `name`, `inject`, `apply(ctx)`; a skill plugin registers through `ctx.skills.registerProvider` |
| `icon.svg` | `width`, `height`, and `viewBox` all 36; one subject; transparent background; no tile; no `<text>` |
| `locale/en.json`, `locale/zh.json` | `meta.title`, `meta.description`, optional `meta.detail` and illustration |
| `skills/<name>/SKILL.md` | front matter with a kebab-case `name` and a `description` |
| `README.md` | install and usage notes |

A file named by `meta.detail` must exist, or the plugin detail page reports an error. When the skill lives in its own repository, copy it in before validating:

```bash
node scripts/sync-skill.mjs --from <source-dir> --to plugins/<package>/skills/<skill-name>
```

## Publishing to the plugin market

The catalog is maintained by [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin). A submission is one file: `data/plugins/<owner>__<repo>.yml`. For a monorepo subpackage, `url` points at the subdirectory and the filename carries its slug:

```yaml
url: https://github.com/zizhennini/nextskills/tree/main/plugins/dsh-plugin-esp-dev-skill
name: zizhennini/nextskills#dsh-plugin-esp-dev-skill
category: skill
description:
  en: Espressif ESP32 and ESP8266 development skill built from 41 SDK repositories, with 554 scenario recipes and API, configuration, and pitfall references.
  zh: 基于 41 个 Espressif SDK 仓库的 ESP32 / ESP8266 开发技能，含 554 个场景 recipe 与 API、配置、陷阱参考。
```

Prerequisites: the package declares `dsh.bundle`, the repository is at least one day old, the repository carries the `dsh-plugin` topic, and the description matches the code. After merge, dsh-market and the community index pick it up automatically. See the [contributing guide](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md) for details.

## Categories and labels

The market index has two separate axes; do not mix them:

| Axis | Field | Count | Purpose |
|---|---|---|---|
| Category | `metadata.category` | one | Topic filter: `embedded`, `developer-tools`, `productivity`, `tools` |
| Label | `metadata.labels` | many | Kind badge: `featured`, `new`, `skill` (skill pack), `tools` (tools & capabilities) |

Both must be declared in `metadata.categories` / `metadata.labels` first; a plugin may only reference declared ids.

Current assignment:

| Plugin | Category | Labels |
|---|---|---|
| `dsh-plugin-esp-dev-skill` | `embedded` | `featured`, `new`, `skill` |
| `dsh-plugin-nexlink-mcp` | `tools` | `new`, `tools` |

Rule of thumb: **the category says what it covers, the label says what it is**. Bundles that ship a skill carry `skill`; bundles that add tools, MCP connections, or external device capabilities carry `tools` and are filed under the `tools` category so they can be filtered.

## Validation

```bash
node scripts/validate.mjs
node scripts/validate.mjs --source <standalone-skill-dir>   # also checks the bundled copy file by file
```

It checks: package name against directory name; that `exports`, `main`, `icon`, and `dsh.bundle.patch` resolve to real files; that `files` covers the runtime; locale metadata and `meta.detail`; icon rules; `SKILL.md` front matter; and `market-index.json` format-1 compliance, version agreement, icon paths, and unlisted packages.

## License

[Apache License 2.0](LICENSE) © 2026 zizhennini.

- Use, modify, ship commercially, and redistribute freely, provided the copyright line and license text stay with the work and modified files are marked as changed.
- No warranty of any kind (sections 7 and 8 of the license).
- Third-party components and their licenses are listed in [NOTICE](NOTICE): the skill content is derived from Espressif repositories (mostly Apache-2.0), and `dsh-plugin-nexlink-mcp/server/` comes from [zizhennini/nexlink](https://github.com/zizhennini/nexlink) (Apache-2.0).
- Every plugin's `package.json` also declares `Apache-2.0` and ships a copy of `LICENSE`. 
