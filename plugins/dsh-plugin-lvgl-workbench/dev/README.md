# LVGL Workbench 0.3.0 · DeepSeek Harness

[独立工作台](../preview.html) · [DSH Web 实测截图](../assets/dsh-web.png) · [真实 LVGL 帧](../assets/native-frame.png)

## 现在就能试

1. 用浏览器打开 ../preview.html。示例为 240×320 工作室控制面板。选中 brightness，编辑数值，百分比文字会跟着变化。点击试运行，拖动滑条或点击电源控制。返回设计会恢复设计值。点导出可保存工程 JSON，C 代码按钮生成 ui.c。
2. Windows 双击 simulate.cmd 运行内置示例。也可以将导出的 JSON 文件拖到 simulate.cmd。它会重新生成 native/generated/ui.c 和 ui.h、增量编译、离屏验证并启动真实 LVGL 窗口。请把业务代码放在生成目录外。示例使用示例路径中的 CLion 2026.2.1 工具链，需要 pwsh、Node 及本地 LVGL 源码。
3. 单独启动测试宿主，运行下方命令并打开终端打印的本机地址。右侧栏 → 新标签页 → LVGL 工作台。此实例独立于日常 DSH NEXT，不读入原有模型凭据。测试完成后 Ctrl+C 停止。首次运行请先按下文下载依赖。

~~~powershell
pwsh -NoProfile -File scripts/dsh-web.ps1
~~~

工具说明见[插件说明](../README.md)。发布包只含 DSH 插件和独立预览，Windows、IDF 构建脚本及源码在项目根目录。

## 重建和测试

所有命令从本目录执行。使用新的 pwsh 子进程运行 .ps1，不要在日常终端点源加载 isolate.ps1。项目内 .local/ 存放 SDK 源码副本、工具、缓存、浏览器测试文件、构建目录和独立 DSH 测试 profile，禁止提交。CLion 和 IDF 路径按本机布局，移机时需调整脚本。CLion 可单独打开 native/pc/CMakeLists.txt，选择 MinGW 工具链和独立构建目录。

~~~powershell
# 仅缺少源码时需要联网，固定 LVGL v9.3.0 并校验摘要
pwsh -NoProfile -File scripts/fetch-lvgl.ps1
# 首次配置隔离的测试宿主时使用 -Setup。日常测试无需 -Setup。
pwsh -NoProfile -File scripts/dsh-web.ps1 -Setup -Test

# 更改界面源码后重新生成插件 client.js
node scripts/bundle.mjs
node --test ../test.mjs
pwsh -NoProfile -File scripts/dsh-web.ps1 -Test

# 生成当前 UI，可以替换为工作台导出的工程 JSON
node scripts/generate.mjs examples/light.json
pwsh -NoProfile -File scripts/build-pc.ps1
node scripts/frame.mjs
pwsh -NoProfile -File scripts/build-idf.ps1
~~~

build-pc.ps1 编译后运行 --test，保存 .local/pc/frame.rgb565。frame.mjs 使用测试宿主依赖中的 sharp 生成 native-frame.png。在 .local/pc 中运行 workbench.exe --test-light 专测内置示例的滑条和开关联动，--window-test 验证 Win32 设备并自动退出。运行无参数 workbench.exe 可交互操作上一次编译的画面。PC 和 IDF 都引用 native/generated/ui.c。

ESP-IDF 5.5.5 示例目标是 esp32s3，使用 SDK 配套的 Python、Ninja、CMake 和 Xtensa 工具，未启用组件下载。native/esp/main/main.c 使用虚拟显示接收器计算刷新行数，固件供构建验证，无法直接驱动屏幕。未配置 GPIO，不自动烧录。真实板级初始化、旋转偏移、触控标定和业务逻辑属于下一阶段。

## 源码与依赖

- designer/ 为视图、样式、交互和 Lucide SVG 子集，scripts/bundle.mjs 将它们与 core.js 打包成无运行时 npm 依赖的浏览器脚本。禁止直接修改生成的 client.js。
- ../ 为 Host、会话桥、校验和代码生成。工程 JSON 仍为 version 1，旧对象缺少 ID 时自动补齐。模型只能提议数值，无法运行 shell 或触发烧录。
- native/ 使用 [LVGL 9.3.0](https://github.com/lvgl/lvgl/tree/v9.3.0) 官方 Windows 驱动、内置思源黑体 CJK 子集及软件渲染器。源码授权见本地 .local/lvgl-9.3.0/LICENCE.txt。字库只有部分字形。对外发布本地二进制前应同时核对所含字体授权。插件包不含 LVGL 二进制和字体。
- scripts/test-host/ 锁定 DSH Web 0.3.0-rc.4、Playwright 和 Lucide 工具依赖。测试优先用 DSH NEXT 附带的 Node 24.22.3。浏览器测试用独立无头 Edge，不复用用户浏览器数据。实际宿主测试和模拟 Agent 测试分开。
- 请在 dev/ 中运行上面的命令。
