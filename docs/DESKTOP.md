# 桌面控制（AT-SPI 控件 + X11 截图/键鼠，v0.5.2-dev）

## 作用与范围

- 让远程 MCP 客户端操作板子屏幕（HDMI，X11 会话）上的窗口，分两类工具：
  - **控件工具**（`uia_*`，AT-SPI）：读取并操作 **GTK 应用**的界面控件，如终端、文件管理器、文本编辑器、系统设置。结果精确、不依赖坐标，优先使用。
  - **屏幕工具**（`desktop_screenshot` / 点击 / 拖动 / 滚动 / 输入 / 按键，X11）：适用于**任何顶层窗口**，包括没有无障碍接口的 Qt、Chromium、Electron 应用。
- 工具名和参数尽量与 Windows 原版 LocalBridge / LocalBridge-UIA 保持一致。
- 不修改 `toolkit-accessibility`：非 GTK 应用只能用屏幕工具。

## 开启（只能在板上本机操作，默认关闭）

```
scripts/lb set-desktop 工作区ID on
scripts/lb list
scripts/lb stop
scripts/lb start
```

- 修改开关后必须**重启服务**。
- 工具列表只在会话开始时下发，所以已经连上的会话要重新连接才能看到新工具。
- 关闭开关后，下一次调用会被拒绝；看门狗在约 3 秒内收回桌面控制权。

## 工具（desktop=true 时额外注册 17 项）

| 工具 | 说明 |
|---|---|
| `desktop_list_windows` | 列出屏幕上的顶层窗口：windowId（X11）、windowRef（AT-SPI，应用不可访问时为 null）、应用、pid、标题、是否活动、是否最小化、坐标、accessible |
| `desktop_acquire` | 用 windowRef **或** windowId（二选一）独占控制一个窗口，并把它切到前台；板子桌面弹出通知。返回 `elementTools` / `screenTools` 表示可用的工具类别，`focused` 表示是否已在前台 |
| `desktop_release` | 释放控制 |
| `uia_dump_tree` | 所控窗口的控件树：ref、角色、名称、状态、动作、坐标、短文本。`showingOnly=true` 跳过隐藏控件，快得多 |
| `uia_find_elements` | 按精确名称、名称包含（不区分大小写）或角色查找控件，同样支持 `showingOnly` |
| `uia_invoke` | 执行控件动作（点击、按下、激活、切换）：按钮、菜单项、复选框等 |
| `uia_set_value` | 整体替换可编辑控件的文本，最多 10000 字 |
| `uia_read_text` | 读取文本，最多 65536 字 |
| `uia_focus` | 把键盘焦点移到指定控件 |
| `desktop_screenshot` | 所控窗口的截图（png 或 jpeg），附宽高和屏幕位置 `screenBounds` |
| `desktop_wait_window` | 等待指定**精确标题**的新窗口出现（默认同一进程，最多 10 秒），把租约转移过去并返回它的截图；**不会重复**打开它的那个动作 |
| `desktop_move` | 移动指针 |
| `desktop_click` | 左键/右键，单击/双击 |
| `desktop_drag` | 左键拖动，100–3000 毫秒；无论成功失败都会松开按键 |
| `desktop_scroll` | 滚轮，-10 到 10 格，正数向上 |
| `desktop_type_text` | 输入 1–200 个字符（支持中文等 Unicode） |
| `desktop_press_keys` | 组合键 1–4 个：CTRL ALT SHIFT META ENTER TAB ESC SPACE BACKSPACE DELETE 方向键 HOME END PAGEUP PAGEDOWN A–Z 0–9 F1–F12；按顺序按下，逆序松开；桌面快捷键被拒（`HOTKEY_BLOCKED`，见安全设计） |

坐标规则：所有 x/y 都是**最近一次 `desktop_screenshot` 图片内**的像素（左上角为 0,0）。窗口移动或改变大小后必须重新截图。
控件树里的 `bounds` 是屏幕坐标，减去截图的 `screenBounds.x / y` 就是图片内坐标。

## 安全设计

