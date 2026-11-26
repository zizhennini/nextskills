# nextskills

[简体中文](README.md) | [English](README.en.md)

A **multi-skill plugin collection** for DeepSeek Harness (DSH). One repository holds several independent skill plugins: add the whole set to the plugin market, or install any single one from its subdirectory.

## Can one repository hold several skills?

Yes — that is exactly this layout. DSH installs and enables skills per **bundle package**, and the repository is only the container:

- Each skill is **one independent npm package** under `plugins/`, owning its own `package.json`, `cordis.patch.yml`, `skills/`, icon, and locales.
- Packages **depend on nothing else in the repository**, so each can be installed, upgraded, and removed on its own.
- The root `market-index.json` is only a **catalog** for market discovery. It is not part of any install path; deleting it breaks no plugin.
- A single `skills/` directory may expose several skill entries, but **one plugin should register one skill** so users can toggle them separately.

Today the repository ships the first skill, `esp-dev-skill`. Add the second and third with the steps below.

## Layout

```text
nextskills/
├── market-index.json                  # Format 1 market catalog (lists every plugin under plugins/)
├── scripts/
│   ├── validate.mjs                   # validate manifests + market index + skill sync
│   └── sync-skill.mjs                 # copy a standalone skill source into a plugin package
└── plugins/
    ├── dsh-plugin-esp-dev-skill/      # [01] Espressif ecosystem skill
    │   ├── package.json
    │   ├── cordis.patch.yml
    │   ├── index.js                   # Host entry: hand-written ESM, no dependencies, no build
    │   ├── icon.svg
    │   ├── locale/{en,zh}.json
    │   ├── docs/                      # detail page Markdown + illustration
    │   └── skills/esp-dev-skill/      # skill body + 41 repository modules
    └── <next skill>/
```

## Included skills

| # | Plugin | Provides | Summary | Version |
|---|---|---|---|---|
| 01 | [`dsh-plugin-esp-dev-skill`](plugins/dsh-plugin-esp-dev-skill) | `esp-dev-skill` | Espressif ESP32 / ESP8266 development skill: 41 SDK repositories, 554 scenario recipes | 2.0.0 |

## Install

### From Git, pinned to a commit (recommended)

```bash
# Resolve the current commit
git ls-remote https://github.com/zizhennini/nextskills.git refs/heads/main

# Install that commit (<sha> is the 40-hex commit from above)
dsh plugin --profile desktop add \
  "git+https://github.com/zizhennini/nextskills.git#<sha>&path:/plugins/dsh-plugin-esp-dev-skill"
```

A pinned install is unaffected by skills added later. Use `#main&path:/plugins/dsh-plugin-esp-dev-skill` to track the branch.

### From a local checkout (development)

```bash
dsh plugin --profile desktop add "D:/path/to/nextskills/plugins/dsh-plugin-esp-dev-skill"
```

A local install is **linked**, not copied: toggle the bundle in Plugins to pick up source changes.

### From the plugin market

Add the repository index in Discover:

```text
https://raw.githubusercontent.com/zizhennini/nextskills/main/market-index.json
```

> The market needs DSH's `plugin-market` component; installing the plugin does not. Once mounted, each entry in `market-index.json` appears with its installable version and pinned commit.

After installing, confirm the entry is enabled in Plugins, then pick the skill from `/` → **Skills** in a new session.

## Adding the next skill

1. **Create a package**: `plugins/dsh-plugin-<skill-name>/`
2. **Required files** — DSH ignores the directory as a bundle if any is missing:

   | File | Role | Notes |
   |---|---|---|
   | `package.json` | npm manifest | `type: "module"`; export `.`, `./locale/*.json`, `./icon`, `./package.json`; `icon` names the icon; `dsh.bundle.patch` names the patch; `files` lists every runtime path |
   | `cordis.patch.yml` | inserts Host rows | must use an `insert:` list; `id` is globally unique; `name` is the package name |
   | `index.js` | Host entry | export `name`, `inject`, `apply(ctx)`; a skill plugin registers through `ctx.skills.registerProvider` |
   | `icon.svg` | plugin icon | `width`, `height`, and `viewBox` all 36; one subject; transparent background; no tile, no `<text>` |
   | `locale/en.json` | display metadata | `meta.title`, `meta.description` (what it does, how to use it, limits), optional `meta.detail` |
   | `locale/zh.json` | Chinese metadata | same fields |
   | `skills/<skill-name>/SKILL.md` | skill body | front matter with at least a kebab-case `name` and a `description` |
   | `README.md` | human-facing docs | the detail page may supersede it |

3. **Add docs**: `docs/DETAIL.md` plus its illustration. A declared `meta.detail` must exist or the detail page reports an error.
4. **List it** in `market-index.json`, with `version` matching the package and `source.commit` set after pushing.
5. **Validate**:

   ```bash
   node scripts/validate.mjs
   ```

6. **Commit, push**, then verify with a pinned install.

> When the skill comes from a standalone repository, copy it in with
> `node scripts/sync-skill.mjs --from <source-dir> --to plugins/<plugin>/skills/<skill-name>`,
> then re-run `validate.mjs` to confirm both copies match.

## Validation

`node scripts/validate.mjs` checks:

- every plugin `package.json`: package name matches its directory, and `exports`/`main`/`icon`/`dsh.bundle.patch` all point at real files;
- every `cordis.patch.yml`: parses as YAML and contains `insert`;
- `locale/en.json` and `locale/zh.json`: non-empty `meta.title` and `meta.description`, and a `meta.detail` that exists;
- icons: parse, and declare a 36×36 viewBox;
- every `skills/*/SKILL.md`: front matter with a valid kebab-case `name` and a `description`;
- `market-index.json`: satisfies DSH format 1 (`format: 1`, `title.en`, SemVer versions, 40-hex lowercase `commit`, valid `path`, string `author`, and an `engines.dsh` range the running DSH satisfies);
- index/package agreement: every indexed plugin has a directory, versions match, icon paths exist in the repository, and no plugin is left unlisted.

Add `--source <dir>` to additionally verify that a plugin's bundled skill matches a standalone skill source file by file.

## License

Each plugin's metadata follows its `package.json`; skill content follows its upstream Espressif repository licenses (mostly Apache-2.0).