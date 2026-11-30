# dsh-plugin-esp-dev-skill

[简体中文](README.md) | [English](README.en.md)

DeepSeek Harness plugin for Espressif (ESP32 / ESP8266) development. It adds the `esp-dev-skill` catalog entry, loaded on demand.

The content comes from the documentation and sources of 41 official Espressif repositories: 554 scenario recipes plus 171 API, configuration, and pitfall references.

## Structure

```text
skills/esp-dev-skill/
├── SKILL.md                 # route: module → recipe → reference → verify
├── agents/openai.yaml       # optional Codex / ChatGPT display metadata
├── resources/               # cross-repo indexes, glossary, search strategy
├── repos/<repo>/
│   ├── SKILL.md             # module guidance
│   ├── recipes/*.md         # scenario recipes
│   └── resources/*.md       # API / configuration / example / pitfall references
└── scripts/                 # structure validation and symbol-evidence scan
```

The plugin registers one catalog entry:

| Skill | Body | Resource base |
|---|---|---|
| `esp-dev-skill` | `skills/esp-dev-skill/SKILL.md` | `skills/esp-dev-skill/` |

The model sees the name, description, and body; the 41 repositories are read only when needed.

**Version baseline**: ESP-IDF 5.x (content verified on v5.5.5), Arduino-ESP32 core 3.x, ESP8266 RTOS SDK v3.x. The skill is not pinned to a single IDF release and will not guess one — `esp_driver_*` component names need IDF **5.3+**, the redesigned I2C master API needs **5.2+**, and the rest of the floors are in `resources/version_matrix.md`. Its **Version Check** section requires establishing the toolchain and project version before choosing an API.

Coverage: ESP-IDF, Arduino-ESP32, ESP8266 RTOS SDK; Matter, Zigbee, Thread, BLE/NimBLE, ESP-NOW, MQTT, Modbus, USB; ESP-SR/DL/Skainet/DSP/Vision/WHO; ADF/GMF, Brookesia, Claw, IoT Solution, RainMaker, Wasmachine; mbedTLS, TF-PSA-Crypto, esp_secure_cert_mgr.

## Install

From npm:

```bash
dsh plugin --profile desktop add dsh-plugin-esp-dev-skill
```

Pinned to a commit (from GitHub):

```bash
dsh plugin --profile desktop add \
  "git+https://github.com/zizhennini/nextskills.git#<sha>&path:/plugins/dsh-plugin-esp-dev-skill"
```

From a local checkout (development; linked, not copied):

```bash
dsh plugin --profile desktop add "D:/path/to/nextskills/plugins/dsh-plugin-esp-dev-skill"
```

Requires DSH `>=0.2.2-0` with the `ctx.skills` service available.

## Use

After enabling the plugin, type `/` and pick `esp-dev-skill` under **Skills**, or describe the task and let the skill description trigger it.

The model reads the routing rules in `SKILL.md`, opens `repos/<repo>/SKILL.md` and the matching recipe, then checks the API and configuration references before writing code.

## Self-check

The skill ships two read-only scripts that verify its content against a local IDF:

```bash
# print the local ESP-IDF version and compare it with the skill baseline
python skills/esp-dev-skill/scripts/check_env.py

# verify the identifiers the skill quotes against a real ESP-IDF checkout
python skills/esp-dev-skill/scripts/verify_against_idf.py skills/esp-dev-skill \
  --idf <path-to-esp-idf> --glob "repos/esp-idf/**/*.md"
```

## Implementation

- `index.js` is hand-written ESM: no dependencies, no build step, so a Git install runs the committed file.
- Registers one provider through `ctx.skills.registerProvider` at rank 600 with `source: custom`.
- Ships its own front-matter reader for `name`, `description`, and `whenToUse`, avoiding a YAML dependency.
- An unreadable or malformed skill file logs one warning and drops the entry from the catalog instead of failing the skill service.

## Limitations

- The material is a snapshot, not your checked-out ESP-IDF version. `SKILL.md` requires checking the project's `sdkconfig`, `idf_component.yml`, and `CMakeLists.txt` first and preferring the project on conflict.
- Reads only its bundled directory: no network access, no project writes, no builds.
- Upstream APIs change; symbols that cannot be found must be marked unverified rather than invented.

## License

[Apache-2.0](LICENSE). The skill content is derived from the upstream Espressif repositories (mostly Apache-2.0); see [NOTICE](../../NOTICE) in the repository root.