- **锁屏保护（v0.5.1 新增）**
  - 起因：2026-09-29 公网远程测试时板子处于 GNOME 锁屏，`_NET_ACTIVE_WINDOW` 仍是 gedit，前台检查照样通过，键盘输入却进了**锁屏密码框**（当时随即被清空，没有按 ENTER）。v0.5.0 因此可以被远程用来尝试解锁。
  - 现在辅助进程每次截图、鼠标、键盘、切前台之前，都会通过会话 D-Bus 查询锁屏状态：先问 `org.gnome.ScreenSaver.GetActive`，再问 `org.freedesktop.ScreenSaver`（不自动拉起服务，1 秒超时）。
  - 锁屏时这些操作一律返回 `SCREEN_LOCKED`；`desktop_acquire` 仍可取得租约，但不切前台，并返回 `screenLocked: true`。
  - **查询失败或超时按锁屏处理**。只有两个服务都不存在时才判为“未知”（`screenLocked: null`）并放行，例如没有锁屏程序的桌面。
  - 输入过程中**每个字符之前**都重新查询，中途锁屏立即停止并报告已打字数；拖动中每 5 步查询一次，停止时一定松开左键。
  - 按用户决定（2026-09-29），控件工具（`uia_*`）锁屏后仍可使用：它们只作用于应用本身，碰不到锁屏界面。代价是锁屏后面应用里的内容仍可被读写。
  - `desktop_list_windows` 返回 `screenLocked`（true / false / null）。
  - 想在无人值守时远程操作屏幕，要在板上关闭自动锁屏；本工具永远不会尝试解锁。
- **桌面快捷键拦截（v0.5.1 新增，用户 2026-09-29 决定）**：`desktop_press_keys` 拒绝会作用到所控窗口之外的组合键，返回 `HOTKEY_BLOCKED`：任何含 META 的组合（概览/应用搜索、Super+L 等）、任何 CTRL+ALT+… 组合（终端、注销、切换工作区和虚拟终端）、ALT+TAB、ALT+ESC、ALT+F1、ALT+F2（运行命令框）。应用内快捷键如 CTRL+S、CTRL+A、ALT+F4 不受影响。
- **系统界面不可控制（v0.5.1 新增）**：`gnome-shell`（锁屏、顶栏、polkit 授权框、关机菜单）及其他锁屏、登录、授权进程，不会出现在窗口列表里，也不能被获取（`SYSTEM_UI`），所以控件工具也碰不到锁屏的密码框和按钮。
- **独占租约**
  - 同一时间只有一个会话能控制桌面，其他会话会收到 `BUSY`。
  - 每次调用都会续期；空闲 5 分钟、`desktop_release`、会话关闭、权限撤销或服务停止时自动释放。
- **窗口边界**
  - 控件工具只能操作所控窗口内的控件，越界返回 `OUTSIDE_LEASE`；窗口没有无障碍接口时返回 `NOT_ACCESSIBLE`。
  - 屏幕工具每次输入前都会重新核对：
    - 窗口仍存在、pid 没变，否则 `TARGET_CHANGED`；
    - 窗口仍在前台，否则 `FOCUS_LOST`，不会把键鼠送进别的窗口；
    - 本次租约内已截过图（否则 `NO_SCREENSHOT`；v0.5.2 起每次获取或释放都会清空截图记录，接手的会话必须先自己截图），窗口位置大小和截图时一致（否则 `GEOMETRY_CHANGED`），点在截图内（否则 `OUT_OF_BOUNDS`）。
  - 拖动中每 5 步、输入中每 20 个字重新核对前台；中途失去前台立即停止，拖动一定松开左键，组合键一定全部松开。
- **引用校验**
  - 每次控件动作前都会核对控件是否还存在、pid 和角色有没有变。
  - 变了就返回 `STALE_REF`，客户端应重新 dump，而不是猜测。
- **密码框**：控件工具永不读写，控件树里只标记 `password: true`。注意屏幕工具看得到屏幕上显示的内容，也能往任意输入框打字。
- **审计**
  - 只记录工具名、结果、`desktop.acquired` / `desktop.released`。
  - 不记录写入或输入的文本、截图、窗口标题或控件名称。
- **环境隔离**
  - 辅助进程是 `/usr/bin/python3 -I src/atspi_helper.py`，常驻运行，可用 `LB_SYSTEM_PYTHON` 改路径。
  - 它只拿到最小环境：`DISPLAY`、`XAUTHORITY`（未设置时自动使用 GDM 的 `/run/user/UID/gdm/Xauthority`）、会话总线、`HOME`、`LANG`。
  - `run_command` 启动的命令拿不到这些变量。
