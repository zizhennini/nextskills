# MCU Workbench · 0.4.0

DeepSeek Harness 综合嵌入式工作台。使用 DSH Web 0.3.0-rc.4 作为测试宿主，也可直接在现代浏览器打开 preview.html 离线使用。与 LVGL 独立版分开注册，保留两个插件时，各自保存独立草稿。

## 无线调试

调试页通过本机伴随服务连接 NexLink 和 CW32。请在本地工作台源码目录或解压的配套调试包内双击「启动调试.cmd」。插件本身不会安装或自动启动硬件服务。详见 [调试指南](DEBUG.md)。

## 快速体验

1. 在 DSH 插件管理页安装 dsh-plugin-mcu-workbench-0.4.0.tgz 并启用。在右侧栏新建标签，选择 MCU 工作台。若当前宿主不支持本地包，请用随附的独立预览。
2. 初次进入的波形是合成演示。点击新建可选择 ESP-IDF、PlatformIO、Arduino 或 Zephyr。点击导出，解压 ZIP 后在 telemetry 目录用对应 SDK 构建。示例通过控制台打印 temperature 和 current 合成数值，不驱动显示或操作引脚。
3. 打开已有工程时，浏览器只读取文件名和支持的工程配置。切换会替换当前工作台草稿，请先导出。导入工程不会切换 DSH 的终端工作目录。工具不会自动执行导入的脚本、安装 SDK 或烧录。
4. 引脚页可分配信号、检查重复编号，并从当前 LVGL 硬件配置合并尚未分配的信号。共用总线、启动脚、电平和实际封装须自行核对。工程页芯片为装饰示意。接线仅作记录，不自动写入驱动。
5. 构建页粘贴日志或导入文件。命令仅作参考，终端按钮使用 DSH 的原生终端。日志仅匹配常见格式，错误数按匹配行统计。BIN 只读大小。ESP-GSP 页内检查同名 .gspb 和 .api.json 及预算，不执行 GSPC。
6. 串口页在支持 Web Serial 的宿主中由用户选择设备，只接收不发送。连接可能因串口驱动的控制线变化导致开发板复位。一次仅用一个串口工具。日志支持逐行 key=value、数字 JSON 对象或带表头 CSV。CAN 回放支持 candump -L 数据帧，按通道、帧 ID、经典帧和 FD 帧分组，无 UDS 发送或物理总线驱动。最多 256 组，每组保留最近 600 帧，FD 按 8 字节切换。波形横坐标为采样顺序。冻结仅暂停显示，后台继续采集。
7. 界面页为嵌入的 LVGL 9 单页设计器。滑条联动文字、按钮切换开关。生成的 display/ui.c 单独提供，需要在固件里初始化显示和输入，并配置适用的字体。选择解压后的 workbench.json 可恢复设计与分配，不含原始日志、原项目源码和构建产物。

## 协作和环境

在协作页明确同步后，mcu_snapshot 可查询当前会话的工程、引脚、构建统计和通道名称及统计值。快照在宿主内存保留最多 5 分钟的查询有效期。再次分享会覆盖旧快照。撤回不删除已有对话。界面页采用独立授权，供 mcu_ui_snapshot、mcu_ui_propose 读取布局和提出数值变更。不会读取其他会话的日志。AI 工具的输出可进入模型上下文。

mcu_doctor 只读检查宿主可见的工具链、配置目录和可选工具。路径可见不证明版本兼容或插件已启用。使用 /mcu-workbench 指导模型按能力选择工具。独立预览可复制摘要，无法使用 DSH 专属功能。

## 开源复用和参考

- 直接使用 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的侧栏、终端和工具 API，复用 [NextSkills LVGL Workbench](https://github.com/zizhennini/nextskills/tree/main/plugins/dsh-plugin-lvgl-workbench) 设计器、C 生成器和提案处理。
- [Apache ECharts](https://github.com/apache/echarts) 绘制波形，[Papa Parse](https://github.com/mholt/PapaParse) 解析 CSV，[fflate](https://github.com/101arrowz/fflate) 打包工程，[Lucide](https://github.com/lucide-icons/lucide) 提供图标，[esbuild](https://github.com/evanw/esbuild) 打包客户端。归属与许可见 THIRD_PARTY_NOTICES.md。
- [ESP-GSP](https://github.com/espressif/esp-gsp/tree/master/integrations/deepseek-harness) 提供资源预算与交互验证参考。协作技能可引导使用其 gsp_project_context、gsp_verify 和 gsp_verify_interaction。
- [dsh-firmware](https://github.com/JingYu-er/dsh-firmware) 提供环境诊断与构建分层的参考。[esp-dev-skill](https://github.com/zizhennini/nextskills/tree/main/plugins/dsh-plugin-esp-dev-skill) 提供 SDK 版本核对参考。
- [dsh-embedded-workbench](https://github.com/wsy320/dsh-embedded-workbench) 提供通道分组与只读快照参考。[dsh-serial-console](https://github.com/InfinitePersistence/dsh-serial-console) 提供有限日志窗口与会话协作参考。[Serial Studio](https://github.com/Serial-Studio/Serial-Studio) 提供串行数据可视化参考。以上是可选协作或设计参考，未内置其服务器和设备驱动。

## 源码构建

工作台包包含编译好的 client.js、lib 及必要资源。源码开发使用 dev/ 和 src/。克隆整个 nextskills 仓库以保留相邻的 LVGL 工作台源码。在本插件目录新开 PowerShell 7，执行以下命令。关闭窗口即可结束隔离环境。

```powershell
. ./isolate.ps1
New-Item -ItemType Directory -Force .local/vendor
Copy-Item dev/package*.json .local/vendor/
npm ci --prefix .local/vendor
node dev/build.mjs
node --test dev/test.mjs
npm pack --pack-destination .local
```

