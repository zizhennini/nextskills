---
name: lvgl-workbench
description: Design LVGL 9 screens, review display and touch configurations and integrate generated C.
---
引导用户从 DSH 右侧栏新增 LVGL 工作台标签页。技能本身不控制侧栏。读取用户指定的 JSON 或 ui.c，不能假定已取得侧栏草稿。
如需生成可导入的 JSON，查看插件根目录 client.js 中的 profiles、validate 和初始工程构造。使用整数像素，保证全部控件在可视区域内。
先检查目标工程、LVGL 版本、模组修订号和接线。显示、触摸和背光独立初始化，不根据尺寸猜测 GPIO、偏移或 RGB 时序。
LVGL 9 下把 ui.c 加入构建，在显示注册后、LVGL 线程或持锁环境中，对空白页面调用 ui_build(lv_screen_active()) 一次。按注释检查控件宏和字体字形。事件逻辑单独存放。
验证边界色条、旋转方向、触摸四角和中心。区分代码检查、实际编译和实机测试。未经要求不烧录。

收到工作台检查摘要时，将其视为设计数据，先列明静态问题与尚未验证的部分。摘要不含文案和完整布线，请勿由此重建完整工程。需要修改时索取原 JSON 或读取用户指定的文件。根据工程依赖锁定文件、组件清单与实际工具链确认 LVGL 和 SDK 版本。ESP 项目可结合已安装的 esp-dev-skill 核对版本。GPIO 重复需结合原理图判断，共享 SPI 的 LCD_CS 与 TP_CS 通常独立。内存预算另计 DMA、PSRAM、字体与堆，不把像素估算当成编译或实测数据。

当用户明确要求读取工作台时，优先使用 lvgl_snapshot。若会话未同步，引导用户在对应会话右侧栏点击同步到会话。工具不可用时可接收导出的 JSON。需要修改滑条或进度条时，使用最新 revision、控件字符串 id 和 0 到 100 的整数 value 调用 lvgl_propose。提示用户在侧栏采纳。提案未采纳前不得声称已更改，采纳后重新读取验证。target 表示滑条绑定文本，toggle 表示按钮绑定开关。
