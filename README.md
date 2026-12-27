# dsh-model-picker-plus

**模型选择器增强**：把 DSH 对话输入框右下角的模型选择器（`conversation.input.model` 槽位）换成按供应商分组的双栏选择器，模型名更整洁，并且可以在选择器里直接切换推理等级、调整上下文长度。

- 适用环境：DSH **0.3.0-rc.5**（`engines.dsh: ^0.3.0-rc.5`）的 Web / Desktop 界面
- 许可证：[MIT](LICENSE)

## 功能

- **供应商双栏**：左栏列出提供商（附模型数量），右栏显示选中提供商的模型；搜索框跨全部提供商匹配模型名与 ID。
- **模型名美化**：`MiniMax/MiniMax-M3.1-Flash` 显示为 `M3.1 Flash` + `MiniMax` 标签，`kimi/kimi-k3.1-pro` 显示为 `K3.1 Pro` + `Kimi`，`hy4-flash` 显示为 `HY4 Flash` 等。原始目录名称保留在行的悬停提示里。
- **推理等级**：悬停或键盘高亮某个模型时，旁边弹出的详情卡列出适配器上报的推理等级（`model.reasoning.efforts`）；点击即切换所选会话的推理等级。
- **上下文长度**：模型行与详情卡显示该模型的上下文容量；详情卡支持 128K / 256K / 512K / 1M 预设，也可输入 `131072`、`128K`、`1M` 这类数值；「默认」会清除显式配置的 `contextWindow`。
- **兼容子槽位**：`conversation.input.model.label` 的贡献照常渲染在触发器和模型行里，`conversation.input.model.options` 的贡献渲染在下拉面板中。
- 选择器触发按钮继续遵循外壳的紧凑/展开设置（`--dsh-composer-model-text-display`、`--dsh-composer-model-icon-display`）。

## 环境要求

- DSH **0.3.0-rc.5**（`engines.dsh: ^0.3.0-rc.5`），Web / Desktop 界面均可（没有平台专属代码）。
- 使用 DSH 自带的模型目录、设置表单与设置写入服务，不额外安装依赖，不引入额外网络请求。

## 安装

在 DSH 的 **Plugins / 插件** 页面选择 **Add plugin**，输入 Git 仓库地址：

```
github:daohang-sun/dsh-model-picker-plus
```

也可以在对话里让助手调用 `plugin_manager` 的 `install_bundle`，`target` 填 `github:daohang-sun/dsh-model-picker-plus`；或克隆仓库后选择本地目录。

安装后 Host 会立即挂载插件；如果界面没有马上变化，刷新一次 GUI 窗口（`Ctrl+R` / 重新打开）让浏览器加载新的客户端模块。

### 从源码本地安装

```powershell
git clone https://github.com/daohang-sun/dsh-model-picker-plus.git
# 然后在 DSH 的 Plugins → Add plugin 中选择该目录
```

## 使用

点击对话输入框右下角的模型按钮打开选择器：

1. 左栏选择供应商，或在顶部搜索框输入关键字跨供应商搜索。
2. 在右栏点击模型选中它。
3. 悬停/键盘高亮某个模型，在弹出的详情卡里：
   - 点击推理等级胶囊切换该模型的推理等级；
   - 点击 128K / 256K / 512K / 1M 预设，或在输入框里输入所需 token 数后回车，立即写入上下文长度；
   - 点击「默认」清除显式写入的上下文长度。

## 配置写入与副作用

