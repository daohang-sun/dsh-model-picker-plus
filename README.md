# dsh-model-picker-plus

**挑模型，也可以很顺手。**

把 DSH 输入框右下角的模型选择器，换成按供应商分组的双栏面板：模型名更清爽，推理等级点一下就能切，还能给**当前会话**挑个合身的上下文窗口。智能体团队协作也留在顺手的位置。

## 好用在哪

- **双栏 + 搜索**：左栏供应商、右栏模型；搜索框跨全部供应商模糊匹配，model 名和 ID 都能搜。
- **模型名更好读**：`MiniMax/MiniMax-M3.1-Flash` 显示为 `M3.1 Flash`，原始名称留在悬停提示里。
- **推理等级随手切**：悬停模型，在旁边的详情卡点选适配器提供的等级（如 Off / Low / Medium / High），只影响当前会话。
- **上下文窗口按会话拿捏**：默认 / 128K / 256K / 512K，点选即生效，选中的档位高亮并短暂亮起 ✓。
- **智能体团队协作**：同一面板进入设置页，行为对齐官方菜单；只在根会话显示。
- **跟外壳合拍**：触发按钮继续遵循紧凑 / 展开设置。

### 上下文窗口：三档 + 默认

| 档位 | token | 适合 |
|---|---|---|
| 默认 | 跟随模型（当前 1M） | 任务规模不确定，或确实想跑满模型上限 |
| 128K | 128,000 | 短问答、翻译润色、小范围改动 |
| 256K | 256,000 | 日常多轮、单模块 / 多文件开发、长文阅读 |
| 512K | 512,000 | 跨文件 / 整库分析、深度研究、长程智能体 |

每个档位的悬停提示是一句简短英文任务建议，和推理等级的提示风格一致；只有档位超过当前模型默认窗口时，才多一句超限提醒。

上下文不是越大越好：[RULER](https://arxiv.org/abs/2404.06654)、[NoLiMa](https://proceedings.mlr.press/v267/modarressi25a.html)、[Context Rot](https://www.trychroma.com/research/context-rot) 和 [Lost in the Middle](https://arxiv.org/abs/2307.03172) 都说明，模型对长输入的利用会打折扣；编码 Agent 的个案实测里，较优区间约为 20 万–45 万 token（[LangWatch](https://langwatch.ai/research/finding-the-optimal-context-window)）。所以日常用 256K，重活再上 512K。

配合 profile 里的压缩配置（`thresholdRatio: 0.75`、`headroomTokens: 49152`），三档自动压缩触发点约为 **79K / 192K / 384K**，默认（1M）约 **786K**；改了压缩配置，触发点也会跟着变。

## 安装

在 DSH 的 **Plugins / 插件** 页面选择 **Add plugin**，输入：

```
github:daohang-sun/dsh-model-picker-plus
```

Host 会立即挂载；如果界面没变，刷新一次 GUI（`Ctrl+R` 或重新打开）。也可以 `git clone` 后在插件页选择本地目录。

## 上手

点输入框右下角的模型按钮 → 左栏选供应商，或直接搜索 → 右栏点模型 → 在模型详情卡切推理等级、选上下文窗口。底部「智能体团队协作」行可进入设置页，`Esc` 或返回按钮回到列表。

## 它做了什么，以及不做什么

- **窗口只属于当前会话**：覆盖值存在 `~/.dsh/model-picker-plus/session-windows.json`（有 `DSH_HOME` 则用它），由 Host 在 pre-step 作用域里喂给压缩器和 `request/context`，让自动压缩与界面上下文环一起跟上。不改 `llm-pi-ai` 模型配置，不写会话日志。
- **能力租约**：`bailian` 的 `deepseek-v4.1-flash-*` 若缺能力，会补上 `contextWindow: 1000000`、图片输入和推理等级；只补缺口、不覆盖已有值，卸载时释放仍属于租约的值。
- **多 profile 镜像**：把当前 profile 的 `llm-pi-ai` 行同步到其他本来就有该行的 profile，卸载后停止。
- **本地至上**：不收集、不上传数据，不发起外网请求；窗口读写走本机已认证的同源路由。

## 边界

- 按 **DSH 0.4.0-rc.1** 的 UI 槽位与服务契约实现，清单不写版本门禁；DSH 升级后可能仍需适配。官方 `conversation.input.model.*` 子槽位里由第三方追加的行不会出现。
- 窗口覆盖只改变压缩判定和上下文环，不改模型真实容量；设得比模型实际能装的大，可能直接收到提供商超限。
- 覆盖跟随会话，不跟随模型：同一会话换模型仍沿用；新会话不继承；fork、导出 / 导入的会话不携带；删除会话后 JSON 里可能留个无害的旧条目。
- 只提供预设档位，自定义输入已取消；「默认」= 模型自身窗口（当前为 1M），1M 不再单列一档。悬停标签也不再显示作用范围提示。
- 能力租约只针对 `bailian` 的 flash 型号；profile 镜像只处理本来就有 `llm-pi-ai` 行的其他 profile。

## 关闭 / 卸载

官方选择器回归，所有会话回到模型默认窗口，Host 补丁还原，能力租约释放。`/model` 命令始终可用。

## 目录结构

| 文件 | 作用 |
| --- | --- |
| `host.js` | Host 入口：安装会话级窗口支持，镜像 `llm-pi-ai` 设置行 |
| `context-window.js` | 会话级窗口覆盖：ALS 作用域、LLM / 会话补丁、同源路由、JSON 存储 |
| `index.js` | 兼容入口（转发 `host.js`） |
| `client.js` | 客户端：双栏选择器、模型名美化、推理等级、上下文窗口档位、团队协作设置页 |
| `cordis.patch.yml` | bundle 补丁层 |
| `locale/en.json`、`locale/zh.json` | 插件页标题与简介 |
| `icon.svg` | 插件图标 |
| `LICENSE` | MIT 许可证 |

## 许可证

[MIT](LICENSE)
