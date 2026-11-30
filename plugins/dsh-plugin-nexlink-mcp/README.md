# dsh-plugin-nexlink-mcp

[简体中文](README.md) | [English](README.en.md)

把 [NexLink](https://github.com/zizhennini/nexlink)（ESP32-S3 无线硬件调试器）接入 DeepSeek Harness。插件内置 NexLink 的 MCP Server（24 个工具），通过 DSH 的 `dsh-mcp-client` 以 stdio 挂载，Agent 就能直接读串口、看协议抓包、驱动 PWM/SPI/I2C、复位目标板、切换 USB 角色。

> 🔗 **NexLink 仓库**：<https://github.com/zizhennini/nexlink> ·
> **固件发布**：<https://github.com/zizhennini/nexlink/releases/latest> ·
> **MCP 服务器说明**：<https://github.com/zizhennini/nexlink/blob/main/mcp/README.md>

## 提供什么

| 项 | 值 |
|---|---|
| MCP 服务器 | `server/mcp_server.py`（来自 NexLink 仓库 `mcp/`，Apache-2.0） |
| 传输 | stdio，由 `@deepseek-ai/dsh-mcp-client` 拉起 |
| 工具命名 | `mcp__nexlink__<tool>`，例如 `mcp__nexlink__get_status` |
| 设备配置 | `<数据目录>/mcp_config.json` 的 `{"ip": "..."}`，不写进插件包 |

24 个工具分四组：连接与状态、串口、抓包历史、协议与外设；另有引脚/按键、USB 与目标板控制、缓冲区管理。完整清单见 `server/README.md`。

## 前置条件

1. **Python 3.10+**，且装了 `mcp` 与 `httpx`：

```bash
pip install -r server/requirements.txt
```

2. **NexLink 设备已联网**，主机能打开 `http://<设备IP>/api/status`。

缺少依赖时插件不会崩：启动时跑一次 `python -c "import mcp, httpx"`，失败只记一条带修复命令的警告，并跳过挂载。

## 配置

优先级：**插件行 `config` > `<数据目录>/nexlink-mcp.json` > 环境变量 > 默认值**。

数据目录：`$DSH_PROFILE_DIR/.nexlink-mcp`；没有 profile 时用 `~/.dsh/nexlink-mcp`。

```json
{
  "python": "C:/Python312/python.exe",
  "deviceIp": "192.168.1.129",
  "serverName": "nexlink",
  "toolCallTimeoutMs": 120000
}
```

| 字段 | 作用 |
|---|---|
| `python` | 解释器，默认 `python`；也可用 `NEXLINK_PYTHON` |
| `deviceIp` | 设备 IP；写入 `mcp_config.json`，也可用 `NEXLINK_IP` |
| `serverName` | 工具命名空间，默认 `nexlink` |
| `enabled` | 设为 `false` 可跳过挂载 |
| `dataDir` | 自定数据目录，也可用 `NEXLINK_MCP_DATA` |
| `serverScript` | 覆盖 MCP 服务器脚本路径；默认用内置的 `server/mcp_server.py`，也可指向你自己 clone 的 NexLink 仓库里的 `mcp/mcp_server.py` |

解释器不必写死：没配 `python` 时按 `python` → `python3` → `py` 依次探测，选第一个能 `import mcp, httpx` 的。

配置也可以放在插件包目录下的 `nexlink-mcp.json`（从仓库链接安装时用它调参，不会写进 profile，也不进 npm 包）。

设备 IP 也可以不给：连接后让 Agent 调 `connect_device(ip)`，或直接说“连接我的 NexLink，IP 是 …”，IP 会存进 `mcp_config.json` 下次自动重连。

## 安装

```bash
dsh plugin --profile desktop add "D:/path/to/nextskills/plugins/dsh-plugin-nexlink-mcp"
```

安装后在 Plugins 中启用，新会话里就能看到 `mcp__nexlink__*` 工具。

## 使用示例

- “连接我的 NexLink，IP 是 192.168.1.129”
- “读 2 秒串口，把启动日志给我”
- “看最近 10 笔 I2C 事务”
- “把 PWM 设成 1kHz、50% 占空比”
- “把目标板复位并进入下载模式”
- “把 USB 角色切到 dap”

## 实现要点

- MCP 服务器、`dsh-mcp-client` 的位置都在运行时解析：前者相对本包（`import.meta.url`），后者从 DSH 安装目录（`DSH_INSTALL_DIR` / `process.resourcesPath`）找，所以链接安装、npm 安装、git 安装行为一致。
- 设备文件固定在可写数据目录，不污染插件包（链接安装时也不会把仓库改脏）。
- 对上游 `mcp_server.py` 只改了两处（文件头已标注）：`CONFIG_FILE` 支持 `NEXLINK_CONFIG`，启动时支持 `NEXLINK_IP`；其余逻辑未动。

## 许可

[Apache-2.0](LICENSE)。`server/` 来自 [zizhennini/nexlink](https://github.com/zizhennini/nexlink)（Apache-2.0），改动见 `server/NOTICE.md`。
