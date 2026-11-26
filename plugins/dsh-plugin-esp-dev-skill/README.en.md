# dsh-plugin-esp-dev-skill

[简体中文](README.md) | [English](README.en.md)

Packages the whole **Espressif** development knowledge base as an installable DeepSeek Harness plugin. Once installed, `esp-dev-skill` appears in the skill catalog and Agents load it on demand for ESP32 / ESP8266 firmware work.

The content is grounded in the real documentation and sources of **41** Espressif repositories: **554** scenario recipes plus 171 API, configuration, and pitfall references.

## What it provides

The plugin registers one Host-side skill provider (`ctx.skills.registerProvider`) that exposes a single catalog entry:

| Field | Value |
|---|---|
| Skill name | `esp-dev-skill` |
| Body | `skills/esp-dev-skill/SKILL.md` (a router: locate the repository module, then the recipe) |
| Resource base | `skills/esp-dev-skill/` (the model reads nested Markdown only when it needs it) |

The model sees a name, a description, and the routing body — never all 41 repositories at once.

```text
skills/esp-dev-skill/
├── SKILL.md                 # route → module → recipe → reference → verify
├── agents/openai.yaml       # optional Codex / ChatGPT display metadata
├── resources/               # cross-repo indexes, glossary, search strategy
├── repos/<repo>/
│   ├── SKILL.md             # module guidance
│   ├── recipes/*.md         # scenario recipes with full call chains
│   └── resources/*.md       # API / configuration / example / pitfall references
└── scripts/                 # structure validation and symbol-evidence scan
```

Coverage: ESP-IDF, Arduino-ESP32, ESP8266 RTOS SDK; Matter, Zigbee, Thread, BLE/NimBLE, ESP-NOW, MQTT, Modbus, USB; ESP-SR/DL/Skainet/DSP/Vision/WHO; ADF/GMF, Brookesia, Claw, IoT Solution, RainMaker, Wasmachine; mbedTLS, TF-PSA-Crypto, esp_secure_cert_mgr.

## Install

```bash
# Pinned to a commit (recommended)
dsh plugin --profile desktop add \
  "git+https://github.com/zizhennini/nextskills.git#<40-hex-commit>&path:/plugins/dsh-plugin-esp-dev-skill"

# From a local checkout (development; linked, not copied)
dsh plugin --profile desktop add "D:/path/to/nextskills/plugins/dsh-plugin-esp-dev-skill"
```

A pinned install is unaffected by later skills added to the repository. Use `#main&path:/plugins/dsh-plugin-esp-dev-skill` to track the branch instead.

To browse it in the plugin market, add the repository's Format 1 index:

```text
https://raw.githubusercontent.com/zizhennini/nextskills/main/market-index.json
```

The market index needs DSH's `plugin-market` component; installing the plugin does not.

## Use

After enabling the plugin, type `/` and pick `esp-dev-skill` under **Skills**, or simply describe the task — for example "read an SHT30 over the new ESP-IDF I2C master API on an ESP32-S3" or "make an ESP32-C6 Zigbee end device". The Agent routes through `SKILL.md`, opens the matching `repos/<repo>/SKILL.md` and recipe, then checks the API and configuration references before writing code.

Disabling or removing the plugin removes the catalog entry only; nothing inside the package is deleted.

## Design notes

- **One skill, not 41.** The catalog enters every request; 41 entries would tax every turn. One router plus on-demand files keeps cost predictable.
- **Host-only, zero dependencies, no build step.** `index.js` is hand-written ESM, so a Git install downloads nothing extra and the committed bytes are the runtime bytes.
- **Ships its own front-matter reader** for `name` / `description` / `whenToUse`, which avoids a YAML dependency.
- **A missing file cannot break the skill service.** An unreadable or malformed `SKILL.md` logs one warning and drops the entry from the catalog.

## Known limitations

- The material is a 2026 snapshot, not your checked-out ESP-IDF version. The skill requires checking the project's `sdkconfig`, `idf_component.yml`, and `CMakeLists.txt` first and preferring the project on conflict.
- The skill only reads its bundled directory: no network access, no project writes, no builds.
- Upstream API signatures drift; `SKILL.md` requires marking anything it cannot verify as unverified instead of inventing it.

## License

Plugin metadata is Apache-2.0. Skill content comes from the upstream Espressif repositories (mostly Apache-2.0) under their own licenses.