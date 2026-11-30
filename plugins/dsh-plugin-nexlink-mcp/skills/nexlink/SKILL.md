---
name: nexlink
description: >-
  Use when a NexLink ESP32-S3 wireless debugger is reachable and the task needs
  real hardware: read the target's serial output, inspect timestamped protocol
  captures, measure or emit PWM, sniff SPI and I2C traffic, reset the target into
  download mode, switch the USB role, or resize the capture buffers.
license: Apache-2.0
metadata:
  author: zizhennini
  version: "0.1.0"
  compatibility: >-
    Requires the dsh-plugin-nexlink-mcp bundle, a Python interpreter with the
    "mcp" and "httpx" packages, and a NexLink device whose /api/status answers
    over HTTP.
  tags:
    - nexlink
    - hardware
    - debugger
    - serial
    - protocol-analyzer
    - mcp
    - esp32
---

# NexLink

NexLink is an ESP32-S3 board that acts as a wireless serial bridge, a protocol
analyzer (PWM / SPI / I2C), and a USB CMSIS-DAP probe. Repository:
<https://github.com/zizhennini/nexlink>; its MCP tool reference is
<https://github.com/zizhennini/nexlink/blob/main/mcp/README.md>. This bundle exposes its
MCP server, so every capability arrives as `mcp__nexlink__<tool>`. The tools call
the device's HTTP API: they do not take over the web UI, and they do not consume
the raw TCP serial stream.

## Connect before anything else

`mcp__nexlink__connect_device` with the device address. The address appears on
the OLED; in AP mode it is `192.168.4.1`. `get_status` returns an error until a
connection succeeds. The address is remembered in `mcp_config.json`, so later
sessions reconnect on their own.

## Tool map

| Need | Tool |
|---|---|
| Health, IP, baud, counters, USB role, OTA slot | `get_status` |
| Buffer usage and free memory | `get_capacity` |
| Target serial out / in | `read_serial`, `send_serial`, `set_baud` |
| Timestamped traffic history | `read_capture`, `export_capture_csv`, `clear_capture` |
| PWM measure / emit | `read_pwm`, `send_pwm` |
| SPI capture / drive | `read_spi`, `send_spi` |
| I2C capture / drive | `read_i2c`, `send_i2c` |
| Free IO pin mapping | `get_pins`, `set_pins` |
| Simulate the three buttons | `press_button` |
| USB probe and role | `toggle_usb_dap`, `set_usb_mode` |
| Reset, optionally into download mode | `reset_target` |
| Buffers | `clear_buffer`, `set_buffer_config` |

## Workflows

### Watch what the target prints

1. `set_baud` to the firmware's rate (9600 / 115200 / 460800 / 921600).
2. `clear_buffer` with `target: "serial"` to drop stale bytes.
3. Reset the board, then poll `read_serial` with `max_bytes` around 4096.

`read_serial` consumes what it returns. If the output has to survive several
reads, read the capture history instead.

### Reason about protocol timing

`read_capture` keeps microsecond timestamps and a direction per chunk, and the
`since` cursor lets the same window be read twice. `export_capture_csv` writes
`seq,uptime_ms,delta_ms,dir,len,data` so gaps between requests can be measured
directly. Prefer these over `read_serial` whenever timing matters.

### Flash a target through the probe

1. `set_usb_mode` with `dap` (Windows binds WinUSB without an .inf).
2. `reset_target` with `boot: true` to hold BOOT low and enter download mode.
3. Run `idf.py flash` or `esptool.py` against the probe.

Going back to `off` or `ttl` releases the probe pins; switching between `dap` and
`ttl` restarts the device.

## Pitfalls

- The header has **no level shifting**. Only 3.3 V targets are safe.
- A panic or watchdog reset in `dap` / `ttl` mode makes the board fall back to
  USB `off` on the next boot, so a broken USB role cannot lock the device.
- `read_serial` consumes bytes; `read_capture` is the non-destructive one.
- The device must be on the same network. A browser reaching
  `http://<ip>/api/status` is the fastest proof that the network is fine.
- If tools are missing entirely, the bundle could not start: check that the
  configured Python imports `mcp` and `httpx`.

## Relationship to esp-dev-skill

`esp-dev-skill` decides what to build; NexLink observes and drives the board while
you do it. Reach for this skill when a task involves live hardware: bring-up
logs, bus traffic, PWM measurements, or flashing through the on-board probe.