- **超时**
  - 普通请求最多等 15 秒，拖动 20 秒，输入 30 秒，等待窗口为设定时间再加 5 秒；超时就杀掉辅助进程，下次请求自动重启。
  - 超时的结果是“不确定”，要先截图或 dump 查看状态再决定是否重试。
- **公开模式**
  - 按用户决定，开启隧道时 desktop 工作区也会公开，`lb start --public` 的确认提示里会列出来。
  - 桌面权限包括操作终端窗口，风险等同于 shell。

## 实现要点

- X11 部分用 ctypes 调 `libX11.so.6`（EWMH：`_NET_CLIENT_LIST`、`_NET_ACTIVE_WINDOW`、`_NET_WM_PID`、`_GTK_FRAME_EXTENTS` / `_NET_FRAME_EXTENTS`），不需要 xdotool 或 python3-xlib。
- 截图用 Gdk 从根窗口读取所控窗口的区域（裁剪到屏幕内）；图像全部同色时返回 `CAPTURE_BLANK`。
- 鼠标和按键通过 AT-SPI 的合成事件（`generate_mouse_event` / `generate_keyboard_event`，底层为 XTEST）。
- 文字输入：可打印 ASCII 用 AT-SPI 字符串合成；中文等键盘布局上没有的字符改用 XTEST，把一个空闲键码临时映射为该字符的 Unicode keysym，按下松开后立即恢复（与 xdotool 相同的做法）。AT-SPI 2.36 的字符串合成会静默丢掉这类字符，不能使用。
- 控件树：隐藏控件不再计算坐标（以前会出现 -2147483648 这种无效坐标）；接口列表有缓存；`showingOnly` 直接跳过隐藏的子树。
- GTK 弹出菜单（popover）打开后才处于 showing 状态：先点开菜单按钮，再用 `showingOnly=true` dump/find。菜单项的角色是按钮（AT-SPI 2.36 叫 `push button`，新版叫 `button`）或 `check box`，不是 `menu item`；按角色查找时以 dump 里实际显示的名称为准。

## 板上验收

1. 在板子桌面打开 gedit，保持一个**新的空白未保存文档**，不要碰板子的键盘鼠标。
2. 运行：

```
node scripts/desktop-check.cjs gedit
```

- 脚本会走完整链路：本机服务 → 辅助进程 → AT-SPI / X11。
- 检查内容：窗口列表（含 windowId）、独占与 BUSY、切到前台、控件树（完整与 showingOnly 的节点数和耗时）、控件写入标记并读回再清空；截图 png/jpeg 尺寸；点击编辑区后逐步输入并读回：英文、单独 BACKSPACE、CTRL+A 加 BACKSPACE、中文、中英混合、再次清空；拖动、滚动；越界点击和非法按键被拒绝；审计里不含输入内容；逐个点开可见的“Menu”按钮，按 ref 对比新出现的控件、showingOnly 能否找到、ESC 能否关闭；释放后其他会话可以接管。
- 只往**内容为空**的可见编辑区写字；编辑区不为空就判 FAIL，不会覆盖任何内容。结束后文档为空，但标题可能带 `*`（已修改），关闭时选“不保存”即可。
- 开始前如果屏幕是锁着的，脚本直接判 FAIL 并停止，什么都不发送。

3. 锁屏保护验收（v0.5.1）：

```
node scripts/desktop-check.cjs --lock-test
```

- 脚本先在未锁屏时确认能截图，然后提示 `LOCK THE BOARD SCREEN NOW`：在板子键盘上按 Super+L 锁屏（最多等 90 秒）。
- 检测到锁屏后，确认截图、点击、移动、输入（只试一个 `x`）、按键（只试 SHIFT）都返回 `SCREEN_LOCKED`，获取窗口时不切前台，控件读取仍可用，列表里没有 gnome-shell。**全程不发送 ENTER。**
- 然后提示 `UNLOCK THE BOARD SCREEN NOW`：在板上输入密码解锁（最多等 120 秒）。确认恢复后可以切前台和截图。
- 输出里的 `diag` 行记录锁屏服务名和 X 输入焦点的位置，用于以后改进；其中不含令牌或内容。

## 依赖（板子上已确认）

- 系统 python3 3.8 + python3-gi + gir1.2-atspi-2.0 + gir1.2-gtk-3.0（Gdk 3.24）
- at-spi2-core 2.36，会话为 X11，X 服务器有 XTEST 扩展
- 不能用 conda 的 python
