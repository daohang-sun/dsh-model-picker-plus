# dsh-model-picker-plus

**模型选择器增强**：把 DSH 对话输入框右下角的模型选择器（`conversation.input.model` 槽位）换成按供应商分组的双栏选择器，模型名更整洁，并且可以在选择器里直接切换推理等级、为**当前会话**单独设置上下文长度，同时保留 **智能体团队协作** 入口。

- 适用环境：DSH Web / Desktop 界面；按 **0.4.0-rc.1** 的服务与事件契约实现，清单不限制 DSH 版本
- 许可证：[MIT](LICENSE)

## 功能

- **供应商双栏**：左栏列出提供商（附模型数量），右栏显示选中提供商的模型；搜索框跨全部提供商匹配模型名与 ID。
- **模型名美化**：`MiniMax/MiniMax-M3.1-Flash` 显示为 `M3.1 Flash` + `MiniMax` 标签，`kimi/kimi-k3.1-pro` 显示为 `K3.1 Pro` + `Kimi`，`hy4-flash` 显示为 `HY4 Flash` 等。原始目录名称保留在行的悬停提示里。
- **推理等级**：悬停或键盘高亮某个模型时，旁边弹出的详情卡列出适配器上报的推理等级（`model.reasoning.efforts`）；点击即切换所选会话的推理等级。
- **会话级上下文长度**：模型行显示模型自身的容量；详情卡列出「上下文窗口」档位（默认 / 128K / 256K / 512K，十进制 token）。点选后只对当前会话生效，不改 `llm-pi-ai` 里的模型配置，也不影响其他会话或同一模型的其他对话。切换对话、重开 DSH 都保留；点「默认」清除覆盖、跟随模型自身窗口（当前模型为 1M）。悬停每个档位会显示一句简短英文任务说明（与推理等级提示风格一致）。**自定义输入已取消**（只提供预设档位）。
- **智能体团队协作**：选择器底部保留与官方菜单一致的「智能体团队协作」行（右侧显示开启 / 关闭并带进入箭头）。点击后在同一面板内进入设置页，可通过开关开启或关闭；开启后触发按钮会像官方客户端一样显示蓝色协作图标。关闭团队协作时会同步保存新会话的默认值；如果当前会话已经用过模型，会先显示确认提示。该入口只在根会话中显示。
- 选择器触发按钮继续遵循外壳的紧凑/展开设置（`--dsh-composer-model-text-display`、`--dsh-composer-model-icon-display`）。

### 档位与依据