- **上下文长度写入的是供应商配置**：通过 `remote.settings.mutate` 写入 `llm-pi-ai` 命名空间，落盘位置与「设置 → 模型」一致（profile 的 `cordis.patch.yml`）。修改某个模型的容量会影响所有路由到该模型的会话的压缩预算与溢出判定。若模型在配置的 `models` 列表里有条目，写到 `providers.<provider>.models[<i>].contextWindow`；否则写到 `providers.<provider>.modelOverrides.<modelId>.contextWindow`（只修正容量，不缩小提供商的模型集合）。
- **能力租约（capability lease）**：插件加载时，如果 `llm-pi-ai` 配置中存在 `bailian` 供应商的 `deepseek-v4.1-flash-1017` 条目，会为它补齐缺失的 `contextWindow: 1000000`、`input: ["text","image"]`（原值缺少 `image` 时）、`reasoningEfforts: {off, low, medium, high}`。已有值不会被覆盖，只有缺口会被写入；写入的值记录在浏览器 `localStorage`（`dsh-model-picker-plus.capability-leases`）。卸载/刷新时，约 3 秒后若没有更新的实例接管，就把仍然等于租约值的字段 `unset` 掉；已被用户改过的值保持不变。
- **多 profile 镜像**：DSH 的设置写入只落到当前运行的 profile。插件启用期间，Host 端（[host.js](host.js)）会监听当前 profile 的 `cordis.patch.yml`，把其中完整的 `- id: llm-pi-ai` 行原样复制到同一 `profiles` 目录下、同样已包含该行的其他 profile；每次激活时同步一次，之后随文件变化同步。其它行不受影响；插件卸载后停止监听。
- 插件不收集、不上传任何数据。

## 工作原理

| 部分 | 文件 | 作用 |
| --- | --- | --- |
| Host | [host.js](host.js) | 入口导出 `apply(ctx)`；监听活动 profile 的 `cordis.patch.yml` 并镜像 `llm-pi-ai` 行到其他 profile |
| Host | [index.js](index.js) | 兼容入口：`export * from './host.js'`（包的主导出为 `host.js`） |
| Client | [client.js](client.js) | 通过 `window.__ModuleLoader__.load({ id: 'dsh-model-picker-plus', factory })` 注册客户端模块，向 `conversation.input.model` 注册 `priority: -1` 的占位者，覆盖自带选择器（该槽位标记为 `shadows-shipped-ui`） |
| Bundle | [cordis.patch.yml](cordis.patch.yml) | 插入 `id: model-picker-plus`、`name: dsh-model-picker-plus` 行 |

数据来自 DSH 内置服务：

- `modelDirectories.directoryFor(sessionId)`：按会话取模型目录，与 `/model` 命令、自带选择器使用同一份状态和 `select` 动作。
- `configForms.describe()`：共享设置镜像，用于读取适配器容量与 provider 配置。
- `remote.settings.mutate(ns, ops, undefined)`：写入设置，成功后用 `face.acceptView(...)` 把结果折回镜像。
- 客户端只依赖浏览器模块表里的 `react`、`react-dom`，不额外导入 Harness Client 包。

## 关闭 / 卸载

在 Plugins 页面关闭插件或取消勾选对应行后，覆盖的选择器被卸载，官方选择器 (`conversation.input.model` 自带占位者) 重新出现；Host 端停止镜像，浏览器端在约 3 秒后释放仍归插件所有的能力租约。`/model` 命令在插件启用期间也始终可用。

## 兼容性与限制

- 插件替换的是 DSH 自带 UI 槽位，依赖 DSH 0.3.0-rc.5 的客户端服务与槽位契约；DSH 升级后可能需要更新。
- 推理等级菜单只展示适配器为该模型上报的等级；上下文长度输入必须是正整数（可带 K / M 后缀）。
- 上下文长度修改会立即写入 profile 设置，影响同一提供商配置下的所有会话，而不是单个会话。
- 能力租约只针对 `bailian` 的 `deepseek-v4.1-flash-1017`，属于对目录缺失能力的补齐；如果配置里没有这个供应商或模型，不会写入任何东西。
- 多 profile 镜像只处理 `llm-pi-ai` 这一行，并且只写入本来就有该行的其他 profile。

## 目录结构

| 文件 | 作用 |
| --- | --- |
| `host.js` | Host 插件入口：镜像 `llm-pi-ai` 设置行 |
| `index.js` | 兼容入口（转发 `host.js`） |
| `client.js` | 客户端模块：供应商双栏模型选择器、模型名美化、推理等级与上下文长度控件 |
| `cordis.patch.yml` | bundle 补丁层 |
| `locale/en.json`、`locale/zh.json` | 插件页标题与说明 |
| `icon.svg` | 插件图标 |
| `LICENSE` | MIT 许可证 |

## 许可证

[MIT](LICENSE)
