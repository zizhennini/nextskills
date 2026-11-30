# dsh-plugin-nexlink-mcp

[简体中文](README.md) | [English](README.en.md)

Connects [NexLink](https://github.com/zizhennini/nexlink) — an ESP32-S3 wireless hardware debugger — to DeepSeek Harness. The plugin bundles NexLink's MCP server (24 tools) and mounts it over stdio through `dsh-mcp-client`, so an agent can read serial output, inspect protocol captures, drive PWM/SPI/I2C, reset the target, and switch the USB role.

> 🔗 **NexLink repository**: <https://github.com/zizhennini/nexlink> ·
> **Firmware releases**: <https://github.com/zizhennini/nexlink/releases/latest> ·
> **MCP server docs**: <https://github.com/zizhennini/nexlink/blob/main/mcp/README.md>

## What it provides

| Item | Value |
|---|---|
| MCP server | `server/mcp_server.py` (from the NexLink repo's `mcp/`, Apache-2.0) |
| Transport | stdio, launched by `@deepseek-ai/dsh-mcp-client` |
| Tool names | `mcp__nexlink__<tool>`, for example `mcp__nexlink__get_status` |
| Device file | `<data dir>/mcp_config.json` holding `{"ip": "..."}`, never inside the package |

The 24 tools cover connection and status, serial, capture history, protocol and peripherals, pins and buttons, USB and target control, and buffer management. See `server/README.md` for the full list.

## Requirements

1. **Python 3.10+** with `mcp` and `httpx`:

```bash
pip install -r server/requirements.txt
```

2. **A reachable NexLink device**: `http://<device-ip>/api/status` must answer from this machine.

A missing dependency does not break the plugin: startup runs `python -c "import mcp, httpx"` once, and a failure logs a single warning with the fix command and skips the mount.

## Configuration

Precedence: **row `config` > `<data dir>/nexlink-mcp.json` > environment > defaults**.

Data directory: `$DSH_PROFILE_DIR/.nexlink-mcp`, or `~/.dsh/nexlink-mcp` without a profile.

```json
{
  "python": "C:/Python312/python.exe",
  "deviceIp": "192.168.1.129",
  "serverName": "nexlink",
  "toolCallTimeoutMs": 120000
}
```

| Field | Meaning |
|---|---|
| `python` | Interpreter, default `python`; `NEXLINK_PYTHON` also works |
| `deviceIp` | Device address, written to `mcp_config.json`; `NEXLINK_IP` also works |
| `serverName` | Tool namespace, default `nexlink` |
| `enabled` | `false` skips the mount |
| `dataDir` | Custom data directory; `NEXLINK_MCP_DATA` also works |
| `serverScript` | Override the MCP server script; defaults to the bundled `server/mcp_server.py`, and can point at `mcp/mcp_server.py` in your own NexLink checkout |

The interpreter does not have to be configured: without `python` the plugin probes `python`, `python3`, then `py` and uses the first one that can `import mcp, httpx`.

Settings may also live in `nexlink-mcp.json` inside the package directory, which is handy for a linked checkout; it is not part of the npm tarball.

The IP is optional: let the agent call `connect_device(ip)`, or just say "connect my NexLink at …" and the address is stored for the next start.

## Install

```bash
dsh plugin --profile desktop add "D:/path/to/nextskills/plugins/dsh-plugin-nexlink-mcp"
```

Enable it in Plugins, then a new session exposes the `mcp__nexlink__*` tools.

## Implementation notes

- Both the server script and `dsh-mcp-client` are resolved at runtime: the former relative to this package (`import.meta.url`), the latter from the DSH installation (`DSH_INSTALL_DIR` / `process.resourcesPath`), so linked, npm, and git installs behave the same.
- The device file stays in a writable data directory, so a linked checkout never gets dirty.
- Only two lines of the upstream `mcp_server.py` changed, both marked in its header: `CONFIG_FILE` honours `NEXLINK_CONFIG`, and startup honours `NEXLINK_IP`.

## License

[Apache-2.0](LICENSE). `server/` comes from [zizhennini/nexlink](https://github.com/zizhennini/nexlink) (Apache-2.0); changes are recorded in `server/NOTICE.md`.