上下文窗口不是越大越好。长上下文基准显示：即使宣称 32K 以上的模型，也只有约一半能在 32K 保持令人满意的表现（[RULER](https://arxiv.org/abs/2404.06654)）；在需要非字面匹配的检索里，32K 时 13 个模型中有 11 个跌破短上下文基线的 50%（[NoLiMa](https://arxiv.org/abs/2502.05167)）；对 18 个模型的测试中，性能会随输入长度增加而下降，即使任务本身很简单（[Context Rot](https://www.trychroma.com/research/context-rot)）；相关信息位于中间时也会被忽略（[Lost in the Middle](https://arxiv.org/abs/2307.03172)）。Anthropic 因此把上下文视为有限注意力预算，主张只放入「最小的高信号 token 集合」（[Effective context engineering](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents)）。针对编码 Agent 的 2026 年实测案例则给出按任务分化的压缩阈值：驱动 PR 约 200K–250K、研究 250K–300K、QA 250K–350K、构建/代码理解 300K–450K，成本最优点在 220K–240K，低于约 200K 或高于约 600K 都不划算（[LangWatch](https://langwatch.ai/research/finding-the-optimal-context-window)）。

据此提供三个「甜点」档位加默认档：

| 档位 | token | 适用任务 |
|---|---|---|
| 默认 | 模型自身窗口（当前为 1M） | 不确定任务规模，或确实需要模型上限时；清除本会话覆盖 |
| 128K | 128,000 | 轻量 · 短任务：单轮问答、翻译润色、短文档总结、小范围代码修改 |
| 256K | 256,000 | 均衡 · 日常（推荐）：多轮对话、单模块或多文件开发、长文阅读与资料整理 |
| 512K | 512,000 | 长程 · 重度：跨文件/整库分析、深度研究、长程智能体；再往上收益递减，建议配合压缩与检索 |

本插件沿用 profile 中的压缩配置（`thresholdRatio: 0.75`、`headroomTokens: 49152`），因此三档的自动压缩触发点约为 **79K / 192K / 384K**；`默认` 在 1M 模型上约为 786K。若修改了 profile 的压缩配置，触发点会随之变化。

## 环境要求

- DSH Web / Desktop 界面均可（没有平台专属代码）；按 **0.4.0-rc.1** 实现。清单未声明 `engines.dsh` 或 DSH peer 依赖，因此不会因版本声明被拒绝加载。
- 「智能体团队协作」入口依赖 DSH 内置的 Agent Teams 功能；内置的 `agent-team` 投影或 `remote.agentTeams` 不可用时，该行自动隐藏。
- 使用 DSH 自带的模型目录、设置表单与设置写入服务；会话级窗口通过本机已认证的同源路由与 Host 拦截实现，不额外安装依赖，也不访问外网。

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
- 点击「上下文窗口」的默认 / 128K / 256K / 512K 档位，设置当前会话的上下文长度（「默认」= 跟随模型自身容量，只影响当前会话）；悬停档位可看简短英文任务说明。
4. 点击面板底部的「智能体团队协作」行进入设置页：
   - 打开或关闭「开启智能体团队协作」开关；
   - 开关的结果作用于当前会话，并同时写入 `agent-team` 配置的 `defaultEnabled`（作为新会话的默认值）；
   - 关闭一个已经使用过模型的会话时，会先显示确认说明；确认后才真正关闭。
   - 左上角的返回按钮（或 `Esc`）回到模型列表。

## 配置写入与副作用

- **会话级上下文窗口**：不通过 `remote.settings.mutate` 写 `contextWindow`；覆盖值只存在 `~/.dsh/model-picker-plus/session-windows.json`（`DSH_HOME` 存在时取其目录），由 Host 端拦截 LLM 与会话读写来生效。模型自身容量仍来自 DSH 设置镜像（`ctx.configForms.describe()` 的 `llm-pi-ai` 命名空间）。
- **能力租约（capability lease）**：插件加载时，如果 `llm-pi-ai` 配置中存在 `bailian` 供应商、id 匹配 `^deepseek-v4\.1-flash(-\d+)?$` 的模型（当前是 `deepseek-v4.1-flash-1214`，旧版是 `deepseek-v4.1-flash-1017`，按型号前缀匹配以免改名后失效），会为它补齐缺失的 `contextWindow: 1000000`、`input: ["text","image"]`（原值缺少 `image` 时）、`reasoningEfforts: {off, low, medium, high}`。已有值不会被覆盖，只有缺口会被写入；写入的值记录在浏览器 `localStorage`（`dsh-model-picker-plus.capability-leases`）。卸载/刷新时，约 3 秒后若没有更新的实例接管，就把仍然等于租约值的字段 `unset` 掉；已被用户改过的值保持不变。
- **多 profile 镜像**：DSH 的设置写入只落到当前运行的 profile。插件启用期间，Host 端（[host.js](host.js)）会监听当前 profile 的 `cordis.patch.yml`，把其中完整的 `- id: llm-pi-ai` 行原样复制到同一 `profiles` 目录下、同样已包含该行的其他 profile；每次激活时同步一次，之后随文件变化同步。其它行不受影响；插件卸载后停止监听。
- **智能体团队协作**：开关通过 `remote.agentTeams.setEnabled(sessionId, enabled)` 写入当前会话，并通过 `configForms.get('agent-team').set('defaultEnabled', enabled)` 同步新会话默认值；状态来自会话投影 `agentTeam` / `modelSelection`。这部分行为与 DSH 0.4.0 自带的 Agent Teams 菜单一致。
- 插件不收集、不上传任何数据。

## 工作原理

| 部分 | 文件 | 作用 |
| --- | --- | --- |
| Host | [host.js](host.js) | 入口导出 `apply(ctx)`；安装会话级窗口支持，并监听活动 profile 的 `cordis.patch.yml` 镜像 `llm-pi-ai` 行到其他 profile |
| Host | [context-window.js](context-window.js) | 会话级上下文窗口：pre-step 的 AsyncLocalStorage 作用域、`llm.resolveModelInfo` / `prepareCall` 包装、会话 `requestContext` / `append` / `requestHeader` 包装、同源读写路由与 JSON 持久化 |
| Host | [index.js](index.js) | 兼容入口：`export * from './host.js'`（包的主导出为 `host.js`） |
| Client | [client.js](client.js) | 通过 `window.__ModuleLoader__.load({ id: 'dsh-model-picker-plus', factory })` 注册客户端模块，向 `conversation.input.model` 注册 `priority: -1` 的占位者，覆盖自带选择器（该槽位标记为 `shadows-shipped-ui`） |
| Bundle | [cordis.patch.yml](cordis.patch.yml) | 插入 `id: model-picker-plus`、`name: dsh-model-picker-plus` 行 |

数据来自 DSH 内置服务：

- `modelDirectories.directoryFor(sessionId)`：按会话取模型目录，与 `/model` 命令、自带选择器使用同一份状态和 `select` 动作。
- `configForms.describe()`：共享设置镜像，用于读取适配器容量与 provider 配置。
- `remote.settings.mutate(ns, ops, undefined)`：写入设置，成功后用 `face.acceptView(...)` 把结果折回镜像。
- `webServer.register(...)`：Host 端注册同源路由 `GET/POST /api/model-picker-plus/session-window`（`auth: 'required'`），供选择器读写当前会话的覆盖值。
- 客户端只依赖浏览器模块表里的 `react`、`react-dom`，不额外导入 Harness Client 包。

### 会话级上下文窗口

DSH 0.4 的 `contextWindow` 来自模型路由元数据，会话选模型请求里没有这个字段。插件采用「Host 层按会话覆盖」的办法，不改 DSH 核心、不改模型配置：

1. `agent/pre-step` 是 waterfall 事件。插件以 `prepend: true, global: true` 挂到链首，用 `AsyncLocalStorage.run(session, () => next())` 把当前会话带进后续 listener。`compaction-basic` 在 pre-step 里调用 `llm.resolveModelInfo()` 计算阈值和摘要预算，此时包装后的方法返回该会话的覆盖窗口。
2. `llm.prepareCall()` 的返回对象也按同样方式替换 `context.contextWindow`，覆盖 pre-step 内其它用到窗口的调用路径。
3. 界面上下文环的分母来自 `request/context` 事件，而该事件在 pre-step 之后的 step 主体里写入。插件包装会话实例的 `requestContext()`（让 agent-loop 读到覆盖值并检测到变化）和 `append()`（把写入的 `request/context.contextWindow` 换成覆盖值），因此下一次请求后上下文环会跟随新窗口。
4. 压缩判定还会读取 `requestHeader().config.maxTokens` / 适配器的 `defaultMaxTokens` 作为输出预留。覆盖窗口小于它时，插件只在当前会话的 pre-step 作用域内把预留收紧到 `max(1024, floor(window / 4))`，避免 `compaction-basic` 报 `leaving no message budget`；真实请求头和落盘日志仍保留模型配置里的输出上限，作用域外 `resolveModelInfo` 也返回原始窗口。
5. 覆盖值按 `sessionId` 存在上述 JSON 文件里，不写入 DSH 会话日志（0.4 的 `Session.append` 不接受自定义事件类型，插件不冒这个险）。插件卸载或关闭时还原所有补丁，所有会话回到模型默认窗口。

效果：同一模型下，A 会话用默认（1M）、B 会话选 256K 时，B 的自动压缩按 `min(256K × thresholdRatio, 256K − headroom)` 计算，A 的触发线和摘要预算不受影响。插件仍不替换官方压缩器，只是把会话窗口喂给它。

## 关闭 / 卸载

在 Plugins 页面关闭插件或取消勾选对应行后，覆盖的选择器被卸载，官方选择器 (`conversation.input.model` 自带占位者) 重新出现；Host 端停止镜像并还原会话/LLM 方法补丁，所有会话回到模型默认窗口，浏览器端在约 3 秒后释放仍归插件所有的能力租约。`/model` 命令在插件启用期间也始终可用。

## 兼容性与限制

- 插件替换的是 DSH 自带 UI 槽位，依赖 DSH 0.4.0-rc.1 的客户端服务与槽位契约；DSH 升级后可能需要更新。去掉清单版本限制只会跳过版本门禁，并不会改变这一点。
- 0.4.0 中 `conversation.input.model` 的子槽位（`conversation.input.model.label` / `options` / `pane` / `teamIcon`）由官方占位者声明；本插件以更低优先级覆盖该槽位，无法调用这些子槽位的 `renderSlot`。因此第三方通过 `conversation.input.model.options` / `.label` 追加的行或标签不会出现在本插件里；本插件直接读取同一会话投影并调用同一远程接口，重新实现了内置的「智能体团队协作」行与设置页。
- 推理等级菜单只展示适配器为该模型上报的等级；上下文长度可从「上下文窗口」的默认 / 128K / 256K / 512K 中选择（不提供自定义输入）。「默认」使用模型自身窗口（当前模型为 1M）；1M 不再作为单独的预设档位。
- 会话覆盖只改变这个对话的压缩判定与界面上下文环，不改模型的真实容量：把它设得比模型真实容量大，自动压缩会推迟到超过真实窗口才触发，可能直接收到提供商超限错误，插件不做钳制。
- 覆盖按会话记录，切换模型后仍沿用同一会话的覆盖值；新会话不会自动继承。覆盖值不写入会话日志，因此 fork 出来的会话、导出/导入的会话不会携带它（它们回到模型默认）。
- 覆盖值存在本机 JSON 文件里；删除会话后其条目可能残留在文件中，但不会影响其他会话。
- 能力租约只针对 `bailian` 的 `deepseek-v4.1-flash-*`（按 `^deepseek-v4\.1-flash(-\d+)?$` 匹配型号前缀），属于对目录缺失能力的补齐；如果配置里没有这个供应商或模型，不会写入任何东西。
- 多 profile 镜像只处理 `llm-pi-ai` 这一行，并且只写入本来就有该行的其他 profile。

## 目录结构

| 文件 | 作用 |
| --- | --- |
| `host.js` | Host 插件入口：安装会话级窗口支持，并镜像 `llm-pi-ai` 设置行 |
| `context-window.js` | Host 模块：会话级上下文窗口覆盖（ALS、LLM/会话补丁、同源路由、JSON 存储） |
| `index.js` | 兼容入口（转发 `host.js`） |
| `client.js` | 客户端模块：供应商双栏模型选择器、模型名美化、推理等级控件、会话级上下文长度档位、智能体团队协作入口与设置页 |
| `cordis.patch.yml` | bundle 补丁层 |
| `locale/en.json`、`locale/zh.json` | 插件页标题与说明 |
| `icon.svg` | 插件图标 |
| `LICENSE` | MIT 许可证 |

## 许可证

[MIT](LICENSE)
