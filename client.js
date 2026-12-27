/**
 * dsh-model-picker-plus — composer model seat replacement.
 *
 * Shadows the shipped `conversation.input.model` seat (a documented replacement
 * point: `replaceRisk: shadows-shipped-ui`) with a two-pane picker:
 *
 *   provider rail | model list (prettified names, context + reasoning chips)
 *   ---------------------------------------------------------------------
 *   reasoning-effort chips and a context-window editor for the current model
 *
 * Data sources are the shipped ones: the shared per-session model directory
 * (`ctx.modelDirectories`, same store/verbs the /model popup uses) for models,
 * reasoning metadata and selection; the shared settings mirror
 * (`ctx.configForms.describe()`) plus the `settings` remote for the adapter
 * capacities stored in the `llm-pi-ai` profile config.
 *
 * Only baseline browser modules are required (`react`, `react-dom`), and no
 * Harness Client package is imported as a module.
 */
window.__ModuleLoader__.load({
  id: 'dsh-model-picker-plus',
  factory(require) {
    'use strict'
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement
    const useCallback = React.useCallback
    const useEffect = React.useEffect
    const useLayoutEffect = React.useLayoutEffect
    const useMemo = React.useMemo
    const useRef = React.useRef
    const useState = React.useState
    const useSyncExternalStore = React.useSyncExternalStore

    const NS = 'model-picker-plus'

    /* ------------------------------------------------------------------ *
     * Copy
     * ------------------------------------------------------------------ */
    const zh = {
      'trigger.select': '选择模型',
      'trigger.loading': '正在加载…',
      'pickerAria': '模型、推理等级与上下文长度',
      'search': '搜索模型，支持模糊匹配',
      'close': '关闭',
      'loading': '正在刷新模型列表…',
      'retry': '重试',
      'loadError': '模型目录加载失败：{message}',
      'providerError': '{name} 加载失败：{message}',
      'noModels': '暂无可选模型',
      'noMatch': '没有匹配的模型',
      'detailHint': '选择模型后可在此调整推理等级与上下文长度。',
      'effort': '推理等级',
      'effortDefault': '默认',
      'effortNone': '该模型未提供推理等级',
      'context': '上下文长度',
      'contextUnknown': '未知',
      'contextDefault': '默认',
      'contextPlaceholder': '自定义',
      'apply': '应用',
      'applying': '应用中…',
      'applied': '应用成功 ✓',
      'saved': '上下文长度已更新为 {value}',
      'reverted': '已恢复提供商默认上下文长度',
      'failed': '操作失败：{message}',
      'contextInvalid': '请输入有效的 token 数，例如 131072、128K 或 1M',
      'contextTooSmall': '上下文长度不能小于 64K（65536 token）',
      'contextTooLarge': '上下文长度不能超过 1000 万（10M）token',
      'contextLocked': '该提供商的容量来自其自身目录，无法在此修改。',
      'hint': '写入 llm-pi-ai 配置，作用于后续请求与压缩预算',
      'selectFailed': '切换模型失败：{message}',
      'reasoningTag': '推理',
      'modelsCount': '{count}',
      'team.title': '智能体团队协作',
      'team.on': '开启',
      'team.off': '关闭',
      'team.label': '开启智能体团队协作',
      'team.description': '通过共享任务板协调多个智能体的分工与进度，复杂任务表现更佳，token 开销也相应更高。',
      'team.back': '返回模型列表',
      'team.pending': '正在保存…',
      'team.failed': '无法确认智能体团队协作设置已保存，请重试：{message}',
      'team.defaultFailed': '本次会话已切换，无法确认新会话的默认值是否已保存',
      'team.confirmTitle': '确认关闭智能体团队协作？',
      'team.confirmDescription': '对话过程中关闭智能体团队协作，将停止共享任务工具和团队协调指令。',
      'team.confirmWarning': '关闭后可能影响缓存复用、增加后续 token 用量与开销，并影响当前任务的协作效果。',
      'team.cancel': '取消',
      'team.confirmDisable': '确认关闭',
    }
    const en = {
      'trigger.select': 'Select model',
      'trigger.loading': 'Loading…',
      'pickerAria': 'Model, reasoning effort, and context window',
      'search': 'Search models',
      'close': 'Close',
      'loading': 'Refreshing models…',
      'retry': 'Retry',
      'loadError': 'Model catalog failed to load: {message}',
      'providerError': '{name} failed to load: {message}',
      'noModels': 'No models available',
      'noMatch': 'No matching models',
      'detailHint': 'Pick a model to adjust its reasoning effort and context window here.',
      'effort': 'Effort',
      'effortDefault': 'Default',
      'effortNone': 'This model exposes no reasoning levels',
      'context': 'Context',
      'contextUnknown': 'Unknown',
      'contextDefault': 'Default',
      'contextPlaceholder': 'Custom',
      'apply': 'Apply',
      'applying': 'Applying…',
      'applied': 'Applied ✓',
      'saved': 'Context window updated to {value}',
      'reverted': 'Provider default context window restored',
      'failed': 'Operation failed: {message}',
      'contextInvalid': 'Enter a token count such as 131072, 128K, or 1M',
      'contextTooSmall': 'Context window must be at least 64K (65536 tokens)',
      'contextTooLarge': 'Context window cannot exceed 10M (10000000 tokens)',
      'contextLocked': 'This provider advertises its own capacity; it cannot be changed here.',
      'hint': 'Written to llm-pi-ai config; used by later requests and compaction',
      'selectFailed': 'Model switch failed: {message}',
      'reasoningTag': 'Reasoning',
      'modelsCount': '{count}',
      'team.title': 'Agent teamwork',
      'team.on': 'On',
      'team.off': 'Off',
      'team.label': 'Enable agent teamwork',
      'team.description': 'Coordinate work and progress across agents with a shared task board for better results on complex tasks, with correspondingly higher token costs.',
      'team.back': 'Back to models',
      'team.pending': 'Saving…',
      'team.failed': 'Could not confirm the agent teamwork setting was saved. Try again: {message}',
      'team.defaultFailed': 'Team mode changed for this session. Could not confirm the default was saved for new sessions.',
      'team.confirmTitle': 'Disable agent teamwork?',
      'team.confirmDescription': 'Disabling agent teamwork during a conversation stops the use of shared task tools and team coordination instructions.',
      'team.confirmWarning': 'Disabling it may affect cache reuse, increase subsequent token usage and costs, and affect collaboration on the current task.',
      'team.cancel': 'Cancel',
      'team.confirmDisable': 'Disable',
    }

    /* ------------------------------------------------------------------ *
     * Display formatting
     * ------------------------------------------------------------------ */
    const WORD_LABELS = {
      glm: 'GLM', hy: 'HY', hy4: 'HY4', mimo: 'MiMo', vl: 'VL', it: 'Instruct',
      ai: 'AI', x: 'X', v: 'V', m: 'M', pro: 'Pro', max: 'Max', plus: 'Plus',
      flash: 'Flash', turbo: 'Turbo', highspeed: 'High-Speed', mini: 'Mini',
      lite: 'Lite', air: 'Air', ultra: 'Ultra', thinking: 'Thinking', think: 'Think',
      reasoner: 'Reasoner', coder: 'Coder', vision: 'Vision', instruct: 'Instruct',
      chat: 'Chat', base: 'Base', standard: 'Standard', preview: 'Preview',
      latest: 'Latest', small: 'Small', large: 'Large', medium: 'Medium',
      nano: 'Nano', omni: 'Omni', audio: 'Audio', deep: 'Deep', seek: 'Seek',
    }
    const VENDOR_LABELS = {
      zhipu: '智谱', minimax: 'MiniMax', kimi: 'Kimi', moonshot: 'Kimi',
      qwen: '通义', deepseek: 'DeepSeek', mimo: 'MiMo', stepfun: '阶跃',
      baichuan: '百川', openai: 'OpenAI', anthropic: 'Anthropic', google: 'Google',
    }
    const PROVIDER_LABELS = {
      bailian: '阿里云百炼',
      'cc-switch-tencent-tokenhub': '腾讯云 TokenHub',
      'deepseek-account': 'DeepSeek 账户',
      deepseek: 'DeepSeek',
    }
    /** Rail captions stay short so a provider name never ellipsizes in the menu. */
    const PROVIDER_SHORT = {
      bailian: '阿里云百炼',
      'cc-switch-tencent-tokenhub': '腾讯云',
      'deepseek-account': 'DeepSeek',
      deepseek: 'DeepSeek',
    }
    const CTX_PRESETS = [131072, 262144, 524288, 1048576]
    // A context window below 64K makes DSH's compaction unable to reserve a
    // usable summary (minSummaryTokens is 16K and headroom eats the rest), so a
    // custom value smaller than this is rejected instead of being written.
    const MIN_CUSTOM_CTX = 65536
    const MAX_CUSTOM_CTX = 10000000
    /** Leading model-name tokens that identify the vendor behind a resold model. */
    const VENDOR_PREFIXES = [
      ['deepseek', 'DeepSeek'], ['moonshot', 'Kimi'], ['kimi', 'Kimi'],
      ['glm', '智谱'], ['zhipu', '智谱'], ['qwen', '通义'], ['tongyi', '通义'],
      ['minimax', 'MiniMax'], ['mimo', 'MiMo'], ['hunyuan', '混元'], ['hy', '混元'],
      ['doubao', '豆包'], ['ernie', '文心'], ['baichuan', '百川'], ['step', '阶跃'],
    ]
    /** Providers that are the vendor themselves need no vendor tag in their list. */
    const SELF_PROVIDER_VENDOR = { deepseek: 'DeepSeek', 'deepseek-account': 'DeepSeek' }

    function detectVendor(text) {
      const compact = String(text === undefined || text === null ? '' : text).toLowerCase().replace(/[^a-z0-9]/g, '')
      if (compact === '') return undefined
      for (const entry of VENDOR_PREFIXES) {
        if (compact.startsWith(entry[0])) return entry[1]
      }
      return undefined
    }

    function titleToken(token) {
      const lower = token.toLowerCase()
      if (Object.prototype.hasOwnProperty.call(WORD_LABELS, lower)) return WORD_LABELS[lower]
      if (/^\d/.test(token)) return token
      if (/^[a-z]\d/i.test(token)) return token.charAt(0).toUpperCase() + token.slice(1)
      return token.charAt(0).toUpperCase() + token.slice(1)
    }

    /** Split a catalog name into a main label and an optional vendor tag. */
    function displayNameOf(raw, providerId) {
      let name = String(raw === undefined || raw === null ? '' : raw).trim()
      let vendorLabel
      const slash = name.lastIndexOf('/')
      if (slash > 0 && slash < name.length - 1) {
        const vendor = name.slice(0, slash).trim()
        name = name.slice(slash + 1).trim()
        vendorLabel = VENDOR_LABELS[vendor.toLowerCase()] || titleToken(vendor)
      }
      // Models resold by a gateway usually carry the vendor as the first word
      // of their name; promote it to the tag so every row says where it is from.
      if (vendorLabel === undefined) vendorLabel = detectVendor(name)
      const selfVendor = providerId === undefined ? undefined : SELF_PROVIDER_VENDOR[providerId]
      if (selfVendor !== undefined && vendorLabel === selfVendor) vendorLabel = undefined
      const parts = []
      for (const chunk of name.split(/[\s_]+/).filter(Boolean)) {
        for (const part of chunk.split('-').filter(Boolean)) parts.push(part)
      }
      // Drop a leading word that merely repeats the vendor tag ("DeepSeek
      // V4.1" + tag DeepSeek would say it twice), including the hyphenated form.
      if (vendorLabel !== undefined && parts.length > 1) {
        const first = parts[0].toLowerCase().replace(/[^a-z0-9]/g, '')
        const vword = vendorLabel.toLowerCase().replace(/[^a-z0-9]/g, '')
        if (first === vword) parts.shift()
      }
      const out = []
      for (const part of parts) {
        const label = titleToken(part)
        const previous = out.length > 0 ? out[out.length - 1] : undefined
        if (previous !== undefined && /^\d+([.]\d+)*$/.test(part) && /^[A-Z]+$/.test(previous)) {
          out[out.length - 1] = `${previous}-${label}`
        } else {
          out.push(label)
        }
      }
      return { main: out.join(' ').trim() || name, vendor: vendorLabel }
    }

    function fmtTokens(value) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return ''
      // Context windows are powers of two in practice: show the exact KiB/MiB
      // reading (131072 -> 128K, 262144 -> 256K, 1048576 -> 1M) instead of a
      // decimal-rounded 131K/262K.
      if (value % 1048576 === 0) return `${value / 1048576}M`
      if (value % 1024 === 0) return `${value / 1024}K`
      if (value >= 1000000) {
        const millions = value / 1000000
        const text = Number.isInteger(millions) ? String(millions) : millions.toFixed(millions < 10 ? 1 : 0)
        return `${text.replace(/\.0$/, '')}M`
      }
      if (value >= 1000) return `${Math.round(value / 1000)}K`
      return String(value)
    }

    function parseTokens(text) {
      const raw = String(text === undefined || text === null ? '' : text).trim().toLowerCase().replace(/[\s,_]/g, '')
      const matched = /^(\d+(?:\.\d+)?)([km])?$/.exec(raw)
      if (!matched) return null
      const amount = Number(matched[1])
      if (!Number.isFinite(amount) || amount <= 0) return null
      const unit = matched[2]
      const tokens = unit === 'm' ? Math.round(amount * 1000000) : unit === 'k' ? Math.round(amount * 1000) : Math.round(amount)
      return Number.isInteger(tokens) && tokens > 0 ? tokens : null
    }

    function providerLabel(group) {
      const name = group && group.name !== undefined && group.name !== null ? String(group.name).trim() : ''
      if (name !== '' && name !== group.id) return name
      return PROVIDER_LABELS[group.id] || group.id
    }

    function providerShortLabel(group) {
      return PROVIDER_SHORT[group.id] || providerLabel(group)
    }

    function orderGroups(groups) {
      const rank = id => id === 'deepseek-account' ? 0 : id === 'deepseek' ? 1 : 2
      return groups.slice().sort((left, right) => rank(left.id) - rank(right.id))
    }

    function matchScore(name, query) {
      const target = String(name || '').toLowerCase()
      const needle = String(query || '').toLowerCase()
      if (needle === '') return 0
      if (target.startsWith(needle)) return 3
      if (target.indexOf(needle) >= 0) return 2
      let cursor = 0
      for (let index = 0; index < target.length && cursor < needle.length; index += 1) {
        if (target.charAt(index) === needle.charAt(cursor)) cursor += 1
      }
      return cursor === needle.length ? 1 : 0
    }

    /* ------------------------------------------------------------------ *
     * Settings / capacity helpers
     * ------------------------------------------------------------------ */
    function pickNamespace(namespaces, providerId) {
      let fallback
      for (const row of namespaces || []) {
        const value = row && row.value
        if (value === null || typeof value !== 'object' || Array.isArray(value)) continue
        const providers = value.providers
        if (providers === null || typeof providers !== 'object' || Array.isArray(providers)) continue
        if (providerId !== undefined && Object.prototype.hasOwnProperty.call(providers, providerId)) return row
        if (row.ns === 'llm-pi-ai') return row
        if (fallback === undefined) fallback = row
      }
      return fallback
    }

    function buildCapacityIndex(nsView) {
      const providers = (nsView && nsView.value && nsView.value.providers) || {}
      const index = { ns: nsView.ns, provider: {} }
      for (const providerId of Object.keys(providers)) {
        const profile = providers[providerId]
        if (profile === null || typeof profile !== 'object') continue
        const entries = {}
        const overrides = {}
        if (Array.isArray(profile.models)) {
          for (const model of profile.models) {
            if (model === null || typeof model !== 'object' || typeof model.id !== 'string') continue
            entries[model.id] = {
              contextWindow: typeof model.contextWindow === 'number' ? model.contextWindow : undefined,
              maxTokens: typeof model.maxTokens === 'number' ? model.maxTokens : undefined,
            }
          }
        }
        if (profile.modelOverrides !== null && typeof profile.modelOverrides === 'object') {
          for (const modelId of Object.keys(profile.modelOverrides)) {
            const override = profile.modelOverrides[modelId]
            if (override === null || typeof override !== 'object') continue
            overrides[modelId] = {
              contextWindow: typeof override.contextWindow === 'number' ? override.contextWindow : undefined,
              maxTokens: typeof override.maxTokens === 'number' ? override.maxTokens : undefined,
            }
          }
        }
        index.provider[providerId] = {
          defaultContextWindow: typeof profile.defaultContextWindow === 'number' ? profile.defaultContextWindow : undefined,
          defaultMaxTokens: typeof profile.defaultMaxTokens === 'number' ? profile.defaultMaxTokens : undefined,
          entries,
          overrides,
        }
      }
      return index
    }

    function capacityOf(index, providerId, modelId) {
      if (index === null || index === undefined || index.provider === undefined) return null
      const profile = index.provider[providerId]
      if (profile === undefined) return { available: false, editable: false }
      const entry = profile.entries[modelId]
      const override = profile.overrides[modelId]
      const entryWindow = entry && typeof entry.contextWindow === 'number' ? entry.contextWindow : undefined
      const overrideWindow = override && typeof override.contextWindow === 'number' ? override.contextWindow : undefined
      const explicit = entryWindow !== undefined ? entryWindow : overrideWindow !== undefined ? overrideWindow : null
      const fallback = profile.defaultContextWindow
      const value = explicit !== null ? explicit : (fallback !== undefined ? fallback : null)
      return {
        available: true,
        editable: true,
        explicit,
        value,
        defaultValue: fallback !== undefined ? fallback : null,
      }
    }

    /* ------------------------------------------------------------------ *
     * Styles
     * ------------------------------------------------------------------ */
    const CSS = `
.mpp-root{position:relative;display:flex;min-width:0}
.mpp-trigger{display:flex;align-items:center;gap:4px;min-width:0;max-width:360px;height:28px;padding:0 4px 0 8px;border:none;border-radius:var(--dsw-radius-sm);outline:none;background:transparent;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px;font-weight:400;cursor:pointer;font-family:inherit}
.mpp-trigger:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.mpp-trigger:focus-visible{box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.mpp-trigger:disabled{color:var(--dsw-alias-label-dimmed);cursor:default}
.mpp-triggerIcon{display:var(--dsh-composer-model-icon-display,none);flex:0 0 auto}
.mpp-teamIcon{display:var(--dsh-composer-model-text-display,contents);flex:0 0 auto;line-height:0}
.mpp-teamMode:not(:disabled) .mpp-teamIcon,.mpp-teamMode:not(:disabled) .mpp-triggerEffort,.mpp-teamMode:not(:disabled) .mpp-triggerIcon,.mpp-teamMode:not(:disabled) .mpp-chevron{color:var(--dsw-alias-button-info-fill)}
.mpp-triggerLabel{display:var(--dsh-composer-model-text-display,block);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;animation:mpp-label-in 180ms ease-out}
.mpp-triggerEffort{display:var(--dsh-composer-model-text-display,block);flex-shrink:1000;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-caption)}
.mpp-chevron{flex:0 0 auto;color:var(--dsw-alias-label-caption);transition:transform 120ms ease}
.mpp-chevronOpen{transform:rotate(180deg)}
.mpp-spin{display:inline-block;width:12px;height:12px;border-radius:50%;border:2px solid var(--dsw-alias-border-l1);border-top-color:var(--dsw-alias-label-secondary);animation:mpp-spin .8s linear infinite;flex:0 0 auto}
@keyframes mpp-spin{to{transform:rotate(360deg)}}
.mpp-fallback{padding:0 8px;font-size:12px;color:var(--dsw-alias-label-tertiary)}
.mpp-optionRow{display:flex;align-items:center;gap:6px;flex:0 0 auto;width:100%;box-sizing:border-box;min-height:30px;margin-top:3px;padding:4px 8px;border:none;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:13px;line-height:20px;text-align:left;cursor:pointer}
.mpp-optionRow:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.mpp-optionRow:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.mpp-optionRow:disabled{color:var(--dsw-alias-label-dimmed);cursor:default}
.mpp-optionLabel{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mpp-optionValue{flex:0 0 auto;font-size:13px;line-height:20px;color:var(--dsw-alias-label-tertiary)}
.mpp-optionChevron{flex:0 0 auto;color:var(--dsw-alias-label-tertiary)}

/* Menu material: 4px padding, lg radius, prominent elevation, no stroke —
   the same recipe the native dropdowns use. */
.mpp-panel{position:fixed;z-index:1100;box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;width:min(360px,calc(100vw - 24px));min-width:min(240px,calc(100vw - 24px));height:min(210px,calc(100dvh - 24px));padding:4px;border:0;border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-elevation-prominent);font-size:12px;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}
.mpp-panelTeam{height:auto;min-height:158px;padding:8px 8px 10px}
.mpp-teamPane{display:flex;flex-direction:column;gap:10px;min-width:0;outline:none;animation:mpp-body-in 150ms ease-out}
.mpp-teamNav{display:flex;align-items:center;gap:4px;min-height:24px}
.mpp-teamBack{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:22px;height:22px;padding:0;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.mpp-teamBack:hover{background:var(--dsw-alias-interactive-bg-hover)}
.mpp-teamBack:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.mpp-teamTitle{flex:1 1 auto;min-width:0;font-size:13px;line-height:20px;font-weight:600;color:var(--dsw-alias-label-primary)}
.mpp-teamRow{display:flex;align-items:center;justify-content:space-between;gap:12px}
.mpp-teamLabel{font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary)}
.mpp-teamSwitch{position:relative;flex:0 0 auto;width:34px;height:20px;padding:0;border:0;border-radius:999px;background:var(--dsw-alias-border-l3,var(--dsw-alias-interactive-bg-hover));cursor:pointer;transition:background-color 160ms ease}
.mpp-teamSwitchOn{background:var(--dsw-alias-state-business-primary)}
.mpp-teamSwitch:disabled{opacity:.5;cursor:default}
.mpp-teamKnob{position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.25);transition:transform 160ms ease}
.mpp-teamSwitchOn .mpp-teamKnob{transform:translateX(14px)}
.mpp-teamDesc{margin:0;font-size:12px;line-height:17px;color:var(--dsw-alias-label-tertiary)}
.mpp-teamWarn{margin:0;padding:8px 10px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-interactive-bg-hover-danger);font-size:12px;line-height:17px;color:var(--dsw-alias-label-secondary)}
.mpp-teamActions{display:flex;justify-content:flex-end;gap:6px}
.mpp-teamBtn{height:26px;padding:0 10px;border:1px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l1));border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:12px;line-height:18px;cursor:pointer}
.mpp-teamBtn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.mpp-teamBtn:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.mpp-teamBtn:disabled{opacity:.5;cursor:default}
.mpp-teamBtnDanger{border-color:transparent;background:var(--dsw-alias-interactive-bg-hover-danger);color:var(--dsw-alias-state-error-primary);font-weight:600}
.mpp-head{display:flex;align-items:center;flex:0 0 auto;padding:2px 2px 3px}
.mpp-search{flex:1 1 auto;min-width:0;height:26px;padding:0 7px;border:0;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:12px;line-height:18px;outline:none}
.mpp-search::placeholder{color:var(--dsw-alias-label-caption)}
.mpp-search:focus-visible{outline:none}
.mpp-body{display:flex;flex:1 1 auto;min-height:0;gap:2px}
.mpp-rail{flex:0 0 112px;display:flex;flex-direction:column;overflow-y:auto;margin-left:2px;padding-left:2px;border-left:1px solid var(--dsw-alias-border-l1)}
.mpp-railBtn{display:flex;align-items:center;gap:6px;width:100%;box-sizing:border-box;min-height:30px;padding:4px 8px;border:none;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-secondary);font-family:inherit;font-size:13px;line-height:20px;text-align:left;cursor:pointer}
.mpp-railBtn:hover{background:var(--dsw-alias-interactive-bg-hover)}
.mpp-railActive{color:var(--dsw-alias-label-primary);font-weight:600}
.mpp-railCurrent .mpp-railName{color:var(--dsw-alias-state-business-primary);font-weight:600}
.mpp-railName{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mpp-railCount{flex:0 0 auto;font-size:11px;line-height:15px;color:var(--dsw-alias-label-tertiary)}
.mpp-list{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;padding:0 4px 0 0;overflow-x:hidden;overflow-y:auto;animation:mpp-list-in 150ms cubic-bezier(.2,.7,.2,1)}
@keyframes mpp-list-in{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.mpp-animated{transition:top 170ms cubic-bezier(.2,.7,.2,1),left 170ms ease}
@media (prefers-reduced-motion:reduce){.mpp-list{animation:none}.mpp-animated{transition:none}.mpp-row,.mpp-nameText{transition:none}.mpp-check svg,.mpp-triggerLabel,.mpp-flyoutBody{animation:none}}
.mpp-listMsg{padding:6px 8px;font-size:11px;line-height:15px;color:var(--dsw-alias-label-tertiary)}
.mpp-groupCaption{padding:6px 8px;font-size:11px;line-height:15px;color:var(--dsw-alias-label-tertiary)}
.mpp-row{display:flex;align-items:center;gap:6px;width:100%;box-sizing:border-box;min-height:34px;padding:6px 8px;border:none;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:13px;line-height:20px;text-align:left;cursor:pointer;transition:background-color 160ms ease,color 160ms ease}
.mpp-row:hover{background:var(--dsw-alias-interactive-bg-hover)}
.mpp-rowActive{background:var(--dsw-alias-interactive-bg-hover)}
.mpp-rowCurrent,.mpp-rowCurrent:hover,.mpp-rowCurrent.mpp-rowActive{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,transparent)}
.mpp-rowCurrent .mpp-nameText{font-weight:600;color:var(--dsw-alias-state-business-primary)}
.mpp-rowCurrent .mpp-vendor{color:var(--dsw-alias-label-secondary)}
.mpp-rowCurrent .mpp-check{color:var(--dsw-alias-state-business-primary)}
.mpp-row:disabled{cursor:default}
.mpp-rowName{display:flex;align-items:baseline;gap:6px;flex:1 1 auto;min-width:0;overflow:hidden}
.mpp-nameText{transition:color 160ms ease;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mpp-vendor{flex:0 0 auto;font-size:11px;line-height:15px;font-weight:400;color:var(--dsw-alias-label-tertiary)}
.mpp-meta{flex:0 0 auto;font-size:11px;line-height:15px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}
.mpp-check{flex:0 0 auto;display:grid;place-items:center;width:14px;height:14px;color:var(--dsw-alias-label-primary)}
.mpp-check svg{animation:mpp-check-in 220ms cubic-bezier(.2,.7,.2,1)}
@keyframes mpp-check-in{from{opacity:0;transform:scale(.5)}to{opacity:1;transform:scale(1)}}
.mpp-err{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin:2px 0;padding:6px 8px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-interactive-bg-hover-danger);color:var(--dsw-alias-state-error-primary);font-size:11px;line-height:16px}
.mpp-retry{flex:0 0 auto;padding:0;border:none;background:transparent;color:inherit;font:inherit;font-weight:700;cursor:pointer}
.mpp-flyout{position:fixed;z-index:1101;width:300px;box-sizing:border-box;display:flex;flex-direction:column;gap:4px;padding:8px 8px 8px;border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-1);box-shadow:var(--dsw-elevation-prominent);color:var(--dsw-alias-label-primary);font-size:12px;transform-origin:right center;animation:mpp-flyout-in 170ms cubic-bezier(.2,.7,.2,1) both}
@keyframes mpp-flyout-out{from{opacity:1;transform:translateX(0) scale(1)}to{opacity:0;transform:translateX(10px) scale(.97)}}
.mpp-flyoutLeaving{animation:mpp-flyout-out 160ms ease both;pointer-events:none}
@keyframes mpp-flyout-in{from{opacity:0;transform:translateX(10px) scale(.97)}to{opacity:1;transform:translateX(0) scale(1)}}
@media (prefers-reduced-motion:reduce){.mpp-flyout,.mpp-flyoutLeaving{animation:none}}
.mpp-flyoutBody{display:flex;flex-direction:column;gap:4px;animation:mpp-body-in 150ms ease-out}
@keyframes mpp-label-in{from{opacity:0;transform:translateY(2px)}to{opacity:1;transform:none}}
@keyframes mpp-body-in{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}
.mpp-metaOk{color:var(--dsw-alias-state-success-primary);font-weight:600}
.mpp-detailHint{padding:2px 4px 4px;font-size:11px;line-height:15px;color:var(--dsw-alias-label-tertiary)}
.mpp-detailHead{display:flex;align-items:baseline;gap:6px;min-height:20px;padding:0 4px;box-sizing:border-box}
.mpp-detailName{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;line-height:20px;font-weight:700;color:var(--dsw-alias-label-primary)}
.mpp-field{display:flex;align-items:flex-start;gap:8px;min-height:28px;padding:0 4px}
.mpp-fieldLabel{flex:0 0 56px;white-space:nowrap;padding-top:6px;font-size:11px;line-height:15px;color:var(--dsw-alias-label-tertiary)}
.mpp-chips{display:flex;flex-wrap:wrap;align-items:center;gap:6px 4px;flex:1 1 auto;min-width:0}
.mpp-seg{display:inline-flex;align-items:center;gap:2px;padding:2px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-interactive-bg-hover)}
.mpp-segBtn{height:22px;padding:0 6px;border:.5px solid transparent;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font-family:inherit;font-size:12px;line-height:18px;cursor:pointer;white-space:nowrap}
.mpp-segBtn:hover:not(:disabled){color:var(--dsw-alias-label-primary)}
.mpp-segBtnOn{background:var(--dsw-alias-bg-layer-3);border-color:var(--dsw-alias-border-l3);color:var(--dsw-alias-label-primary);font-weight:600}
.mpp-segBtn:disabled{color:var(--dsw-alias-label-dimmed);cursor:default}
.mpp-input{flex:0 0 52px;width:52px;min-width:0;max-width:52px;box-sizing:border-box;height:24px;padding:0 6px;border:.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:inherit;font-size:12px;line-height:18px;outline:none}
.mpp-input::placeholder{color:var(--dsw-alias-label-caption)}
.mpp-input:focus{border-color:var(--dsw-alias-state-business-primary)}
.mpp-input:disabled{color:var(--dsw-alias-label-dimmed);cursor:default}
.mpp-muted{font-size:11px;line-height:15px;color:var(--dsw-alias-label-tertiary)}
.mpp-notice{position:absolute;left:50%;bottom:8px;z-index:5;max-width:calc(100% - 24px);transform:translateX(-50%);padding:4px 10px;border-radius:999px;font-size:11px;line-height:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;box-shadow:var(--dsw-elevation-prominent);background:var(--dsw-alias-bg-layer-3);animation:mpp-toast 4200ms ease both}
.mpp-noticeOk{color:var(--dsw-alias-state-success-primary)}
.mpp-noticeErr{color:var(--dsw-alias-state-error-primary)}
@keyframes mpp-toast{0%{opacity:0;transform:translate(-50%,6px)}8%{opacity:1;transform:translate(-50%,0)}88%{opacity:1;transform:translate(-50%,0)}100%{opacity:0;transform:translate(-50%,4px)}}
`

    /* ------------------------------------------------------------------ *
     * Icons
     * ------------------------------------------------------------------ */
    function IconModels(props) {
      return h('svg', {
        className: props.className, width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none',
        'aria-hidden': true, focusable: false,
      },
        h('path', { d: 'M8 2.2 13.6 5 8 7.8 2.4 5 8 2.2Z', stroke: 'currentColor', strokeWidth: 1.2, strokeLinejoin: 'round' }),
        h('path', { d: 'M2.4 8 8 10.8 13.6 8', stroke: 'currentColor', strokeWidth: 1.2, strokeLinejoin: 'round' }),
        h('path', { d: 'M2.4 11 8 13.8 13.6 11', stroke: 'currentColor', strokeWidth: 1.2, strokeLinejoin: 'round' }),
      )
    }
    function IconChevron(props) {
      return h('svg', {
        className: props.className, width: 12, height: 12, viewBox: '0 0 12 12', fill: 'none',
        'aria-hidden': true, focusable: false,
      }, h('path', { d: 'M3 4.5 6 7.5 9 4.5', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }
    function IconCheck(props) {
      return h('svg', {
        width: 14, height: 14, viewBox: '0 0 14 14', fill: 'none', 'aria-hidden': true, focusable: false,
      }, h('path', { d: 'M2.6 7.3 5.6 10.2 11.4 4.1', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }
    function IconChevronRight(props) {
      return h('svg', {
        className: props.className, width: 12, height: 12, viewBox: '0 0 12 12', fill: 'none',
        'aria-hidden': true, focusable: false,
      }, h('path', { d: 'M4.5 3 7.5 6 4.5 9', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }
    function IconChevronLeft(props) {
      return h('svg', {
        className: props.className, width: 12, height: 12, viewBox: '0 0 12 12', fill: 'none',
        'aria-hidden': true, focusable: false,
      }, h('path', { d: 'M7.5 3 4.5 6 7.5 9', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }
    /** Agent teamwork glyph, matching the product icon `agents-outline` from the DSH theme artwork. */
    function IconAgents(props) {
      const size = props.size === undefined ? 14 : props.size
      return h('svg', {
        className: props.className, width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        strokeWidth: 1, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false,
      },
        h('rect', { x: 2.6, y: 3.35, width: 7.6, height: 5.4, rx: 1.8, stroke: 'currentColor', vectorEffect: 'non-scaling-stroke' }),
        h('path', { d: 'M6.4 3.35V1.85', stroke: 'currentColor', vectorEffect: 'non-scaling-stroke' }),
        h('circle', { cx: 5.05, cy: 6.05, r: 0.65, fill: 'currentColor' }),
        h('circle', { cx: 7.75, cy: 6.05, r: 0.65, fill: 'currentColor' }),
        h('path', { d: 'M2.15 13.85C2.15 11.45 4 10.45 6.4 10.45C8.8 10.45 10.65 11.45 10.65 13.85', stroke: 'currentColor', vectorEffect: 'non-scaling-stroke' }),
        h('path', { d: 'M11.95 4.45H12.15C12.9 4.45 13.4 4.95 13.4 5.7V7.5C13.4 8.25 12.9 8.75 12.15 8.75H11.95', stroke: 'currentColor', vectorEffect: 'non-scaling-stroke' }),
        h('path', { d: 'M11.9 10.95C13.05 11.3 13.8 12.2 13.85 13.85', stroke: 'currentColor', vectorEffect: 'non-scaling-stroke' }),
      )
    }

    /* ------------------------------------------------------------------ *
     * Picker
     * ------------------------------------------------------------------ */
    function Picker(props) {
      const t = props.t
      const locked = props.locked
      const available = props.available
      const directory = props.directory
      const load = props.load
      const select = props.select
      const capacity = props.capacity
      const team = props.team
      const useProjection = props.useProjection
      const useSession = props.useSession
      const useSessions = props.useSessions

      const state = useSyncExternalStore(
        useCallback(listener => directory.subscribe(listener), [directory]),
        useCallback(() => directory.getSnapshot(), [directory]),
      )

      // Agent teamwork (DSH 0.4.0) lives beside the model entry in the shipped
      // root menu. The shadow seat cannot render the shipped child slots (their
      // declarations belong to the original occupant), so it reads the same
      // session projections and calls the same remote verb to keep the row and
      // its settings pane available here.
      const teamMode = typeof useProjection === 'function' ? useProjection('agentTeam') : undefined
      const modelSelection = typeof useProjection === 'function' ? useProjection('modelSelection') : undefined
      const addressedChild = typeof useSession === 'function' ? useSession(snapshot => snapshot.subagent !== null) : false
      const listedChild = typeof useSessions === 'function'
        ? useSessions(sessionsState => sessionsState.byId[props.sessionId]?.origin === 'subagent')
        : false
      const teamVisible = teamMode !== undefined && teamMode !== null && !addressedChild && !listedChild && props.sessionId !== undefined
      const teamEnabled = teamVisible && teamMode.enabled === true

      const [open, setOpen] = useState(false)
      const [query, setQuery] = useState('')
      const [railId, setRailId] = useState(null)
      const [highlight, setHighlight] = useState(-1)
      const [view, setView] = useState('picker')
      const [teamConfirm, setTeamConfirm] = useState(false)
      const [teamPending, setTeamPending] = useState(false)
      // Index driving the flyout; equals `highlight` for keyboard navigation
      // and follows a mouse hover after the 200ms dwell delay.
      const [flyIndex, setFlyIndex] = useState(-1)
      const [caps, setCaps] = useState(null)
      const [capError, setCapError] = useState(null)
      const [draft, setDraft] = useState('')
      const [draftDirty, setDraftDirty] = useState(false)
      const [applying, setApplying] = useState(false)
      const [notice, setNotice] = useState(null)
      // Timestamp of the last successful context write; the Apply button turns
      // into a green check for a moment instead of showing a floating toast
      // that would cover the chips underneath.
      const [applyFlash, setApplyFlash] = useState(0)

      const rootRef = useRef(null)
      const triggerRef = useRef(null)
      const panelRef = useRef(null)
      const searchRef = useRef(null)
      const rowRefs = useRef([])
      const noticeSeq = useRef(0)
      const highlightRef = useRef(0)
      const visibleRef = useRef({ flat: [] })
      const teamRef = useRef(null)

      const groups = useMemo(() => orderGroups(state.groups || []), [state.groups])

      const status = state.status
      const busy = status === 'selecting' || state.pending !== null
      const current = state.current

      const currentGroup = current === null ? undefined : groups.find(group => group.id === current.provider)
      const currentModel = currentGroup === undefined || current === null
        ? undefined
        : currentGroup.models.find(model => model.id === current.model)
      const currentProviderName = currentGroup === undefined ? undefined : providerLabel(currentGroup)
      const currentDisplay = currentModel === undefined ? undefined : displayNameOf(currentModel.name, current === null ? undefined : current.provider)
      /** "Vendor Model" for titles: the tag is stripped from the list only when it
       *  equals the leading word, so a bare label would lose the vendor. */
      const labelText = display => display === undefined
        ? undefined
        : (display.vendor !== undefined ? `${display.vendor} ${display.main}` : display.main)
      const currentCap = currentGroup === undefined || currentModel === undefined
        ? null
        : capacityOf(caps, currentGroup.id, currentModel.id)

      const reasoning = currentModel === undefined ? undefined : currentModel.reasoning
      const effortId = current === null
        ? undefined
        : current.reasoningEffort !== undefined
          ? current.reasoningEffort
          : reasoning !== undefined ? reasoning.defaultEffort : undefined

      const activeProviderId = railId !== null ? railId : (currentGroup !== undefined ? currentGroup.id : (groups[0] !== undefined ? groups[0].id : null))

      const trimmed = query.trim()
      const searching = trimmed !== ''
      const visible = useMemo(() => {
        if (searching) {
          const sections = []
          for (const group of groups) {
            const scored = group.models
              .map(model => ({ model, score: Math.max(matchScore(model.name, trimmed), matchScore(model.id, trimmed)) }))
              .filter(row => row.score > 0)
              .sort((left, right) => right.score - left.score)
            if (scored.length > 0) sections.push({ group, models: scored.map(row => row.model) })
          }
          return { sections, flat: sections.reduce((all, section) => all.concat(section.models.map(model => ({ group: section.group, model }))), []) }
        }
        const group = groups.find(candidate => candidate.id === activeProviderId)
        if (group === undefined) return { sections: [], flat: [] }
        return { sections: [{ group, models: group.models }], flat: group.models.map(model => ({ group, model })) }
      }, [groups, searching, trimmed, activeProviderId])

      visibleRef.current = visible
      highlightRef.current = highlight

      // The hovered (or keyboard-highlighted) row drives the flyout: the card
      // that shows this model's reasoning-effort and context-window controls.
      const hovered = flyIndex >= 0 && flyIndex < visible.flat.length ? visible.flat[flyIndex] : undefined
      // Flyout target: follows the hovered row and survives a moment after the
      // pointer leaves so the exit animation can play before it unmounts.
      const [flyTarget, setFlyTarget] = useState(undefined)
      useEffect(() => {
        if (hovered !== undefined) { setFlyTarget(hovered); return undefined }
        if (flyTarget === undefined) return undefined
        const timer = setTimeout(() => setFlyTarget(undefined), 170)
        return () => { clearTimeout(timer) }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [hovered, flyTarget])
      const flyVisible = hovered !== undefined
      const hoverGroup = flyTarget === undefined ? undefined : flyTarget.group
      const hoverModel = flyTarget === undefined ? undefined : flyTarget.model
      const hoverKey = flyTarget === undefined ? '' : `${hoverGroup.id}/${hoverModel.id}`
      const hoverIsCurrent = flyTarget !== undefined && current !== null && current.provider === hoverGroup.id && current.model === hoverModel.id
      const hoverCap = hoverGroup === undefined || hoverModel === undefined ? null : capacityOf(caps, hoverGroup.id, hoverModel.id)
      const hoverReasoning = hoverModel === undefined ? undefined : hoverModel.reasoning
      const hoverEffortId = hoverIsCurrent
        ? effortId
        : (hoverReasoning !== undefined ? hoverReasoning.defaultEffort : undefined)

      const flyRef = useRef(null)
      const leaveTimer = useRef(null)
      const hoverTimer = useRef(null)
      const pendingHover = useRef(-1)
      const cancelHover = () => {
        if (hoverTimer.current !== null) {
          clearTimeout(hoverTimer.current)
          hoverTimer.current = null
        }
        pendingHover.current = -1
      }
      const cancelLeave = () => {
        if (leaveTimer.current !== null) {
          clearTimeout(leaveTimer.current)
          leaveTimer.current = null
        }
      }
      const scheduleLeave = () => {
        cancelLeave()
        cancelHover()
        leaveTimer.current = setTimeout(() => {
          leaveTimer.current = null
          setHighlight(-1)
          setFlyIndex(-1)
        }, 160)
      }
      // The grey row highlight follows the pointer immediately (so only one row
      // is ever highlighted); only the flyout opening waits ~200ms, so sweeping
      // across the list does not flash cards.
      const hoverEnter = index => {
        if (index === highlight) return
        cancelLeave()
        setHighlight(index)
        if (hoverTimer.current !== null) clearTimeout(hoverTimer.current)
        pendingHover.current = index
        hoverTimer.current = setTimeout(() => {
          hoverTimer.current = null
          pendingHover.current = -1
          setFlyIndex(index)
        }, 200)
      }
      useEffect(() => () => {
        if (leaveTimer.current !== null) clearTimeout(leaveTimer.current)
        if (hoverTimer.current !== null) clearTimeout(hoverTimer.current)
      }, [])

      const showNotice = useCallback((kind, text) => {
        noticeSeq.current += 1
        setNotice({ id: noticeSeq.current, kind, text })
      }, [])

      useEffect(() => {
        if (applyFlash === 0) return undefined
        const timer = setTimeout(() => setApplyFlash(0), 1700)
        return () => { clearTimeout(timer) }
      }, [applyFlash])

      useEffect(() => {
        if (notice === null) return undefined
        const id = notice.id
        const timer = setTimeout(() => {
          setNotice(prev => (prev !== null && prev.id === id ? null : prev))
        }, 4200)
        return () => { clearTimeout(timer) }
      }, [notice])

      // The inject face is rebuilt on every slot render; keep the callbacks it
      // carries in refs so the open effect depends on `open` alone and a
      // directory refresh cannot drive an open/load/render loop.
      const loadRef = useRef(load)
      loadRef.current = load
      const capacityRef = useRef(capacity)
      capacityRef.current = capacity

      const refreshCapacity = useCallback(() => {
        const reader = capacityRef.current
        if (reader === undefined || reader === null || typeof reader.read !== 'function') {
          setCapError('capacity reader unavailable')
          return
        }
        Promise.resolve()
          .then(() => reader.read())
          .then(index => {
            setCaps(index)
            setCapError(null)
          })
          .catch(error => {
            setCaps(null)
            setCapError(error && error.message !== undefined ? error.message : String(error))
          })
      }, [])

      useEffect(() => {
        if (!open) return
        const refresh = loadRef.current
        if (typeof refresh === 'function') refresh()
        refreshCapacity()
      }, [open, refreshCapacity])

      useEffect(() => {
        if (!open) return undefined
        const onDown = event => {
          const target = event.target
          if (panelRef.current !== null && panelRef.current.contains(target)) return
          if (flyRef.current !== null && flyRef.current.contains(target)) return
          if (rootRef.current !== null && rootRef.current.contains(target)) return
          setOpen(false)
        }
        const onKey = event => {
          if (event.key !== 'Escape') return
          const target = event.target
          if (panelRef.current !== null && panelRef.current.contains(target)) return
          setOpen(false)
          const trigger = triggerRef.current
          if (trigger !== null) trigger.focus()
        }
        document.addEventListener('mousedown', onDown, true)
        document.addEventListener('keydown', onKey, true)
        return () => {
          document.removeEventListener('mousedown', onDown, true)
          document.removeEventListener('keydown', onKey, true)
        }
      }, [open])

      useEffect(() => {
        if (!open) return
        const node = view === 'team' ? teamRef.current : searchRef.current
        if (node !== null && node !== undefined) node.focus()
      }, [open, view])

      useEffect(() => {
        if (view === 'team' && !teamVisible) {
          setView('picker')
          setTeamConfirm(false)
        }
      }, [teamVisible, view])

      // Placement is measured, not anchored: the card is portaled to the body, so
      // its fixed coordinates come from the trigger's viewport rect, clamped to
      // the window. CSS anchor positioning landed the card off-screen inside the
      // docked composer, so `left`/`top` are set in pixels from real geometry.
      const [panelBox, setPanelBox] = useState(null)
      // Placement transitions are switched on only after the first placement,
      // so opening the menu still appears instantly, while a later height change
      // (switching to a provider with many more models) slides smoothly instead
      // of jumping.
      const [panelSettled, setPanelSettled] = useState(false)

      useEffect(() => {
        if (!open || panelBox === null || panelSettled) return
        const frame = requestAnimationFrame(() => setPanelSettled(true))
        return () => cancelAnimationFrame(frame)
      }, [open, panelBox, panelSettled])

      useLayoutEffect(() => {
        if (!open) return
        const place = () => {
          const trigger = triggerRef.current
          const panel = panelRef.current
          if (trigger === null || panel === null) return
          const rect = trigger.getBoundingClientRect()
          const width = panel.offsetWidth
          const height = panel.offsetHeight
          if (width <= 0 || height <= 0) return
          const vw = window.innerWidth
          const vh = window.innerHeight
          const gap = 6
          const edge = 8
          // Right-aligned with the trigger: the card's right edge follows the
          // button's right edge, then clamps to the window.
          const left = Math.max(edge, Math.min(rect.right - width, vw - width - edge))
          let top = rect.top - height - gap
          if (top < edge) top = Math.min(rect.bottom + gap, vh - height - edge)
          if (top < edge) top = edge
          setPanelBox(prev => (prev !== null && prev.left === left && prev.top === top ? prev : { left, top }))
        }
        place()
        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : null
        if (observer !== null && panelRef.current !== null) observer.observe(panelRef.current)
        window.addEventListener('resize', place)
        window.addEventListener('scroll', place, true)
        return () => {
          if (observer !== null) observer.disconnect()
          window.removeEventListener('resize', place)
          window.removeEventListener('scroll', place, true)
        }
      }, [open])

      useEffect(() => {
        if (!open) {
          setPanelBox(null)
          setPanelSettled(false)
          setView('picker')
          setTeamConfirm(false)
          return
        }
        // No row starts highlighted: the current model is marked by its check,
        // and the hover/keyboard highlight appears only on interaction, like a
        // native menu.
        setHighlight(-1)
        setFlyIndex(-1)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [open])

      useLayoutEffect(() => {
        if (!open) return
        // Keyboard/hover highlight wins while interacting; otherwise (right
        // after opening) bring the currently selected model into view, so the
        // menu reopens at the provider and scroll position of the last choice.
        let index = highlight
        if (index < 0) {
          index = visible.flat.findIndex(row => current !== null && row.group.id === current.provider && row.model.id === current.model)
        }
        const node = index >= 0 ? rowRefs.current[index] : undefined
        if (node !== undefined && node !== null && typeof node.scrollIntoView === 'function') {
          node.scrollIntoView({ block: 'nearest' })
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [open, highlight, visible, current === null ? '' : `${current.provider}/${current.model}`])

      useEffect(() => {
        // A different hovered model (or closing/reopening) starts a clean
        // draft; nothing is written until the Apply button confirms it.
        if (!open) return
        setDraft('')
        setDraftDirty(false)
        setApplyFlash(0)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [open, hoverKey])

      if (!available) return null

      const openMenu = () => {
        if (locked) return
        setQuery('')
        // Reopen on the provider that owns the selected model (not on whatever
        // rail tab was last browsed without selecting).
        setRailId(null)
        setHighlight(-1)
        setFlyIndex(-1)
        setDraftDirty(false)
        setNotice(null)
        setApplyFlash(0)
        setView('picker')
        setTeamConfirm(false)
        setOpen(true)
      }

      const closeMenu = (refocus) => {
        setOpen(false)
        setQuery('')
        setView('picker')
        setTeamConfirm(false)
        if (refocus === true) {
          const trigger = triggerRef.current
          if (trigger !== null) trigger.focus()
        }
      }

      const submit = selection => {
        if (typeof select !== 'function') return
        Promise.resolve()
          .then(() => select(selection))
          .then(result => {
            if (result !== undefined && result !== null && result.ok === false) {
              const error = result.error
              showNotice('err', t('selectFailed', { message: (error && (error.message || error.code)) || 'rejected' }))
            }
          })
          .catch(error => {
            showNotice('err', t('selectFailed', { message: error && error.message !== undefined ? error.message : String(error) }))
          })
      }

      const chooseModel = (group, model) => {
        if (busy) return
        if (current !== null && current.provider === group.id && current.model === model.id) return
        submit({ provider: group.id, model: model.id })
      }

      const chooseEffortFor = (group, model, isCurrent, effort) => {
        if (busy) return
        if (isCurrent) {
          if ((effortId === undefined && effort === undefined) || effortId === effort) return
          const selection = { provider: current.provider, model: current.model }
          if (effort !== undefined) selection.reasoningEffort = effort
          submit(selection)
          return
        }
        // Picking an effort for another model selects that model with it.
        const selection = { provider: group.id, model: model.id }
        if (effort !== undefined) selection.reasoningEffort = effort
        submit(selection)
      }

      const applyContext = (providerId, modelId, tokens) => {
        if (applying) return
        if (tokens === undefined) return
        // Guard every path (preset chips, Enter in the custom field, restore):
        // a window below the floor makes DSH's automatic compaction invalid.
        if (tokens !== null) {
          if (!Number.isInteger(tokens) || tokens < MIN_CUSTOM_CTX) {
            showNotice('err', t('contextTooSmall'))
            return
          }
          if (tokens > MAX_CUSTOM_CTX) {
            showNotice('err', t('contextTooLarge'))
            return
          }
        }
        if (capacity === undefined || capacity === null || typeof capacity.write !== 'function') {
          showNotice('err', t('failed', { message: 'settings writer unavailable' }))
          return
        }
        setApplying(true)
        Promise.resolve()
          .then(() => capacity.write(providerId, modelId, tokens))
          .then(result => {
            setApplying(false)
            if (result === undefined || result === null || result.ok !== true) {
              showNotice('err', t('failed', { message: (result && result.message) || 'write refused' }))
              return
            }
            setDraftDirty(false)
            setDraft('')
            // Success is flashed on the flyout header (green context value with
            // a check) for a moment; no button and no overlay needed.
            setApplyFlash(Date.now())
            setNotice(null)
            refreshCapacity()
          })
          .catch(error => {
            setApplying(false)
            showNotice('err', t('failed', { message: error && error.message !== undefined ? error.message : String(error) }))
          })
      }

      const applyTeamMode = (enabled, onSuccess) => {
        if (teamPending) return
        if (team === undefined || team === null || typeof team.setEnabled !== 'function') {
          showNotice('err', t('team.failed', { message: 'agent teamwork service unavailable' }))
          return
        }
        setTeamPending(true)
        Promise.resolve()
          .then(() => team.setEnabled(enabled))
          .then(warning => {
            setTeamPending(false)
            if (warning !== undefined && warning !== null && warning !== '') {
              showNotice('err', warning)
              return
            }
            if (typeof onSuccess === 'function') onSuccess()
          }, error => {
            setTeamPending(false)
            showNotice('err', t('team.failed', { message: error && error.message !== undefined ? error.message : String(error) }))
          })
      }

      const requestTeamMode = enabled => {
        if (teamPending) return
        // Match the shipped Agent Teams pane: turning the mode off after a
        // model was already used in this session asks for confirmation first.
        // When the projection has not arrived yet, ask instead of risking a
        // silent disable of a session that already has model history.
        if (!enabled && (modelSelection === undefined || modelSelection === null || modelSelection.lastUsed !== null)) {
          setTeamConfirm(true)
          return
        }
        applyTeamMode(enabled)
      }

      const moveHighlight = offset => {
        const length = visibleRef.current.flat.length
        if (length === 0) return
        const prev = highlightRef.current
        const next = prev < 0 ? (offset > 0 ? 0 : length - 1) : ((prev + offset) % length + length) % length
        setHighlight(next)
        setFlyIndex(next)
      }

      const onPanelKeyDown = event => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          if (view === 'team') {
            if (teamConfirm) {
              setTeamConfirm(false)
              const node = teamRef.current
              if (node !== null && node !== undefined) node.focus()
            } else {
              setView('picker')
            }
            return
          }
          closeMenu(true)
          return
        }
        if (view === 'team') return
        const inputRole = event.target instanceof HTMLInputElement ? event.target.getAttribute('data-mpp-input') : null
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          if (inputRole === 'context') return
          event.preventDefault()
          moveHighlight(event.key === 'ArrowDown' ? 1 : -1)
          return
        }
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
          if (inputRole === 'search') {
            event.preventDefault()
            const row = visibleRef.current.flat[highlightRef.current]
            if (row !== undefined && highlightRef.current >= 0) chooseModel(row.group, row.model)
          } else if (inputRole === 'context') {
            event.preventDefault()
            // The custom field commits on Enter (no Apply button any more).
            const tokens = parseTokens(draft)
            if (tokens === null) {
              showNotice('err', t('contextInvalid'))
              return
            }
            if (hoverGroup !== undefined && hoverModel !== undefined && !applying) {
              applyContext(hoverGroup.id, hoverModel.id, tokens)
            }
          }
        }
      }

      const effortNameOf = level => {
        // Level names come from the provider catalog verbatim (pi-ai reports
        // them capitalised: Off / Minimal / Low / Medium / High), matching the
        // shipped picker instead of translating them into the UI language.
        const name = level.name
        if (name !== undefined && name !== null && String(name) !== '') return String(name)
        return String(level.id)
      }

      const renderModelLabel = (group, model, selected) => {
        const display = displayNameOf(model.name, group.id)
        let badge
        if (model.badge !== undefined && model.badge !== null) {
          const rawBadge = model.badge.text
          if (typeof rawBadge === 'string') badge = rawBadge
          else if (rawBadge !== undefined && rawBadge !== null && typeof props.resolveText === 'function') {
            try { badge = props.resolveText(rawBadge) } catch (error) { badge = undefined }
          }
        }
        return h('span', { className: 'mpp-nameText', 'data-provider-id': group.id, 'data-model-id': model.id, title: model.name },
          display.main,
          display.vendor !== undefined ? h('span', { className: 'mpp-vendor', style: { marginLeft: 6 } }, display.vendor) : null,
          badge !== undefined ? h('span', { className: 'mpp-vendor', style: { marginLeft: 4 } }, badge) : null,
        )
      }

      /* ---------------- trigger ---------------- */

      const effortText = reasoning === undefined
        ? undefined
        : effortId === undefined
          ? t('effortDefault')
          : (() => {
            const level = reasoning.efforts.find(candidate => candidate.id === effortId)
            return level === undefined ? String(effortId) : effortNameOf(level)
          })()

      const triggerCtx = currentCap !== null && currentCap !== undefined && currentCap.value !== null && currentCap.value !== undefined ? fmtTokens(currentCap.value) : null
      const triggerTitle = currentModel === undefined
        ? t('trigger.select')
        : [currentProviderName, labelText(currentDisplay) || currentModel.name, effortText, triggerCtx]
          .filter(part => part !== undefined && part !== null && part !== '').join(' · ')
      const finalTriggerTitle = teamEnabled ? `${triggerTitle} · ${t('team.title')}` : triggerTitle

      const trigger = h('button', {
        ref: triggerRef,
        type: 'button',
        className: `mpp-trigger${teamEnabled ? ' mpp-teamMode' : ''}`,
        disabled: locked,
        title: finalTriggerTitle,
        'aria-label': finalTriggerTitle,
        'aria-haspopup': 'dialog',
        'aria-expanded': open,
        onClick: () => { if (open) closeMenu(false); else openMenu() },
      },
        teamEnabled
          ? h(IconAgents, { className: 'mpp-triggerIcon', size: 16 })
          : h(IconModels, { className: 'mpp-triggerIcon' }),
        h('span', { key: current === null ? 'none' : `${current.provider}/${current.model}`, className: 'mpp-triggerLabel' },
          currentGroup !== undefined && currentModel !== undefined
            ? renderModelLabel(currentGroup, currentModel, true)
            : (status === 'loading' ? t('trigger.loading') : t('trigger.select'))),
        teamEnabled ? h('span', { className: 'mpp-teamIcon', 'aria-hidden': true }, h(IconAgents, { size: 14 })) : null,
        effortText !== undefined ? h('span', { className: 'mpp-triggerEffort' }, effortText) : null,
        h(IconChevron, { className: `mpp-chevron${open ? ' mpp-chevronOpen' : ''}` }),
      )

      if (!open) {
        return h('div', { ref: rootRef, className: 'mpp-root' },
          h('style', null, CSS),
          trigger,
        )
      }

      /* ---------------- panel ---------------- */

      const rows = []
      if (status === 'loading' && visible.flat.length === 0) {
        rows.push(h('div', { className: 'mpp-listMsg', key: 'loading' }, h('span', { className: 'mpp-spin' }), t('loading')))
      }
      if (state.error !== null && state.error !== undefined) {
        rows.push(h('div', { className: 'mpp-err', key: 'error' },
          h('span', null, t('loadError', { message: state.error })),
          h('button', { type: 'button', className: 'mpp-retry', onClick: () => { if (typeof load === 'function') load(); refreshCapacity() } }, t('retry')),
        ))
      }
      for (const failure of state.failures || []) {
        rows.push(h('div', { className: 'mpp-err', key: `failure-${failure.id}` },
          h('span', null, t('providerError', { name: failure.name || failure.id, message: failure.message }))))
      }
      let flatIndex = -1
      for (const section of visible.sections) {
        if (searching) rows.push(h('div', { className: 'mpp-groupCaption', key: `caption-${section.group.id}` }, providerLabel(section.group)))
        for (const model of section.models) {
          flatIndex += 1
          const index = flatIndex
          const selected = current !== null && current.provider === section.group.id && current.model === model.id
          const cap = capacityOf(caps, section.group.id, model.id)
          const pendingRow = state.pending !== null && state.pending.provider === section.group.id && state.pending.model === model.id
          rows.push(h('button', {
            key: `${section.group.id}/${model.id}`,
            ref: node => { rowRefs.current[index] = node },
            type: 'button',
            role: 'menuitemradio',
            'aria-checked': selected,
            className: `mpp-row${index === highlight ? ' mpp-rowActive' : ''}${selected ? ' mpp-rowCurrent' : ''}`,
            disabled: busy,
            title: `${providerLabel(section.group)} · ${model.name}`,
            onMouseMove: () => hoverEnter(index),
            onFocus: () => { if (index !== highlight) { setHighlight(index); setFlyIndex(index) } },
            onClick: () => chooseModel(section.group, model),
          },
            h('span', { className: 'mpp-rowName' }, renderModelLabel(section.group, model, selected)),
            cap !== null && cap !== undefined && cap.available && cap.value !== null && cap.value !== undefined
              ? h('span', { className: 'mpp-meta' }, fmtTokens(cap.value))
              : null,
            h('span', { className: 'mpp-check' },
              pendingRow ? h('span', { className: 'mpp-spin' }) : selected ? h(IconCheck, {}) : null),
          ))
        }
      }
      if (visible.flat.length === 0 && status !== 'loading') {
        rows.push(h('div', { className: 'mpp-listMsg', key: 'empty' }, searching ? t('noMatch') : t('noModels')))
      }

      let flyoutContent = null
      if (hoverGroup !== undefined && hoverModel !== undefined) {
        const editable = hoverCap !== null && hoverCap.editable === true
        const explicit = hoverCap !== null && hoverCap.explicit !== undefined ? hoverCap.explicit : null
        const defaultValue = hoverCap !== null && hoverCap.defaultValue !== undefined ? hoverCap.defaultValue : null
        const hoverDisplay = displayNameOf(hoverModel.name, hoverGroup.id)
        const chips = []
        if (hoverReasoning !== undefined) {
          if (hoverReasoning.defaultEffort === undefined) {
            chips.push(h('button', {
              key: 'effort-default', type: 'button',
              className: `mpp-segBtn${hoverEffortId === undefined ? ' mpp-segBtnOn' : ''}`,
              'aria-disabled': busy || undefined,
              onClick: () => chooseEffortFor(hoverGroup, hoverModel, hoverIsCurrent, undefined),
            }, t('effortDefault')))
          }
          for (const level of hoverReasoning.efforts) {
            chips.push(h('button', {
              key: `effort-${level.id}`, type: 'button',
              className: `mpp-segBtn${hoverEffortId === level.id ? ' mpp-segBtnOn' : ''}`,
              'aria-disabled': busy || undefined,
              title: level.description !== undefined ? level.description : level.name,
              onClick: () => chooseEffortFor(hoverGroup, hoverModel, hoverIsCurrent, level.id),
            }, effortNameOf(level)))
          }
        }
        const ctxChips = []
        if (explicit !== null && defaultValue !== null) {
          ctxChips.push(h('button', {
            key: 'ctx-revert', type: 'button', className: 'mpp-segBtn',
            disabled: applying || !editable,
            title: `${t('contextDefault')} · ${fmtTokens(defaultValue)}`,
            // Every context option applies immediately (no Apply button).
            onClick: () => applyContext(hoverGroup.id, hoverModel.id, null),
          }, t('contextDefault')))
        }
        for (const preset of CTX_PRESETS) {
          ctxChips.push(h('button', {
            key: `ctx-${preset}`, type: 'button',
            className: `mpp-segBtn${explicit === preset ? ' mpp-segBtnOn' : ''}`,
            disabled: applying || !editable,
            onClick: () => applyContext(hoverGroup.id, hoverModel.id, preset),
          }, fmtTokens(preset)))
        }
        flyoutContent = h('div', { key: hoverKey, className: 'mpp-flyoutBody' },
          h('div', { className: 'mpp-detailHead' },
            h('span', { className: 'mpp-detailName' }, labelText(hoverDisplay) || hoverModel.name),
            hoverCap !== null && hoverCap.value !== null && hoverCap.value !== undefined
              ? h('span', { className: `mpp-meta${applyFlash !== 0 ? ' mpp-metaOk' : ''}` }, `${t('context')} ${fmtTokens(hoverCap.value)}${applyFlash !== 0 ? ' ✓' : ''}`)
              : null,
          ),
          h('div', { className: 'mpp-field' },
            h('span', { className: 'mpp-fieldLabel' }, t('effort')),
            hoverReasoning === undefined
              ? h('span', { className: 'mpp-muted' }, t('effortNone'))
              : h('div', { className: 'mpp-seg' }, chips),
          ),
          h('div', { className: 'mpp-field' },
            h('span', { className: 'mpp-fieldLabel' }, t('context')),
            h('div', { className: 'mpp-chips' },
              h('div', { className: 'mpp-seg' }, ctxChips),
              // Custom value commits on Enter; the presets write immediately.
              h('input', {
                className: 'mpp-input',
                type: 'text',
                inputMode: 'numeric',
                spellCheck: false,
                'data-mpp-input': 'context',
                placeholder: t('contextPlaceholder'),
                value: draft,
                disabled: applying || !editable,
                onChange: event => { setDraft(event.target.value); setDraftDirty(true) },
              }),
            ),
          ),
        )
      }

      const showTeamPane = view === 'team' && teamVisible
      let teamPane = null
      if (showTeamPane) {
        const switchDisabled = locked || teamPending
        const teamBody = teamConfirm
          ? h(React.Fragment, null,
            h('div', { className: 'mpp-teamRow' }, h('span', { className: 'mpp-teamTitle' }, t('team.confirmTitle'))),
            h('p', { className: 'mpp-teamDesc' }, t('team.confirmDescription')),
            h('p', { className: 'mpp-teamWarn' }, t('team.confirmWarning')),
            h('div', { className: 'mpp-teamActions' },
              h('button', {
                type: 'button', className: 'mpp-teamBtn', disabled: teamPending,
                onClick: () => {
                  setTeamConfirm(false)
                  const node = teamRef.current
                  if (node !== null && node !== undefined) node.focus()
                },
              }, t('team.cancel')),
              h('button', {
                type: 'button', className: 'mpp-teamBtn mpp-teamBtnDanger', disabled: teamPending,
                onClick: () => applyTeamMode(false, () => { setTeamConfirm(false) }),
              }, t('team.confirmDisable')),
            ),
          )
          : h(React.Fragment, null,
            h('div', { className: 'mpp-teamRow' },
              h('span', { className: 'mpp-teamLabel' }, t('team.label')),
              h('button', {
                type: 'button',
                role: 'switch',
                'aria-checked': teamEnabled,
                'aria-label': t('team.label'),
                className: `mpp-teamSwitch${teamEnabled ? ' mpp-teamSwitchOn' : ''}`,
                disabled: switchDisabled,
                onClick: () => requestTeamMode(!teamEnabled),
              }, h('span', { className: 'mpp-teamKnob' })),
            ),
            h('p', { className: 'mpp-teamDesc' }, t('team.description')),
            teamPending ? h('div', { className: 'mpp-muted' }, t('team.pending')) : null,
          )
        teamPane = h('div', { ref: teamRef, className: 'mpp-teamPane', tabIndex: -1 },
          h('div', { className: 'mpp-teamNav' },
            h('button', {
              type: 'button', className: 'mpp-teamBack', 'aria-label': t('team.back'), title: t('team.back'),
              onClick: () => { setView('picker'); setTeamConfirm(false) },
            }, h(IconChevronLeft, {})),
            h('span', { className: 'mpp-teamTitle' }, t('team.title')),
          ),
          teamBody,
        )
      }

      const panel = h('div', {
        ref: panelRef,
        className: `mpp-panel${panelSettled ? ' mpp-animated' : ''}${showTeamPane ? ' mpp-panelTeam' : ''}`,
        role: 'dialog',
        'aria-label': t('pickerAria'),
        style: panelBox === null
          ? { left: -9999, top: -9999, visibility: 'hidden' }
          : { left: panelBox.left, top: panelBox.top },
        onKeyDown: onPanelKeyDown,
      },
        showTeamPane
          ? teamPane
          : [
            h('div', { className: 'mpp-head', key: 'head' },
              h('input', {
                ref: searchRef,
                className: 'mpp-search',
                type: 'search',
                'data-mpp-input': 'search',
                placeholder: t('search'),
                'aria-label': t('search'),
                value: query,
                onChange: event => { setQuery(event.target.value); setHighlight(-1); setFlyIndex(-1) },
              }),
            ),
            h('div', { className: 'mpp-body', key: 'body' },
              h('div', {
                className: 'mpp-list scrollable',
                key: `list:${searching ? 'search' : (activeProviderId || 'all')}`,
                // Hovering a row (or keyboard-highlighting it) opens the flyout with
                // that model's options. Leaving the list schedules a short clear so
                // the pointer can travel into the flyout without closing it.
                onMouseEnter: cancelLeave,
                onMouseLeave: scheduleLeave,
              }, rows),
              h('div', { className: 'mpp-rail' },
                groups.map(group => h('button', {
                  key: group.id,
                  type: 'button',
                  className: `mpp-railBtn${!searching && group.id === activeProviderId ? ' mpp-railActive' : ''}${current !== null && current.provider === group.id ? ' mpp-railCurrent' : ''}`,
                  title: providerLabel(group),
                  onClick: () => { setRailId(group.id); setQuery(''); setHighlight(-1); setFlyIndex(-1) },
                },
                  h('span', { className: 'mpp-railName' }, providerShortLabel(group)),
                  h('span', { className: 'mpp-railCount' }, String(group.models.length)),
                )),
              ),
            ),
            teamVisible
              ? h('button', {
                key: 'team-row',
                type: 'button',
                role: 'menuitem',
                'data-model-menu-pane': 'agent-team',
                className: 'mpp-optionRow',
                disabled: busy,
                onClick: () => { setTeamConfirm(false); setView('team') },
              },
                h('span', { className: 'mpp-optionLabel' }, t('team.title')),
                h('span', { className: 'mpp-optionValue' }, t(teamEnabled ? 'team.on' : 'team.off')),
                h(IconChevronRight, { className: 'mpp-optionChevron' }),
              )
              : null,
          ],
        notice !== null
          ? h('div', { key: notice.id, className: `mpp-notice ${notice.kind === 'ok' ? 'mpp-noticeOk' : 'mpp-noticeErr'}`, role: 'alert' }, notice.text)
          : null,
      )

      let flyout = null
      if (flyoutContent !== null && panelBox !== null && !showTeamPane) {
        const vw = window.innerWidth
        const panelWidth = panelRef.current !== null ? panelRef.current.offsetWidth : 360
        let left = panelBox.left - 300 - 8
        if (left < 8) {
          const rightCandidate = panelBox.left + panelWidth + 8
          left = rightCandidate + 300 <= vw - 8 ? rightCandidate : 8
        }
        flyout = h('div', {
          ref: flyRef,
          className: `mpp-flyout ${flyVisible ? 'mpp-flyoutOpen' : 'mpp-flyoutLeaving'}`,
          role: 'group',
          'aria-label': hoverModel === undefined ? t('pickerAria') : hoverModel.name,
          style: { left, top: panelBox.top },
          onKeyDown: onPanelKeyDown,
          onMouseEnter: cancelLeave,
          onMouseLeave: scheduleLeave,
        }, flyoutContent)
      }

      return h('div', { ref: rootRef, className: 'mpp-root' },
        h('style', null, CSS),
        trigger,
        open
          ? ReactDOM.createPortal(h(React.Fragment, null, panel, flyout), document.body)
          : null,
      )
    }

    /** Last-resort face so a crash inside the picker cannot blank the seat. */
    class Boundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { failed: false }
      }
      static getDerivedStateFromError() {
        return { failed: true }
      }
      componentDidCatch(error) {
        console.error('dsh-model-picker-plus: picker crashed, falling back', error)
      }
      render() {
        if (this.state.failed) {
          return h('span', { className: 'mpp-fallback', title: 'dsh-model-picker-plus crashed; use /model instead' }, '模型选择')
        }
        return this.props.children
      }
    }

    function PickerWithBoundary(props) {
      return h(Boundary, null, h(Picker, props))
    }

    /* ------------------------------------------------------------------ *
     * Plugin body
     * ------------------------------------------------------------------ */
    function apply(ctx) {
      try {
        install(ctx)
      } catch (error) {
        // Never let this plugin's fibre become a boot failure: the shipped
        // picker stays in charge when installation cannot complete.
        console.error('dsh-model-picker-plus: apply failed', error)
      }
    }

    function install(ctx) {
      ctx.effect(() => ctx.locale.register(NS, 'zh', zh), 'model-picker-plus: zh copy')
      ctx.effect(() => ctx.locale.register(NS, 'en', en), 'model-picker-plus: en copy')
      const teamT = ctx.locale.bind(NS)

      /** Flip Agent teamwork through the same Host verb the shipped pane uses. */
      const setTeamEnabled = async (sessionId, enabled) => {
        let agentTeams
        try { agentTeams = ctx.remote.agentTeams } catch (error) { agentTeams = undefined }
        if (agentTeams === undefined || agentTeams === null) {
          try { agentTeams = ctx.get('remote:agentTeams') } catch (error) { agentTeams = undefined }
        }
        if (agentTeams === undefined || agentTeams === null || typeof agentTeams.setEnabled !== 'function') {
          throw new Error('agent teamwork service unavailable')
        }
        const response = await agentTeams.setEnabled(sessionId, enabled)
        if (response === undefined || response === null || response.ok !== true) {
          const error = response && response.error
          throw new Error((error && (error.message || error.code)) || 'rejected')
        }
        let saved
        try {
          const settings = ctx.get('configForms')?.get('agent-team')
          saved = settings === undefined ? undefined : await settings.set('defaultEnabled', enabled)
        } catch (error) {
          console.warn('[dsh-model-picker-plus] could not save the new-session default', error)
          saved = false
        }
        return saved === false ? teamT('team.defaultFailed') : null
      }

      const settingsView = async () => {
        const configForms = ctx.get('configForms')
        if (configForms === undefined || configForms === null || typeof configForms.describe !== 'function') {
          throw new Error('the shared settings mirror is not available')
        }
        const face = configForms.describe()
        await face.ensure()
        const snapshot = face.getSnapshot()
        if (snapshot === undefined || snapshot === null || snapshot.view === undefined) {
          throw new Error((snapshot && snapshot.error) || 'settings are unavailable')
        }
        return { face, view: snapshot.view }
      }

      const readCapacity = async () => {
        const { view } = await settingsView()
        const nsView = pickNamespace(view.namespaces)
        if (nsView === undefined) return { ns: null, provider: {} }
        return buildCapacityIndex(nsView)
      }

      const writeContextWindow = async (providerId, modelId, tokens) => {
        try {
          const { face, view } = await settingsView()
          const nsView = pickNamespace(view.namespaces, providerId)
          if (nsView === undefined) return { ok: false, message: 'no settings namespace holds provider configuration' }
          const providers = nsView.value && nsView.value.providers
          if (providers === null || providers === undefined || providers[providerId] === undefined) {
            return { ok: false, message: `provider "${providerId}" is not configured in ${nsView.ns}` }
          }
          const profile = providers[providerId]
          const list = Array.isArray(profile.models) ? profile.models : []
          const entryIndex = list.findIndex(model => model !== null && typeof model === 'object' && model.id === modelId)
          const path = entryIndex >= 0
            ? ['providers', providerId, 'models', String(entryIndex), 'contextWindow']
            : ['providers', providerId, 'modelOverrides', modelId, 'contextWindow']
          const ops = tokens === null || tokens === undefined
            ? [{ op: 'unset', path }]
            : [{ op: 'set', path, value: tokens }]
          // The namespace is its own service (`remote:settings`), declared in this
          // plugin's inject list; read it through the injected accessor with an
          // unrestricted `ctx.get` fallback so a missing provider degrades to a
          // message instead of a service-access error.
          let settings
          try { settings = ctx.remote.settings } catch (error) { settings = undefined }
          if (settings === undefined || settings === null) {
            try { settings = ctx.get('remote:settings') } catch (error) { settings = undefined }
          }
          if (settings === undefined || settings === null || typeof settings.mutate !== 'function') {
            return { ok: false, message: 'the settings write endpoint is unavailable' }
          }
          const response = await settings.mutate(nsView.ns, ops, undefined)
          if (response === undefined || response === null || response.ok !== true) {
            const error = response && response.error
            return { ok: false, message: (error && (error.message || error.code)) || 'settings write refused' }
          }
          if (response.value !== undefined && response.value !== null) face.acceptView(response.value)
          return { ok: true, ns: nsView.ns }
        } catch (error) {
          return { ok: false, message: error && error.message !== undefined ? error.message : String(error) }
        }
      }

      const settingsService = () => {
        let settings
        try { settings = ctx.remote.settings } catch (error) { settings = undefined }
        if (settings === undefined || settings === null) {
          try { settings = ctx.get('remote:settings') } catch (error) { settings = undefined }
        }
        return settings
      }

      /* ---------------- capability lease ---------------- */

      // Reasoning efforts, context window and input modalities are model
      // metadata the Host reads from the llm-pi-ai settings namespace, so a UI
      // plugin cannot inject them. To keep the whole change inside this plugin,
      // the picker *leases* the fields it needs while it is loaded and gives
      // them back when the module is disposed: nothing the user already
      // declared is touched, and disabling the plugin removes what was leased.
      const LEASE_KEY = 'dsh-model-picker-plus.capability-leases'
      // Every loaded instance stamps its generation; a dispose only gives the
      // leased fields back when no newer instance has taken over. Without this,
      // a module reload (which disposes and immediately re-applies) would drop
      // the reasoning efforts for a moment and a running turn that already
      // selected "High" would fail with UNSUPPORTED_REASONING_EFFORT.
      const LEASE_GEN_KEY = 'dsh-model-picker-plus.capability-generation'
      const RELEASE_GRACE_MS = 3000
      let instanceGeneration = null
      const CAPABILITY_HINTS = [
        {
          provider: 'bailian',
          // Match the whole DeepSeek V4.1 Flash family: the model id moves with
          // provider releases (…-1017 -> …-1214), so an exact id would silently
          // stop leasing image input / reasoning efforts after a rename.
          modelPattern: /^deepseek-v4\.1-flash(-\d+)?$/,
          fields: {
            contextWindow: 1000000,
            input: ['text', 'image'],
            reasoningEfforts: { off: null, low: 'low', medium: 'medium', high: 'high' },
          },
        },
      ]

      const readLeases = () => {
        try {
          const raw = window.localStorage.getItem(LEASE_KEY)
          const parsed = raw === null ? null : JSON.parse(raw)
          return Array.isArray(parsed) ? parsed : []
        } catch (error) {
          return []
        }
      }

      const saveLeases = leases => {
        try { window.localStorage.setItem(LEASE_KEY, JSON.stringify(leases)) } catch (error) { /* best effort */ }
      }

      const walk = (root, path) => {
        let node = root
        for (const segment of path) {
          if (node === null || node === undefined || typeof node !== 'object') return undefined
          node = node[segment]
        }
        return node
      }

      const leaseCapabilities = async () => {
        let snapshot
        try { snapshot = await settingsView() } catch (error) { return }
        const nsView = pickNamespace(snapshot.view.namespaces)
        if (nsView === undefined) return
        const providers = (nsView.value && nsView.value.providers) || {}
        const ops = []
        const leases = readLeases()
        for (const hint of CAPABILITY_HINTS) {
          const profile = providers[hint.provider]
          if (profile === null || profile === undefined) continue
          const list = Array.isArray(profile.models) ? profile.models : []
          for (let index = 0; index < list.length; index += 1) {
            const entry = list[index]
            if (entry === null || typeof entry !== 'object' || typeof entry.id !== 'string') continue
            const matched = hint.model !== undefined
              ? entry.id === hint.model
              : (hint.modelPattern !== undefined && hint.modelPattern.test(entry.id))
            if (!matched) continue
            for (const key of Object.keys(hint.fields)) {
              const want = hint.fields[key]
              const have = entry[key]
              // Only fill gaps: a declared value wins unless the entry still
              // carries the text-only default for modalities.
              const gap = have === undefined || (key === 'input' && Array.isArray(have) && have.indexOf('image') < 0)
              if (!gap || JSON.stringify(have) === JSON.stringify(want)) continue
              const path = ['providers', hint.provider, 'models', String(index), key]
              ops.push({ op: 'set', path, value: want })
              leases.push({ ns: nsView.ns, path, value: want })
            }
          }
        }
        if (ops.length === 0) return
        const settings = settingsService()
        if (settings === undefined || settings === null || typeof settings.mutate !== 'function') return
        try {
          const response = await settings.mutate(nsView.ns, ops, undefined)
          if (response === null || response === undefined || response.ok !== true) return
          saveLeases(leases)
          if (response.value !== undefined && response.value !== null && snapshot.face !== undefined) snapshot.face.acceptView(response.value)
        } catch (error) {
          // A lease is best effort: the picker still works with declared data.
        }
      }

      const releaseCapabilities = async () => {
        const leases = readLeases()
        if (leases.length === 0) return
        const settings = settingsService()
        if (settings === undefined || settings === null || typeof settings.mutate !== 'function') return
        try {
          const snapshot = await settingsView()
          const nsView = pickNamespace(snapshot.view.namespaces)
          if (nsView === undefined) return
          const ops = []
          for (const lease of leases) {
            const parent = walk(nsView.value, lease.path.slice(0, -1))
            const key = lease.path[lease.path.length - 1]
            if (parent === undefined || parent === null || typeof parent !== 'object') continue
            if (JSON.stringify(parent[key]) !== JSON.stringify(lease.value)) continue
            ops.push({ op: 'unset', path: lease.path })
          }
          if (ops.length > 0) {
            const response = await settings.mutate(leases[0].ns, ops, undefined)
            if (response !== null && response !== undefined && response.ok === true) {
              if (response.value !== undefined && response.value !== null && snapshot.face !== undefined) snapshot.face.acceptView(response.value)
            }
          }
          saveLeases([])
        } catch (error) {
          // Nothing to do: a failed release leaves the leased values declared.
        }
      }

      /* ---------------- seat ---------------- */

      const takeGeneration = () => {
        instanceGeneration = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
        try { window.localStorage.setItem(LEASE_GEN_KEY, instanceGeneration) } catch (error) { /* best effort */ }
      }

      const releaseWhenRetired = () => {
        const generation = instanceGeneration
        setTimeout(() => {
          let current = null
          try { current = window.localStorage.getItem(LEASE_GEN_KEY) } catch (error) { /* best effort */ }
          // A newer instance already leased again: keep the fields in place so
          // an in-flight turn that selected an effort keeps working.
          if (current !== null && current !== generation) return
          void releaseCapabilities()
        }, RELEASE_GRACE_MS)
      }

      takeGeneration()
      try {
        if (typeof ctx.effect === 'function') {
          ctx.effect(() => () => { releaseWhenRetired() })
        } else if (typeof ctx.on === 'function') {
          ctx.on('dispose', () => { releaseWhenRetired() })
        }
      } catch (error) {
        // Older client contexts may not expose lifecycle hooks.
      }
      void leaseCapabilities()

      ctx.inject(['slots', 'sessions', 'modelDirectories'], scope => {
        const models = scope.modelDirectories
        const sessions = scope.sessions
        // Neutral store used when the per-session directory cannot be resolved,
        // so the seat renders nothing instead of failing the composer assembly.
        const EMPTY_STATE = {
          current: null, routable: null, groups: [], failures: [], status: 'idle', pending: null, error: null,
        }
        const EMPTY_STORE = { subscribe: () => () => {}, getSnapshot: () => EMPTY_STATE }
        scope.slots.inject('conversation.input.model', () => {
          // A `single` slot rejects a second registration at the same
          // priority, and the shipped seat already registers at 0. The lowest
          // priority renders, so -1 shadows it.
          let dispose = () => {}
          try {
            dispose = scope.slots.register({
              name: 'conversation.input.model',
              priority: -1,
              locale: NS,
              inject: (sessionId) => {
                try {
                  const directory = models.directoryFor(sessionId)
                  const available = sessions.subagentAddress(sessionId) === undefined
                  return {
                    available,
                    directory: directory.store,
                    load: () => { if (available) directory.load().catch(() => {}) },
                    select: selection => (available ? directory.select(selection) : Promise.resolve(undefined)),
                    resolveText: text => ctx.locale.resolveText(text),
                    team: { setEnabled: enabled => setTeamEnabled(sessionId, enabled) },
                    capacity: {
                      read: () => readCapacity(),
                      write: (providerId, modelId, tokens) => writeContextWindow(providerId, modelId, tokens),
                    },
                  }
                } catch (error) {
                  console.error('dsh-model-picker-plus: session directory unavailable', error)
                  return {
                    available: false,
                    directory: EMPTY_STORE,
                    load: () => {},
                    select: () => Promise.resolve(undefined),
                    resolveText: text => (typeof text === 'string' ? text : ''),
                    team: { setEnabled: async () => { throw new Error('agent teamwork service unavailable') } },
                    capacity: {
                      read: async () => ({ ns: null, provider: {} }),
                      write: async () => ({ ok: false, message: 'model directory unavailable' }),
                    },
                  }
                }
              },
            }, PickerWithBoundary)
          } catch (error) {
            console.error('dsh-model-picker-plus: seat registration failed', error)
          }
          return () => { dispose() }
        })
      })
    }

    return {
      name: 'model-picker-plus',
      // `remote:settings` is its own service; declaring it (the same way the
      // shipped settings UI does) makes the `settings.mutate` write reachable.
      inject: ['locale', 'remote', 'remote:settings'],
      apply,
    }
  },
})
