window.__ModuleLoader__.load({
  id: '@philomelcc/dsh-workbench',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    // ---------- theme tokens (single source shared with modules) ----------
    const tokens = {
      success: 'var(--dsw-alias-state-success-primary)',
      error: 'var(--dsw-alias-state-error-primary)',
      warn: 'var(--dsw-alias-state-warn-primary)',
      idle: 'var(--dsw-alias-state-idle-primary)',
      brand: 'var(--dsw-alias-brand-primary)',
      bgBase: 'var(--dsw-alias-bg-base)',
      bgLayer1: 'var(--dsw-alias-bg-layer-1)',
      bgLayer2: 'var(--dsw-alias-bg-layer-2)',
      bgOverlay: 'var(--dsw-alias-bg-overlay)',
      border1: 'var(--dsw-alias-border-l1)',
      border2: 'var(--dsw-alias-border-l2)',
      label: 'var(--dsw-alias-label-primary)',
      labelSecondary: 'var(--dsw-alias-label-secondary)',
    };

    // ---------- feature switches ----------
    // The shell is optional decoration on top of the navigation layer: someone
    // who only wants the tab row can turn the rest off and let another plugin
    // own balances, themes or cost estimates. Every switch defaults to on, so
    // installing the shell keeps the previous behaviour.
    const FEATURE_KEYS = ['theme', 'balance', 'restart', 'glow', 'cost', 'keys'];
    const FEATURE_DEFAULTS = { theme: true, balance: true, restart: true, glow: true, cost: true, keys: true };
    const FEATURE_LABELS = {
      theme: { title: '主题切换', hint: '顶部栏的深色 / 浅色 / 纸色三个色块' },
      balance: { title: '余额显示', hint: '顶部栏的账户余额' },
      restart: { title: '重启按钮', hint: '顶部栏的一键重启（需要外部管理器）' },
      glow: { title: '进行中光效', hint: '会话运行中时列表行的流动光效' },
      cost: { title: '单次消耗估计', hint: '每轮对话结束时显示的 token 与费用估算' },
      keys: { title: '密钥管理', hint: '「密钥」页：本机加密保存密钥，AI 只能按用途检索与代用' },
    };

    function createFeaturesStore() {
      const KEY = 'dsh-workbench:features';
      const listeners = new Set();
      let state = read();

      function read() {
        const next = { ...FEATURE_DEFAULTS };
        try {
          const raw = localStorage.getItem(KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            for (const key of FEATURE_KEYS) {
              if (typeof parsed[key] === 'boolean') next[key] = parsed[key];
            }
          }
        } catch (_error) { /* storage disabled */ }
        return next;
      }

      return {
        getSnapshot() { return state; },
        set(key, value) {
          if (!FEATURE_KEYS.includes(key) || state[key] === value) return;
          state = { ...state, [key]: value };
          try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (_error) { /* storage disabled */ }
          for (const fn of listeners) fn();
        },
        subscribe(fn) {
          listeners.add(fn);
          return () => { listeners.delete(fn); };
        },
      };
    }

    const features = createFeaturesStore();

    function useFeatures() {
      return React.useSyncExternalStore(features.subscribe, features.getSnapshot);
    }

    // ---------- placement store ----------
    // Where each entry lives: the system bar (top row), the module row (second
    // row of page tabs), or nowhere. Registering a module only decides the
    // default — the settings page can move anything to either row. Keys are
    // `view:<id>` for workbench views and `native:<label>` for mirrored native
    // sidebar rows (labels are the row names the native UI shows).
    const PLACEMENTS = ['system', 'modules', 'hidden'];
    const PLACEMENT_KEY = 'dsh-workbench:placement';

    function createPlacementStore() {
      const listeners = new Set();
      let state = read();

      function read() {
        const next = {};
        try {
          const raw = localStorage.getItem(PLACEMENT_KEY);
          const parsed = raw ? JSON.parse(raw) : null;
          if (parsed && typeof parsed === 'object') {
            for (const key of Object.keys(parsed)) {
              if (PLACEMENTS.includes(parsed[key])) next[key] = parsed[key];
            }
          }
        } catch (_error) { /* storage disabled */ }
        return next;
      }

      return {
        getSnapshot() { return state; },
        get(key, fallback) {
          const value = state[key];
          return PLACEMENTS.includes(value) ? value : fallback;
        },
        set(key, value) {
          if (!key) return;
          const next = { ...state };
          if (PLACEMENTS.includes(value)) next[key] = value;
          else delete next[key];
          state = next;
          try { localStorage.setItem(PLACEMENT_KEY, JSON.stringify(state)); } catch (_error) { /* storage disabled */ }
          for (const fn of listeners) fn();
        },
        clear() {
          state = {};
          try { localStorage.removeItem(PLACEMENT_KEY); } catch (_error) { /* storage disabled */ }
          for (const fn of listeners) fn();
        },
        subscribe(fn) {
          listeners.add(fn);
          return () => { listeners.delete(fn); };
        },
      };
    }

    const placement = createPlacementStore();

    function usePlacement() {
      return React.useSyncExternalStore(placement.subscribe, placement.getSnapshot);
    }

    // ---------- order store ----------
    // One order for both bars and for the settings list: every entry is a
    // `view:<id>` / `native:<label>` key, and the row order on the settings page
    // is exactly the order the top bar renders in. Registering a module only
    // decides the default (view.order); dragging a row overrides it.
    const ORDER_KEY = 'dsh-workbench:order';

    function createOrderStore() {
      const listeners = new Set();
      let state = read();

      function read() {
        try {
          const raw = localStorage.getItem(ORDER_KEY);
          const parsed = raw ? JSON.parse(raw) : null;
          if (Array.isArray(parsed)) return parsed.filter((key) => typeof key === 'string');
        } catch (_error) { /* storage disabled */ }
        return [];
      }

      return {
        getSnapshot() { return state; },
        set(list) {
          state = list.slice();
          try { localStorage.setItem(ORDER_KEY, JSON.stringify(state)); } catch (_error) { /* storage disabled */ }
          for (const fn of listeners) fn();
        },
        clear() {
          state = [];
          try { localStorage.removeItem(ORDER_KEY); } catch (_error) { /* storage disabled */ }
          for (const fn of listeners) fn();
        },
        subscribe(fn) {
          listeners.add(fn);
          return () => { listeners.delete(fn); };
        },
      };
    }

    const order = createOrderStore();

    function useOrder() {
      return React.useSyncExternalStore(order.subscribe, order.getSnapshot);
    }

    // Sort entries by the user's order. Keys the user has never arranged keep
    // their natural order and land after the arranged ones.
    function applyOrder(ordered, items, keyOf) {
      if (!ordered.length) return items;
      const rank = new Map();
      ordered.forEach(function (key, index) { rank.set(key, index); });
      return items
        .map(function (item, index) {
          const key = keyOf(item);
          return { item: item, rank: rank.has(key) ? rank.get(key) : ordered.length + index };
        })
        .sort(function (a, b) { return a.rank - b.rank; })
        .map(function (entry) { return entry.item; });
    }

    // ---------- shared UI primitives ----------
    function StatusDot(props) {
      const ok = props.ok !== false;
      const color = props.color || (ok ? tokens.success : tokens.error);
      const glow = props.glow || (ok ? 'rgba(52,211,153,0.16)' : 'rgba(248,113,113,0.16)');
      return h('span', {
        title: props.title || (ok ? '正常' : '异常'),
        style: {
          display: 'inline-block',
          width: props.size || 9,
          height: props.size || 9,
          borderRadius: '50%',
          background: color,
          boxShadow: '0 0 0 3px ' + glow,
          flex: '0 0 auto',
        },
      });
    }

    function Card(props) {
      return h('div', {
        style: {
          border: '1px solid ' + tokens.border1,
          borderRadius: 12,
          background: tokens.bgLayer1,
          overflow: 'hidden',
          ...(props.style || {}),
        },
      }, props.children);
    }

    function SectionHeader(props) {
      return h('div', {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 12,
          ...(props.style || {}),
        },
      },
        h('div', { style: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 } },
          h('div', { style: { fontSize: 16, fontWeight: 650 } }, props.title),
          props.subtitle ? h('div', { style: { fontSize: 12, color: tokens.labelSecondary } }, props.subtitle) : null,
        ),
        props.actions
          ? h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flex: '0 0 auto' } }, props.actions)
          : null,
      );
    }

    function EmptyState(props) {
      return h('div', {
        style: {
          padding: '28px 16px',
          textAlign: 'center',
          color: tokens.labelSecondary,
          fontSize: 13,
          lineHeight: 1.6,
          whiteSpace: 'pre-line',
          ...(props.style || {}),
        },
      }, props.text || '暂无内容');
    }

    function Spinner(props) {
      return h('span', {
        style: {
          display: 'inline-block',
          width: props.size || 12,
          height: props.size || 12,
          border: '2px solid ' + tokens.border2,
          borderTopColor: tokens.brand,
          borderRadius: '50%',
          animation: 'wb-spin 0.8s linear infinite',
          flex: '0 0 auto',
        },
        'aria-label': '加载中',
      });
    }

    function Button(props) {
      const variant = props.variant || 'default';
      const style = variant === 'primary'
        ? { background: tokens.brand, color: '#fff', border: '1px solid transparent' }
        : variant === 'ghost'
          ? { background: 'transparent', color: tokens.labelSecondary, border: '1px solid transparent' }
          : { background: tokens.bgLayer1, color: tokens.label, border: '1px solid ' + tokens.border2 };
      return h('button', {
        type: 'button',
        disabled: props.disabled,
        onClick: props.onClick,
        title: props.title,
        style: {
          padding: props.small ? '4px 10px' : '6px 12px',
          borderRadius: 8,
          fontSize: props.small ? 12 : 13,
          cursor: props.disabled ? 'not-allowed' : 'pointer',
          opacity: props.disabled ? 0.5 : 1,
          ...style,
        },
      }, props.children);
    }

    function Field(props) {
      return h('input', {
        value: props.value,
        defaultValue: props.defaultValue,
        placeholder: props.placeholder,
        onChange: props.onChange,
        onBlur: props.onBlur,
        onKeyDown: props.onKeyDown,
        style: {
          padding: '4px 8px',
          borderRadius: 7,
          border: '1px solid ' + tokens.border1,
          background: tokens.bgBase,
          color: tokens.label,
          fontSize: props.fontSize || 12,
          outline: 'none',
          width: '100%',
          boxSizing: 'border-box',
          ...(props.style || {}),
        },
      });
    }

    // ---------- module registry ----------
    // A "view" is a full workbench page: it owns a main-slot key, and the
    // workbench switcher (the second top-bar row) shows one tab per view.
    const registry = {
      views: new Map(),
      listeners: new Set(),
    };

    function notify() {
      registry.listeners.forEach((fn) => fn());
    }

    // Captured in apply(); the tab row and the overview page both need it.
    let layoutService = null;
    let layoutGetter = null;
    // Last measured position of the tab highlight plate (survives a remount).
    let lastGlider = { left: 0, width: 0 };

    function currentLayout() {
      if (layoutService) return layoutService;
      if (layoutGetter) {
        try { layoutService = layoutGetter() || null; } catch (_error) { /* not ready */ }
      }
      return layoutService;
    }

    function openView(id) {
      const layout = currentLayout();
      if (!layout) return;
      try {
        layout.selectPanel(id);
      } catch (err) {
        console.warn('[workbench] selectPanel failed for', id, err);
      }
    }

    function useRegistry() {
      const [, force] = React.useReducer((x) => x + 1, 0);
      React.useEffect(() => {
        const fn = () => force();
        registry.listeners.add(fn);
        return () => registry.listeners.delete(fn);
      }, []);
      return registry;
    }

    // ---------- the public workbench API ----------
    // 密钥页用到这些 hook（外壳自身都用 React.useXxx）
    const { useState, useEffect, useCallback } = React;

    function KeysIcon(props) {
      const size = props.size || 20;
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': true,
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.7,
        strokeLinecap: 'round', strokeLinejoin: 'round',
      },
        h('circle', { cx: 8, cy: 12, r: 4.2 }),
        h('path', { d: 'M12.2 12h8.3' }),
        h('path', { d: 'M17.4 12v3' }),
        h('path', { d: 'M20.5 12v2.2' }),
        h('circle', { cx: 8, cy: 12, r: 1.1, fill: 'currentColor', stroke: 'none' }),
      );
    }

    async function keysApi(path, body) {
      const options = body === undefined
        ? { cache: 'no-store' }
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            cache: 'no-store',
          };
      const response = await fetch(path, options);
      const json = await response.json().catch(() => ({ ok: false, error: '响应不是 JSON' }));
      if (!json.ok) throw new Error(json.error || `HTTP ${response.status}`);
      return json;
    }

    function whenText(iso) {
      if (!iso) return '从未使用';
      try {
        const date = new Date(iso);
        if (Number.isNaN(date.getTime())) return iso;
        const pad = (n) => String(n).padStart(2, '0');
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
      } catch {
        return iso;
      }
    }

    // ── 样式（三主题都由 --dsw-alias-* 跟随） ──────────────────────────
    const KEYS_STYLE_TEXT = `
      .wbk-page { height: 100%; width: 100%; max-width: 1040px; margin: 0 auto; box-sizing: border-box;
        overflow-y: auto; padding: 24px 28px 48px; background: var(--dsw-alias-bg-base);
        color: var(--dsw-alias-label-primary); }
      .wbk-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 6px; }
      .wbk-title { margin: 0; font-size: 20px; font-weight: 650; line-height: 1.3; }
      .wbk-sub { margin: 0 0 16px; font-size: 12px; line-height: 1.7; color: var(--dsw-alias-label-secondary); }
      .wbk-btn { font-size: 12px; padding: 5px 11px; border-radius: 7px; cursor: pointer;
        border: 1px solid var(--dsw-alias-border-l1); background: transparent;
        color: var(--dsw-alias-label-secondary); transition: background .15s, color .15s, border-color .15s; }
      .wbk-btn:hover { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2);
        color: var(--dsw-alias-label-primary); }
      .wbk-btn:active { transform: scale(.96); }
      .wbk-btn:disabled { opacity: .5; cursor: default; transform: none; }
      .wbk-btn-primary { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2);
        color: var(--dsw-alias-label-primary); font-weight: 600; }
      .wbk-btn-primary:hover { background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-brand-primary); }
      .wbk-btn-danger:hover { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); }
      .wbk-banner { display: flex; gap: 8px; align-items: flex-start; padding: 10px 12px; margin-bottom: 14px;
        border-radius: 9px; font-size: 12px; line-height: 1.6;
        border: 1px solid var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); }
      .wbk-toolbar { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
      .wbk-search { flex: 1; box-sizing: border-box; padding: 6px 10px; font-size: 12px; border-radius: 8px;
        border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base);
        color: var(--dsw-alias-label-primary); outline: none; }
      .wbk-search:focus { border-color: var(--dsw-alias-border-l2); }
      .wbk-count { font-size: 12px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
      .wbk-list { display: flex; flex-direction: column; gap: 8px; }
      .wbk-row { display: flex; align-items: center; gap: 14px; padding: 12px 14px; border-radius: 10px;
        border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
        transition: border-color .15s, background .15s; }
      .wbk-row:hover { border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
      .wbk-main { flex: 1; min-width: 0; }
      .wbk-name { font-size: 13px; font-weight: 600; line-height: 1.4; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .wbk-chip { font-size: 11px; padding: 1px 7px; border-radius: 999px; font-weight: 400;
        border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); }
      .wbk-note { margin-top: 3px; font-size: 11.5px; line-height: 1.5; color: var(--dsw-alias-label-secondary);
        overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .wbk-side { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; flex-shrink: 0; }
      .wbk-mask { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px;
        color: var(--dsw-alias-label-secondary); letter-spacing: .3px; }
      .wbk-field { font-size: 10.5px; text-transform: uppercase; letter-spacing: .5px;
        color: var(--dsw-alias-label-secondary); opacity: .8; }
      .wbk-actions { display: flex; gap: 6px; }
      .wbk-actions .wbk-btn { padding: 3px 8px; font-size: 11px; }
      .wbk-meta { font-size: 11px; color: var(--dsw-alias-label-secondary); }
      .wbk-empty { display: flex; flex-direction: column; align-items: center; justify-content: center;
        gap: 10px; padding: 56px 16px; border-radius: 12px; border: 1px dashed var(--dsw-alias-border-l1);
        color: var(--dsw-alias-label-secondary); font-size: 12.5px; text-align: center; }
      .wbk-audit { margin-top: 26px; border-top: 1px solid var(--dsw-alias-border-l1); padding-top: 14px; }
      .wbk-audit summary { cursor: pointer; font-size: 12px; color: var(--dsw-alias-label-secondary); user-select: none; }
      .wbk-audit-row { display: flex; gap: 10px; padding: 5px 0; font-size: 11.5px; line-height: 1.5;
        color: var(--dsw-alias-label-secondary); border-bottom: 1px solid var(--dsw-alias-border-l1); }
      .wbk-audit-row:last-child { border-bottom: none; }
      .wbk-audit-time { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; flex-shrink: 0; }
      .wbk-mask-modal { position: fixed; inset: 0; z-index: 80; display: flex; align-items: center;
        justify-content: center; background: rgba(0,0,0,.45); }
      .wbk-modal { width: 520px; max-width: 92vw; max-height: 86vh; display: flex; flex-direction: column;
        box-sizing: border-box; padding: 20px; border-radius: 12px; background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-label-primary); box-shadow: 0 18px 50px rgba(0,0,0,.45);
        border: 1px solid var(--dsw-alias-border-l1); }
      .wbk-modal-title { font-size: 15px; font-weight: 620; margin-bottom: 4px; }
      .wbk-modal-desc { font-size: 12px; line-height: 1.6; color: var(--dsw-alias-label-secondary); margin-bottom: 14px; }
      .wbk-form { display: flex; flex-direction: column; gap: 10px; overflow-y: auto; min-height: 0; }
      .wbk-label { font-size: 11.5px; color: var(--dsw-alias-label-secondary); margin-bottom: 3px; display: block; }
      .wbk-input { width: 100%; box-sizing: border-box; padding: 6px 9px; font-size: 12.5px; border-radius: 7px;
        border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base);
        color: var(--dsw-alias-label-primary); outline: none; font-family: inherit; }
      .wbk-input:focus { border-color: var(--dsw-alias-border-l2); }
      .wbk-input-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
      .wbk-value-row { display: flex; gap: 6px; }
      .wbk-value-row .wbk-input { flex: 1; }
      .wbk-hint { font-size: 11px; line-height: 1.5; color: var(--dsw-alias-label-secondary); opacity: .85; }
      .wbk-error { font-size: 11.5px; color: var(--dsw-alias-state-error-primary); line-height: 1.5; }
      .wbk-foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
      .wbk-toast { position: fixed; left: 50%; bottom: 40px; transform: translateX(-50%); z-index: 90;
        font-size: 12.5px; padding: 8px 16px; border-radius: 999px; background: var(--dsw-alias-bg-overlay);
        color: var(--dsw-alias-label-primary); border: 1px solid var(--dsw-alias-border-l1);
        box-shadow: 0 8px 28px rgba(0,0,0,.28); }
    `;

    function useKeysStyles() {
      useEffect(() => {
        const existing = document.querySelector('style[data-plugin="dsh-workbench-keys"]');
        if (existing) existing.remove();
        const style = document.createElement('style');
        style.dataset.plugin = 'dsh-workbench-keys';
        style.textContent = KEYS_STYLE_TEXT;
        document.head.appendChild(style);
        return () => {
          try { style.remove(); } catch (_error) { /* ignore */ }
        };
      }, []);
    }

    // ── 弹窗外壳 ────────────────────────────────────────────────────────
    function KeysModal(props) {
      const { title, desc, children, footer, onClose } = props;
      useEffect(() => {
        const onKey = (event) => {
          if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
      }, [onClose]);
      return h('div', { className: 'wbk-mask-modal', onClick: onClose },
        h('div', { className: 'wbk-modal', onClick: (event) => event.stopPropagation() },
          h('div', { className: 'wbk-modal-title' }, title),
          desc ? h('div', { className: 'wbk-modal-desc' }, desc) : null,
          children,
          footer ? h('div', { className: 'wbk-foot' }, footer) : null,
        ),
      );
    }

    function KeysField(props) {
      return h('div', null,
        h('label', { className: 'wbk-label' }, props.label),
        props.children,
        props.hint ? h('div', { className: 'wbk-hint', style: { marginTop: 3 } }, props.hint) : null,
      );
    }

    // ── 主视图 ──────────────────────────────────────────────────────────
    function KeysView() {
      useKeysStyles();
      const [items, setItems] = useState([]);
      const [stats, setStats] = useState({ count: 0, used: 0, dir: '' });
      const [dpapi, setDpapi] = useState({ ok: true, error: '' });
      const [loading, setLoading] = useState(true);
      const [error, setError] = useState('');
      const [query, setQuery] = useState('');
      const [audit, setAudit] = useState([]);
      const [toast, setToast] = useState('');
      const [dialog, setDialog] = useState(null);
      const [busy, setBusy] = useState(false);

      const flash = (message) => {
        setToast(message);
        window.setTimeout(() => setToast(''), 2400);
      };

      const load = useCallback(async () => {
        try {
          const json = await keysApi('/wb/workbench/keys/list');
          setItems(json.items || []);
          setStats(json.stats || { count: 0, used: 0, dir: '' });
          setDpapi(json.dpapi || { ok: true, error: '' });
          setError('');
        } catch (err) {
          setError(err.message);
        } finally {
          setLoading(false);
        }
      }, []);

      const loadAudit = useCallback(async () => {
        try {
          const json = await keysApi('/wb/workbench/keys/audit?limit=40');
          setAudit(json.records || []);
        } catch (_error) {
          setAudit([]);
        }
      }, []);

      useEffect(() => {
        load();
        loadAudit();
      }, [load, loadAudit]);

      const filtered = query.trim()
        ? items.filter((item) => {
            const hay = [item.name, item.purpose, item.note, item.field, ...(item.tags || [])]
              .filter(Boolean).join(' ').toLowerCase();
            return hay.includes(query.trim().toLowerCase());
          })
        : items;

      const run = async (task, successText) => {
        setBusy(true);
        try {
          await task();
          if (successText) flash(successText);
          await load();
          await loadAudit();
          setDialog(null);
        } catch (err) {
          setError(err.message);
        } finally {
          setBusy(false);
        }
      };

      // 新增
      const [draft, setDraft] = useState({ name: '', purpose: '', note: '', field: '', tags: '', value: '' });
      const [revealed, setRevealed] = useState(false);
      const openAdd = () => {
        setDraft({ name: '', purpose: '', note: '', field: '', tags: '', value: '' });
        setRevealed(false);
        setError('');
        setDialog({ kind: 'add' });
      };
      const submitAdd = () => run(async () => {
        if (!draft.name.trim()) throw new Error('名称不能为空');
        if (!draft.value.trim()) throw new Error('密钥不能为空');
        await keysApi('/wb/workbench/keys/add', {
          name: draft.name.trim(),
          purpose: draft.purpose.trim(),
          note: draft.note.trim(),
          field: draft.field.trim(),
          tags: draft.tags.split(/[,，\s]+/).filter(Boolean),
          value: draft.value,
        });
      }, '已加密保存');

      // 编辑元数据
      const [meta, setMeta] = useState({ id: '', name: '', purpose: '', note: '', field: '', tags: '' });
      const openEdit = (item) => {
        setMeta({
          id: item.id,
          name: item.name,
          purpose: item.purpose || '',
          note: item.note || '',
          field: item.field || '',
          tags: (item.tags || []).join(', '),
        });
        setError('');
        setDialog({ kind: 'edit', item });
      };
      const submitEdit = () => run(async () => {
        if (!meta.name.trim()) throw new Error('名称不能为空');
        await keysApi('/wb/workbench/keys/annotate', {
          id: meta.id,
          name: meta.name.trim(),
          purpose: meta.purpose.trim(),
          note: meta.note.trim(),
          field: meta.field.trim(),
          tags: meta.tags.split(/[,，\s]+/).filter(Boolean),
        });
      }, '已更新');

      // 替换值
      const [newValue, setNewValue] = useState('');
      const [replaceRevealed, setReplaceRevealed] = useState(false);
      const openReplace = (item) => {
        setNewValue('');
        setReplaceRevealed(false);
        setError('');
        setDialog({ kind: 'replace', item });
      };
      const submitReplace = () => run(async () => {
        if (!newValue.trim()) throw new Error('新密钥不能为空');
        await keysApi('/wb/workbench/keys/replace', { id: dialog.item.id, value: newValue });
      }, '已替换');

      const submitRemove = (item) => run(async () => {
        await keysApi('/wb/workbench/keys/remove', { id: item.id });
      }, '已删除');

      const header = h('div', { className: 'wbk-head' },
        h('div', null,
          h('h2', { className: 'wbk-title' }, '密钥'),
          h('p', { className: 'wbk-sub' },
            '本机加密保存。粘贴存入后页面只显示掩码；AI 只能按用途/备注检索到条目，并通过代发请求使用它——它读不到明文，你也不需要记。'),
        ),
        h('button', { className: 'wbk-btn dk-btn-primary', onClick: openAdd, disabled: !dpapi.ok }, '＋ 新增密钥'),
      );

      const dpapiBanner = dpapi.ok ? null : h('div', { className: 'wbk-banner' },
        h('span', null, '⚠'),
        h('span', null, `加密不可用：${dpapi.error || 'DPAPI 自检失败'}。密钥无法安全保存，新增已禁用。`),
      );

      const toolbar = h('div', { className: 'wbk-toolbar' },
        h('input', {
          className: 'wbk-search',
          placeholder: '按名称 / 用途 / 备注过滤…',
          value: query,
          onChange: (event) => setQuery(event.target.value),
        }),
        h('span', { className: 'wbk-count' }, `${filtered.length} / ${items.length} 条`),
      );

      const row = (item) => h('div', { className: 'wbk-row', key: item.id },
        h('div', { className: 'wbk-main' },
          h('div', { className: 'wbk-name' },
            h('span', null, item.name),
            item.purpose ? h('span', { className: 'wbk-chip' }, item.purpose) : null,
            (item.tags || []).map((tag) => h('span', { className: 'wbk-chip', key: tag, style: { opacity: .75 } }, tag)),
          ),
          item.note ? h('div', { className: 'wbk-note', title: item.note }, item.note) : null,
          h('div', { className: 'wbk-meta', style: { marginTop: 4 } },
            `最近使用：${whenText(item.lastUsedAt)} · 共 ${item.uses || 0} 次`),
        ),
        h('div', { className: 'wbk-side' },
          item.field ? h('span', { className: 'wbk-field' }, item.field) : null,
          h('span', { className: 'wbk-mask' }, item.masked),
          h('div', { className: 'wbk-actions' },
            h('button', { className: 'wbk-btn', onClick: () => openEdit(item) }, '编辑'),
            h('button', { className: 'wbk-btn', onClick: () => openReplace(item) }, '替换'),
            h('button', {
              className: 'wbk-btn dk-btn-danger',
              onClick: () => setDialog({ kind: 'delete', item }),
            }, '删除'),
          ),
        ),
      );

      const list = loading
        ? h('div', { className: 'wbk-empty' }, '读取中…')
        : filtered.length === 0
          ? h('div', { className: 'wbk-empty' },
              h('div', null, items.length === 0 ? '密钥库还是空的' : '没有匹配的条目'),
              h('div', { style: { fontSize: 11.5 } },
                items.length === 0 ? '点右上角「新增密钥」，把要用到的 API Key / Token 粘进来。' : '换个关键词试试。'),
            )
          : h('div', { className: 'wbk-list' }, filtered.map(row));

      const auditBlock = h('details', { className: 'wbk-audit' },
        h('summary', null, `使用审计（最近 ${audit.length} 条，不含密钥内容）`),
        audit.length === 0
          ? h('div', { className: 'wbk-meta', style: { padding: '10px 0' } }, '还没有使用记录。')
          : h('div', { style: { marginTop: 8 } }, audit.map((entry, index) => h('div', {
              className: 'wbk-audit-row', key: `${entry.at}-${index}`,
            },
              h('span', { className: 'wbk-audit-time' }, whenText(entry.at)),
              h('span', null, `${entry.action || 'use'} · ${entry.name || entry.id || '-'}${entry.mode ? ` · ${entry.mode}` : ''}${entry.session ? ` · ${entry.session}` : ''}${entry.error ? ` · 失败：${entry.error}` : ''}`),
            ))),
      );

      return h('div', { className: 'wbk-page' },
        header,
        dpapiBanner,
        error ? h('div', { className: 'wbk-banner', style: { marginTop: 4 } }, h('span', null, '⚠'), h('span', null, error)) : null,
        toolbar,
        list,
        auditBlock,

        dialog && dialog.kind === 'add' ? h(KeysModal, {
          title: '新增密钥',
          desc: '密钥只在保存那一刻经过页面；保存后立即丢弃原文，只保留加密密文与掩码。',
          onClose: () => setDialog(null),
          footer: [
            h('button', { key: 'cancel', className: 'wbk-btn', onClick: () => setDialog(null) }, '取消'),
            h('button', { key: 'ok', className: 'wbk-btn dk-btn-primary', onClick: submitAdd, disabled: busy },
              busy ? '保存中…' : '加密保存'),
          ],
        },
          h('div', { className: 'wbk-form' },
            h(KeysField, { label: '名称（必填）' },
              h('input', {
                className: 'wbk-input', autoFocus: true, value: draft.name,
                placeholder: '例如：阿里云 OSS',
                onChange: (event) => setDraft({ ...draft, name: event.target.value }),
              })),
            h(KeysField, { label: '用途' },
              h('input', {
                className: 'wbk-input', value: draft.purpose,
                placeholder: 'AI 按这个检索，例如：对象存储上传',
                onChange: (event) => setDraft({ ...draft, purpose: event.target.value }),
              })),
            h(KeysField, { label: '备注' },
              h('input', {
                className: 'wbk-input', value: draft.note,
                placeholder: '可选，例如：生产账号，只读',
                onChange: (event) => setDraft({ ...draft, note: event.target.value }),
              })),
            h(KeysField, { label: '标签' },
              h('input', {
                className: 'wbk-input', value: draft.tags,
                placeholder: '可选，逗号分隔，例如：云, 上传',
                onChange: (event) => setDraft({ ...draft, tags: event.target.value }),
              })),
            h(KeysField, { label: '字段名' },
              h('input', {
                className: 'wbk-input dk-input-mono', value: draft.field,
                placeholder: '可选，例如：ACCESS_KEY_ID（代发请求时作为默认头名）',
                onChange: (event) => setDraft({ ...draft, field: event.target.value }),
              })),
            h(KeysField, { label: '密钥（必填）', hint: '粘贴后页面不回显已保存的值；想看这段草稿可以按住「显示」。' },
              h('div', { className: 'wbk-value-row' },
                h('input', {
                  className: 'wbk-input dk-input-mono', type: revealed ? 'text' : 'password',
                  value: draft.value, placeholder: '粘贴密钥 / Token',
                  autoComplete: 'off', spellCheck: false,
                  onChange: (event) => setDraft({ ...draft, value: event.target.value }),
                }),
                h('button', {
                  className: 'wbk-btn', onClick: () => setRevealed(!revealed), type: 'button',
                }, revealed ? '隐藏' : '显示'),
              )),
          ),
        ) : null,

        dialog && dialog.kind === 'edit' ? h(KeysModal, {
          title: '编辑条目',
          desc: '只改名称 / 用途 / 备注 / 字段，密钥本身不动。',
          onClose: () => setDialog(null),
          footer: [
            h('button', { key: 'cancel', className: 'wbk-btn', onClick: () => setDialog(null) }, '取消'),
            h('button', { key: 'ok', className: 'wbk-btn dk-btn-primary', onClick: submitEdit, disabled: busy },
              busy ? '保存中…' : '保存'),
          ],
        },
          h('div', { className: 'wbk-form' },
            h(KeysField, { label: '名称' },
              h('input', {
                className: 'wbk-input', value: meta.name,
                onChange: (event) => setMeta({ ...meta, name: event.target.value }),
              })),
            h(KeysField, { label: '用途' },
              h('input', {
                className: 'wbk-input', value: meta.purpose,
                onChange: (event) => setMeta({ ...meta, purpose: event.target.value }),
              })),
            h(KeysField, { label: '备注' },
              h('input', {
                className: 'wbk-input', value: meta.note,
                onChange: (event) => setMeta({ ...meta, note: event.target.value }),
              })),
            h(KeysField, { label: '标签' },
              h('input', {
                className: 'wbk-input', value: meta.tags,
                onChange: (event) => setMeta({ ...meta, tags: event.target.value }),
              })),
            h(KeysField, { label: '字段名' },
              h('input', {
                className: 'wbk-input dk-input-mono', value: meta.field,
                onChange: (event) => setMeta({ ...meta, field: event.target.value }),
              })),
          ),
        ) : null,

        dialog && dialog.kind === 'replace' ? h(KeysModal, {
          title: `替换密钥 · ${dialog.item.name}`,
          desc: '输入新的密钥值，旧值会被覆盖作废，页面不会回显。',
          onClose: () => setDialog(null),
          footer: [
            h('button', { key: 'cancel', className: 'wbk-btn', onClick: () => setDialog(null) }, '取消'),
            h('button', { key: 'ok', className: 'wbk-btn dk-btn-primary', onClick: submitReplace, disabled: busy },
              busy ? '保存中…' : '加密保存'),
          ],
        },
          h('div', { className: 'wbk-form' },
            h(KeysField, { label: '新密钥' },
              h('div', { className: 'wbk-value-row' },
                h('input', {
                  className: 'wbk-input dk-input-mono', type: replaceRevealed ? 'text' : 'password',
                  autoFocus: true, value: newValue, placeholder: '粘贴新的密钥',
                  autoComplete: 'off', spellCheck: false,
                  onChange: (event) => setNewValue(event.target.value),
                }),
                h('button', {
                  className: 'wbk-btn', type: 'button',
                  onClick: () => setReplaceRevealed(!replaceRevealed),
                }, replaceRevealed ? '隐藏' : '显示'),
              )),
          ),
        ) : null,

        dialog && dialog.kind === 'delete' ? h(KeysModal, {
          title: `删除「${dialog.item.name}」？`,
          desc: '删除后不能恢复；如果 AI 正在用它，之后的调用会失败。',
          onClose: () => setDialog(null),
          footer: [
            h('button', { key: 'cancel', className: 'wbk-btn', onClick: () => setDialog(null) }, '取消'),
            h('button', {
              key: 'ok', className: 'wbk-btn dk-btn-danger', onClick: () => submitRemove(dialog.item), disabled: busy,
            }, busy ? '删除中…' : '确认删除'),
          ],
        }, null) : null,

        toast ? h('div', { className: 'wbk-toast' }, toast) : null,
      );
    }


    function createApi(ctx) {
      const api = {
        /**
         * Register a workbench view: one full page, one tab in the workbench
         * switcher. The view owns the `main` slot key `id`; pressing its tab
         * selects that key, so the page takes over the central area.
         * Pass `tab: false` to register the page without a tab (the shell itself
         * uses that for its overview, which hangs off the top-bar nav instead).
         * Returns a disposer; a module should keep it inside its own ctx.effect.
         */
        registerView(opts) {
          const { id, title, icon, component, order = 50, subtitle = '', badge, tab = true } = opts || {};
          if (typeof id !== 'string' || id.length === 0) throw new Error('workbench.registerView: string `id` is required');
          if (typeof component !== 'function') throw new Error('workbench.registerView: `component` is required');
          if (id === 'conversation') throw new Error('workbench.registerView: `conversation` is reserved by DSH');
          const label = title || id;
          registry.views.set(id, { id, title: label, subtitle, icon, component, order, badge, tab: tab !== false });
          notify();
          const disposeMain = ctx.slots.inject('main', () => ctx.slots.register({
            name: 'main', key: id,
          }, component));
          return () => {
            try { disposeMain(); } catch (_error) { /* already gone */ }
            registry.views.delete(id);
            notify();
          };
        },

        /** Ask the shell to repaint the switcher (after a view badge changed). */
        refresh() {
          notify();
        },

        /**
         * Contract version this shell implements. Modules check it once in
         * apply() and bail out on a mismatch instead of crashing later on a
         * missing method. Bump only on a breaking change; see docs/SPEC.md.
         */
        apiVersion: 1,

        components: { StatusDot, Card, SectionHeader, EmptyState, Spinner, Button, Field },
        tokens,
      };

      // Deprecated alias kept for modules written against the old contract:
      // a "panel" is just a view now, and the sidebar launcher is gone.
      api.registerPanel = (opts) => api.registerView(opts);
      return api;
    }

    // ---------- settings icon & page ----------
    const SETTINGS_VIEW_ID = 'workbench-settings';

    // A panel with its own tab strip: the workbench's mark, distinct from the
    // native "More" grid (four squares) so the two do not read alike.
    function IconWorkbenchTabs(props) {
      const size = props.size || 20;
      return h('svg', { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': true, fill: 'none' },
        h('rect', { x: 3.5, y: 4.5, width: 17, height: 15, rx: 2.5, stroke: 'currentColor', strokeWidth: 1.5 }),
        h('path', { d: 'M3.5 9.2h17', stroke: 'currentColor', strokeWidth: 1.4 }),
        h('circle', { cx: 6.4, cy: 6.85, r: 0.85, fill: 'currentColor' }),
        h('circle', { cx: 9.4, cy: 6.85, r: 0.85, fill: 'currentColor' }),
        h('path', { d: 'M6.2 13.2h5.6M6.2 16h8.4', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' }),
      );
    }

    function IconSettings(props) {
      const size = props.size || 20;
      return h('svg', { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': true, fill: 'none' },
        h('circle', { cx: 12, cy: 12, r: 3.2, stroke: 'currentColor', strokeWidth: 1.5 }),
        h('path', {
          d: 'M19.4 13.5a7.7 7.7 0 0 0 0-3l1.7-1.2-1.9-3.3-2 .8a7.6 7.6 0 0 0-2.6-1.5L14.3 3h-3.8l-.3 2.3a7.6 7.6 0 0 0-2.6 1.5l-2-.8-1.9 3.3 1.7 1.2a7.7 7.7 0 0 0 0 3l-1.7 1.2 1.9 3.3 2-.8a7.6 7.6 0 0 0 2.6 1.5l.3 2.3h3.8l.3-2.3a7.6 7.6 0 0 0 2.6-1.5l2 .8 1.9-3.3z',
          stroke: 'currentColor', strokeWidth: 1.4, strokeLinejoin: 'round',
        }),
      );
    }

    // ---------- overview page ----------
    function WorkbenchOverview() {
      const reg = useRegistry();
      const views = Array.from(reg.views.values())
        .filter((item) => item.tab !== false)
        .sort((a, b) => a.order - b.order);

      const viewRow = (item) => h('div', {
        key: item.id,
        style: {
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '10px 14px', borderBottom: '1px solid ' + tokens.border1,
        },
      },
        h('div', { style: { width: 22, height: 22, color: tokens.labelSecondary, flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center' } },
          item.icon ? h(item.icon, { size: 18, active: false }) : null),
        h('div', { style: { flex: '1 1 auto', minWidth: 0 } },
          h('div', { style: { fontWeight: 550, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, item.title),
          h('div', { style: { fontSize: 11, color: tokens.labelSecondary } }, '视图 · ' + item.id),
        ),
        h(Button, {
          small: true,
          variant: 'ghost',
          onClick: () => openView(item.id),
        }, '打开'),
      );

      return h('div', {
        style: {
          padding: '24px 28px', maxWidth: 920, margin: '0 auto', height: '100%',
          boxSizing: 'border-box', overflowY: 'auto',
          color: tokens.label, background: tokens.bgBase,
        },
      },
        h('h2', { style: { margin: '0 0 4px', fontSize: 20, fontWeight: 650 } }, '工作台总览'),
        h('div', { style: { fontSize: 13, color: tokens.labelSecondary, marginBottom: 20 } },
          '已接入 ' + views.length + ' 个视图'),

        h('div', null,
          h(SectionHeader, { title: '视图', subtitle: '工作台切换页里的页面；每个模块对应一个页面' }),
          h(Card, null,
            views.length === 0
              ? h(EmptyState, { text: '还没有模块注册视图。\n模块会话按《工作台模块规范》接入后会出现在这里。' })
              : views.map(viewRow),
          ),
        ),
      );
    }

    // ────────────────────────── top bar (stage 1) ──────────────────────────
    const TOPBAR_HEIGHT = 102;

    // ---------- settings page ----------
    // Reachable from the gear in the system bar. Two jobs: turn the shell's own
    // extras on or off, and show which modules registered a page.
    function WorkbenchSettings() {
      const enabled = useFeatures();
      const reg = useRegistry();
      const placed = usePlacement();
      const ordered = useOrder();
      const nativeItems = useNativeEntries();
      // Only tabbed modules belong here: the shell's own overview and this
      // settings page live in the system bar, not in the module row.
      const views = Array.from(reg.views.values())
        .filter((item) => item.tab !== false)
        .sort((a, b) => a.order - b.order);
      const viewRows = applyOrder(ordered, views, (item) => 'view:' + item.id);
      const listRef = React.useRef(null);

      // Drag a placement row to reorder it. Pointer-driven, not HTML5 drag: the
      // row is lifted out with position:fixed, a placeholder keeps its slot,
      // the other rows animate out of the way, and the release order is saved.
      React.useEffect(function () {
        const list = listRef.current;
        if (!list) return undefined;
        let card = null;
        let placeholder = null;
        let snapshot = [];
        let offsetX = 0;
        let offsetY = 0;

        function liveRows() {
          return Array.prototype.slice.call(
            list.querySelectorAll('.wb-placement-row:not(.dragging):not(.placeholder)'),
          );
        }

        function start(event) {
          if (event.button !== 0 || !event.target.closest) return;
          if (!event.target.closest('.wb-drag-grip')) return;
          const target = event.target.closest('[data-placement-key]');
          if (!target) return;
          event.preventDefault();
          const rect = target.getBoundingClientRect();
          offsetX = event.clientX - rect.left;
          offsetY = event.clientY - rect.top;
          card = target;
          card.classList.add('dragging');
          card.style.left = rect.left + 'px';
          card.style.top = rect.top + 'px';
          card.style.width = rect.width + 'px';
          card.style.height = rect.height + 'px';
          placeholder = document.createElement('div');
          placeholder.className = 'wb-placement-row placeholder';
          placeholder.style.height = rect.height + 'px';
          list.insertBefore(placeholder, card);
          snapshot = liveRows().map(function (row) {
            const r = row.getBoundingClientRect();
            return { el: row, mid: r.top + r.height / 2 };
          });
          document.addEventListener('pointermove', move);
          document.addEventListener('pointerup', end);
          document.addEventListener('pointercancel', end);
        }

        function move(event) {
          if (!card) return;
          card.style.left = event.clientX - offsetX + 'px';
          card.style.top = event.clientY - offsetY + 'px';
          let after = null;
          for (let i = 0; i < snapshot.length; i += 1) {
            if (event.clientY < snapshot[i].mid + 4) { after = snapshot[i].el; break; }
          }
          if (placeholder.nextElementSibling === after) return;
          const others = liveRows();
          const before = others.map(function (row) {
            return { el: row, top: row.getBoundingClientRect().top };
          });
          if (after) list.insertBefore(placeholder, after);
          else list.appendChild(placeholder);
          before.forEach(function (item) {
            const delta = item.top - item.el.getBoundingClientRect().top;
            if (!delta) return;
            if (item.el._wbFlip) item.el._wbFlip.cancel();
            item.el._wbFlip = item.el.animate(
              [{ transform: 'translateY(' + delta + 'px)' }, { transform: 'translateY(0px)' }],
              { duration: 200, easing: 'cubic-bezier(.2,.8,.25,1)' },
            );
          });
        }

        function end() {
          if (!card) return;
          placeholder.parentNode.insertBefore(card, placeholder);
          placeholder.parentNode.removeChild(placeholder);
          placeholder = null;
          card.style.left = '';
          card.style.top = '';
          card.style.width = '';
          card.style.height = '';
          card.classList.remove('dragging');
          card = null;
          document.removeEventListener('pointermove', move);
          document.removeEventListener('pointerup', end);
          document.removeEventListener('pointercancel', end);
          order.set(liveRows().map(function (row) {
            return row.getAttribute('data-placement-key');
          }));
        }

        list.addEventListener('pointerdown', start);
        return function () {
          list.removeEventListener('pointerdown', start);
          document.removeEventListener('pointermove', move);
          document.removeEventListener('pointerup', end);
          document.removeEventListener('pointercancel', end);
        };
      }, []);

      function toggleRow(key) {
        const meta = FEATURE_LABELS[key];
        const on = enabled[key];
        return h('div', {
          key,
          style: {
            display: 'flex', alignItems: 'center', gap: 14,
            padding: '12px 14px', borderBottom: '1px solid ' + tokens.border1,
          },
        },
          h('div', { style: { flex: '1 1 auto', minWidth: 0 } },
            h('div', { style: { fontWeight: 550 } }, meta.title),
            h('div', { style: { fontSize: 11, color: tokens.labelSecondary } }, meta.hint),
          ),
          h('button', {
            type: 'button',
            role: 'switch',
            'aria-checked': on ? 'true' : 'false',
            'aria-label': meta.title,
            onClick: () => features.set(key, !on),
            style: {
              position: 'relative', width: 40, height: 22, borderRadius: 999,
              border: '1px solid ' + (on ? 'var(--dsw-alias-brand-primary)' : tokens.border2),
              background: on ? 'var(--dsw-alias-brand-primary)' : tokens.bgLayer2,
              cursor: 'pointer', flex: '0 0 auto', padding: 0,
              transition: 'background .15s, border-color .15s',
            },
          },
            h('span', {
              'aria-hidden': true,
              style: {
                position: 'absolute', top: 2, left: on ? 20 : 2,
                width: 16, height: 16, borderRadius: '50%',
                background: on ? 'var(--dsw-alias-bg-base)' : 'var(--dsw-alias-label-secondary)',
                transition: 'left .15s',
              },
            }),
          ),
        );
      }

      function viewRow(item) {
        return h('div', {
          key: item.id,
          style: {
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '10px 14px', borderBottom: '1px solid ' + tokens.border1,
          },
        },
          h('div', { style: { width: 22, height: 22, color: tokens.labelSecondary, flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center' } },
            item.icon ? h(item.icon, { size: 18, active: false }) : null),
          h('div', { style: { flex: '1 1 auto', minWidth: 0 } },
            h('div', { style: { fontWeight: 550, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, item.title),
            h('div', { style: { fontSize: 11, color: tokens.labelSecondary } },
              (item.tab === false ? '无标签页 · ' : '标签页 · ') + item.id + ' · order ' + item.order),
          ),
        );
      }

      // Where an entry shows: the system bar, the module row, or nowhere.
      const PLACEMENT_CHOICES = [
        { id: 'system', label: '系统栏', hint: '顶部第一行' },
        { id: 'modules', label: '模块栏', hint: '顶部第二行（标签）' },
        { id: 'hidden', label: '隐藏', hint: '两处都不显示' },
      ];

      function placementRow(key, title, iconNode, fallback) {
        const value = placed[key] || fallback;
        return h('div', {
          key,
          className: 'wb-placement-row',
          'data-placement-key': key,
          style: { display: 'flex', alignItems: 'center', gap: 10, padding: '9px 14px', borderBottom: '1px solid ' + tokens.border1 },
        },
          h('span', { className: 'wb-drag-grip', title: '拖动调整顺序', 'aria-hidden': true }, '⠿'),
          h('div', { style: { width: 22, height: 22, color: tokens.labelSecondary, flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center' } }, iconNode),
          h('div', { style: { flex: '1 1 auto', minWidth: 0, fontWeight: 550, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, title),
          h('div', { style: { display: 'flex', gap: 4, flex: '0 0 auto' } },
            PLACEMENT_CHOICES.map(function (choice) {
              const on = choice.id === value;
              return h('button', {
                key: choice.id,
                type: 'button',
                title: choice.hint,
                'aria-pressed': on ? 'true' : 'false',
                onClick: function () { placement.set(key, choice.id); },
                style: {
                  height: 24, padding: '0 9px', borderRadius: 6, fontSize: 11,
                  border: '1px solid ' + (on ? 'var(--dsw-alias-brand-primary)' : tokens.border2),
                  background: on ? 'var(--dsw-alias-brand-primary)' : 'transparent',
                  color: on ? 'var(--dsw-alias-bg-base)' : tokens.labelSecondary,
                  cursor: 'pointer', transition: 'background .12s, color .12s, border-color .12s',
                },
              }, choice.label);
            }),
          ),
        );
      }

      const nativeRows = applyOrder(ordered, nativeItems, (item) => 'native:' + item.label);
      const rows = []
        .concat(nativeRows.map(function (item) {
          return placementRow(
            'native:' + item.label,
            item.label,
            item.html ? h('span', { style: { display: 'inline-flex', width: 17, height: 17 }, dangerouslySetInnerHTML: { __html: item.html } }) : null,
            'system',
          );
        }))
        .concat(viewRows.map(function (item) {
          return placementRow(
            'view:' + item.id,
            item.title,
            item.icon ? h(item.icon, { size: 17, active: false }) : null,
            'modules',
          );
        }));

      return h('div', { className: 'wb-settings-page' },
        h('div', { className: 'wb-settings-head' },
          h('h2', { style: { margin: '0 0 4px', fontSize: 20, fontWeight: 650 } }, '工作台设置'),
          h('div', { style: { fontSize: 13, color: tokens.labelSecondary } },
            '只想要导航分层的话，功能开关都可以关掉，交给别的插件。'),
        ),
        h('div', { className: 'wb-settings-grid' },
          h('div', null,
            h(SectionHeader, { title: '功能', subtitle: '外壳自带、可以单独关闭的额外功能' }),
            h(Card, null, FEATURE_KEYS.map(toggleRow)),
          ),
          h('div', null,
            h(SectionHeader, { title: '已注册的模块', subtitle: '模块注册的页面；默认出现在第二行，位置可在下面调整' }),
            h(Card, null,
              viewRows.length === 0
                ? h(EmptyState, { text: '还没有模块注册页面。' })
                : viewRows.map(viewRow),
            ),
          ),
          h('div', { className: 'wb-settings-wide' },
            h(SectionHeader, { title: '栏位分配', subtitle: '拖动行首的手柄调整顺序；这个顺序就是系统栏与模块栏的显示顺序' }),
            h(Card, null,
              h('div', { ref: listRef, className: 'wb-placement-list' },
                rows.length === 0
                  ? h(EmptyState, { text: '还没有可分配的项目。' })
                  : rows,
              ),
            ),
            h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 } },
              h(Button, { small: true, variant: 'ghost', onClick: () => { order.clear(); } }, '恢复默认顺序'),
              h(Button, { small: true, variant: 'ghost', onClick: () => { placement.clear(); order.clear(); } }, '全部恢复默认'),
            ),
          ),
        ),
      );
    }

    async function restartDsh() {
      try {
        const res = await fetch('/wb/workbench/restart', { method: 'POST' });
        const json = await res.json().catch(() => null);
        if (json && json.ok === false) {
          window.alert(json.hint || '这台机器上没有可用的重启管理器，请手动重启 DSH Web。');
        }
      } catch (_error) {
        /* offline: nothing to do */
      }
    }

    function createBalanceStore(ctx) {
      // `state` must be REPLACED on every write: useSyncExternalStore compares
      // getSnapshot() results with Object.is, so mutating the same object in place
      // makes React think nothing changed and the chip never repaints.
      let state = { phase: 'loading', amount: null, error: null, updatedAt: 0 };
      const listeners = new Set();
      let inflight = null;
      let timer = null;
      const emit = () => listeners.forEach((fn) => fn());
      const set = (next) => { state = { ...state, ...next }; emit(); };
      function refresh() {
        if (inflight) return inflight;
        const remote = typeof ctx.get === 'function' ? ctx.get('remote') : ctx.remote;
        const account = remote && remote.account;
        if (!account || typeof account.getBalance !== 'function') {
          set({ phase: 'failed', error: 'account 服务不可用' });
          return null;
        }
        const meta = { version: '1.0.0', locale: 'zh-CN', timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60 };
        inflight = account.getBalance(meta)
          .then((result) => {
            if (!result || result.ok !== true) throw new Error('余额读取被拒绝');
            const value = result.value;
            if (!value || value.status !== 'ready') throw new Error('余额不可用');
            const wallets = Array.isArray(value.value) ? value.value : [];
            const wallet = wallets.find((w) => w && w.currency === 'CNY') || wallets[0] || null;
            set({ phase: 'ready', amount: wallet ? Number(wallet.balance) : null, error: null, updatedAt: Date.now() });
          })
          .catch((err) => {
            set({ phase: state.phase === 'ready' ? 'stale' : 'failed', error: String((err && err.message) || err) });
          })
          .finally(() => { inflight = null; });
        return inflight;
      }
      return {
        refresh,
        start() { refresh(); timer = setInterval(() => { if (document.hidden !== true) refresh(); }, 5000); },
        stop() { if (timer) clearInterval(timer); timer = null; },
        subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
        getSnapshot() { return state; },
      };
    }

    function createAccountStore(ctx) {
      // Same rule as the balance store: replace the snapshot, never mutate it.
      let state = { phase: 'loading', name: null, avatar: null, error: null };
      const listeners = new Set();
      let inflight = null;
      const emit = () => listeners.forEach((fn) => fn());
      const set = (next) => { state = { ...state, ...next }; emit(); };
      function refresh() {
        if (inflight) return inflight;
        const account = ctx.remote && ctx.remote.account;
        if (!account || typeof account.getProfile !== 'function') { set({ phase: 'failed' }); return null; }
        const meta = { version: '1.0.0', locale: 'zh-CN', timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60 };
        inflight = account.getProfile(meta)
          .then((result) => {
            if (result && result.ok && result.value && result.value.status === 'ready') {
              const p = result.value.value;
              set({ phase: 'ready', name: p.name || p.contact || '已登录', avatar: p.avatarUrl || null, error: null });
            } else {
              set({ phase: 'failed', error: 'profile 不可用' });
            }
          })
          .catch((err) => set({ phase: 'failed', error: String((err && err.message) || err) }))
          .finally(() => { inflight = null; });
        return inflight;
      }
      return {
        refresh,
        start() { refresh(); },
        stop() {},
        subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
        getSnapshot() { return state; },
      };
    }

    function balanceTone(amount) {
      if (typeof amount !== 'number' || !isFinite(amount)) return 'muted';
      if (amount > 100) return 'green';
      if (amount >= 10) return 'amber';
      return 'red';
    }

    // Linear icons for the top bar / workspaces.
    const BRAND_PATH = 'M48.8354 10.0479C48.3232 9.79199 48.1025 10.2798 47.8032 10.5278C47.7007 10.6079 47.6143 10.7119 47.5273 10.8076C46.7793 11.624 45.9048 12.1597 44.7622 12.0957C43.0923 12 41.666 12.5356 40.4058 13.8398C40.1377 12.2319 39.2476 11.272 37.8926 10.6558C37.1836 10.3359 36.4668 10.0156 35.9702 9.31982C35.6235 8.82373 35.5293 8.27197 35.356 7.72754C35.2456 7.3999 35.1353 7.06396 34.7651 7.00781C34.3633 6.94385 34.2056 7.2876 34.0479 7.57568C33.418 8.75195 33.1733 10.0479 33.1973 11.3599C33.2524 14.312 34.4736 16.6641 36.8999 18.3359C37.1758 18.5278 37.2466 18.7197 37.1597 19C36.9946 19.5757 36.7974 20.1357 36.624 20.7119C36.5137 21.0801 36.3486 21.1597 35.9624 21C34.6309 20.4321 33.481 19.5918 32.4644 18.5757C30.7393 16.8721 29.1792 14.9917 27.2334 13.52C26.7764 13.1758 26.3193 12.856 25.8467 12.5518C23.8618 10.584 26.1069 8.96777 26.627 8.77588C27.1704 8.57568 26.8159 7.8877 25.0591 7.896C23.3022 7.90381 21.6953 8.50391 19.647 9.30371C19.3477 9.42383 19.0322 9.51172 18.7095 9.58398C16.8501 9.22363 14.9199 9.14355 12.9033 9.37598C9.10596 9.80762 6.07275 11.6396 3.84326 14.7681C1.16455 18.5278 0.53418 22.7998 1.30664 27.2559C2.11768 31.9521 4.46582 35.8398 8.07373 38.8799C11.8159 42.0322 16.1255 43.5762 21.041 43.2803C24.0269 43.104 27.3516 42.6963 31.1016 39.4561C32.0469 39.936 33.0396 40.1279 34.686 40.272C35.9546 40.3921 37.1758 40.208 38.1211 40.0078C39.6021 39.688 39.4995 38.2881 38.9639 38.0322C34.623 35.9678 35.5762 36.8081 34.71 36.1279C36.9155 33.4639 40.2402 30.6958 41.54 21.728C41.6426 21.0161 41.5557 20.5679 41.54 19.9917C41.5322 19.6396 41.6108 19.5039 42.0049 19.4639C43.0923 19.3359 44.1479 19.0317 45.1167 18.4878C47.9292 16.9199 49.064 14.3438 49.3315 11.2559C49.3711 10.7837 49.3237 10.2959 48.8354 10.0479ZM24.3262 37.8398C20.1196 34.4639 18.0791 33.3521 17.2358 33.3999C16.4482 33.4482 16.5898 34.3682 16.7632 34.9678C16.9443 35.5601 17.1812 35.9683 17.5117 36.4878C17.7402 36.832 17.8979 37.3442 17.2832 37.728C15.9282 38.584 13.5728 37.4399 13.4624 37.3838C10.7207 35.7358 8.42822 33.5601 6.81348 30.584C5.25342 27.7197 4.34766 24.6479 4.19775 21.3677C4.1582 20.5757 4.38672 20.2959 5.15869 20.1519C6.17529 19.96 7.22314 19.9199 8.23926 20.0718C12.5327 20.7119 16.1885 22.6719 19.2529 25.7759C21.002 27.5439 22.3252 29.6558 23.6885 31.7202C25.1377 33.9121 26.6978 36 28.6831 37.7119C29.3843 38.312 29.9434 38.7681 30.479 39.104C28.8643 39.2881 26.1699 39.3281 24.3262 37.8398ZM26.3433 24.6001C26.3433 24.248 26.6191 23.9678 26.9658 23.9678C27.0444 23.9678 27.1152 23.9839 27.1782 24.0078C27.2651 24.04 27.3438 24.0879 27.4067 24.1602C27.5171 24.272 27.5801 24.4321 27.5801 24.6001C27.5801 24.9521 27.3042 25.2319 26.9575 25.2319C26.6108 25.2319 26.3433 24.9521 26.3433 24.6001ZM32.6064 27.8799C32.2046 28.0479 31.8027 28.1919 31.4165 28.208C30.8179 28.2397 30.1641 27.9922 29.8096 27.688C29.2583 27.2158 28.8643 26.9521 28.6987 26.1279C28.6279 25.7759 28.6675 25.2319 28.7305 24.9199C28.8721 24.248 28.7144 23.8159 28.2495 23.4238C27.8716 23.104 27.3911 23.0161 26.8633 23.0161C26.666 23.0161 26.4849 22.9277 26.3511 22.856C26.1304 22.7441 25.9492 22.4639 26.1226 22.1201C26.1777 22.0078 26.4458 21.7358 26.5088 21.688C27.2256 21.272 28.0527 21.4077 28.8169 21.7197C29.5259 22.0161 30.0615 22.5601 30.834 23.3281C31.6216 24.2559 31.7632 24.5117 32.2124 25.208C32.5669 25.752 32.8901 26.312 33.1104 26.9521C33.2446 27.3521 33.0713 27.6802 32.6064 27.8799Z';
    function IconBrand(props) {
      const s = props.size || 20;
      return h('svg', { viewBox: '0 0 50 50', width: s, height: s, fill: 'none', 'aria-hidden': true },
        h('path', { d: BRAND_PATH, fill: '#4D6BFE' }),
      );
    }
    function IconGrid(props) {
      const s = props.size || 18;
      return h('svg', { viewBox: '0 0 24 24', width: s, height: s, fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round' }));
    }
    function IconPlugins(props) {
      const s = props.size || 18;
      return h('svg', { viewBox: '0 0 24 24', width: s, height: s, fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z', stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round' }));
    }
    function IconClock(props) {
      const s = props.size || 18;
      return h('svg', { viewBox: '0 0 24 24', width: s, height: s, fill: 'none', 'aria-hidden': true },
        h('circle', { cx: 12, cy: 12, r: 8, stroke: 'currentColor', strokeWidth: 1.6 }),
        h('path', { d: 'M12 7.5V12l3 2', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }));
    }
    function IconRestart(props) {
      const s = props.size || 16;
      return h('svg', { viewBox: '0 0 24 24', width: s, height: s, fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }));
    }
    function IconChat(props) {
      const s = props.size || 16;
      return h('svg', { viewBox: '0 0 24 24', width: s, height: s, fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-4 3.5V6z', stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round' }));
    }

    // ---------- theme switcher ----------
    // The palette is per window, not a shared preference. DSH keeps the theme in
    // the Host settings document, so `theme.setTheme()` writes one value that
    // every open window adopts: switching a color here used to repaint every
    // tab, and an agent testing palettes in a headless browser repainted the
    // user's window too. This switches the local DOM instead — the
    // `data-ds-dark-theme` body attribute plus the paper token layer — and
    // remembers the choice in localStorage. Other windows keep their own.
    const SCHEME_KEY = 'dsh-workbench:scheme';
    const LEGACY_PAPER_KEY = 'dsh-workbench:paper';
    const PAPER_TOKENS = {
      // Full light-palette -> paper mapping (generated by tools/gen-paper-tokens.cjs).
      // Every surface/overlay/line token the light palette uses is remapped so
      // no light-theme grey leaks through on the paper sheet; brand/status
      // colours and dark-on-dark text stay untouched.
      '--dsw-alias-bg-base': '#f7f3ea',
      '--dsw-alias-bg-document-preview': '#f2ece0',
      '--dsw-alias-bg-layer-1': '#f7f3ea',
      '--dsw-alias-bg-layer-2': '#f7f3ea',
      '--dsw-alias-bg-layer-3': '#f7f3ea',
      '--dsw-alias-bg-mask-1': '#0000003d',
      '--dsw-alias-bg-mask-2': '#0000001f',
      '--dsw-alias-bg-mask-3': '#0000007a',
      '--dsw-alias-bg-mask-drop': '#faf5e9b3',
      '--dsw-alias-bg-mask-photo': '#000000e0',
      '--dsw-alias-bg-module-platform': '#f2ece0',
      '--dsw-alias-bg-multi-select': '#f2ece0',
      '--dsw-alias-bg-overlay': '#ece5d6',
      '--dsw-alias-bg-skeleton': '#3b342a0a',
      '--dsw-alias-border-inverted': '#0000',
      '--dsw-alias-border-inverted2': '#0000',
      '--dsw-alias-border-l1': '#d8cfba',
      '--dsw-alias-border-l2': '#c6bba2',
      '--dsw-alias-border-l3': '#3b342a1f',
      '--dsw-alias-border-l4': '#3b342a29',
      '--dsw-alias-border-selected': '#c6bba2',
      '--dsw-alias-brand-primary': '#3b342a',
      '--dsw-alias-brand-primary-invert': '#3b342a',
      '--dsw-alias-brand-text': '#3b342a',
      '--dsw-alias-button-contrast-fill': '#6f6557',
      '--dsw-alias-button-elevated-fill': '#f7f3ea',
      '--dsw-alias-button-floating-fill': '#f7f3ea',
      '--dsw-alias-button-floating-hover': '#f2ece0',
      '--dsw-alias-button-ghost-active-border': '#c6bba2',
      '--dsw-alias-button-ghost-active-fill': '#f2ece0',
      '--dsw-alias-button-ghost-active-hover': '#ece5d6',
      '--dsw-alias-button-primary-dimmed': '#f2ece0',
      '--dsw-alias-button-primary-fill': '#3b342a',
      '--dsw-alias-button-primary-hover': '#4f473a',
      '--dsw-alias-card-fill': '#f7f3ea',
      '--dsw-alias-card-fill-hover': '#f2ece0',
      '--dsw-alias-card-tile-fill': '#f7f3ea',
      '--dsw-alias-chart-system': '#ece5d6',
      '--dsw-alias-file-diff-added-bg': '#e6f1e0',
      '--dsw-alias-file-diff-added-gutter': '#eef6e6',
      '--dsw-alias-file-diff-deleted-bg': '#f6e3d9',
      '--dsw-alias-file-diff-deleted-gutter': '#fbf0ea',
      '--dsw-alias-hovercard-label-primary': '#ffffff',
      '--dsw-alias-hovercard-label-secondary': '#cfd3d6',
      '--dsw-alias-hovercard-label-tertiary': '#adb2b8',
      '--dsw-alias-illustration-background': '#f7f3ea',
      '--dsw-alias-illustration-backing': '#c6bba2',
      '--dsw-alias-illustration-detail': '#c6bba2',
      '--dsw-alias-illustration-inset': '#f2ece0',
      '--dsw-alias-illustration-shadow': '#f2ece0',
      '--dsw-alias-illustration-surface': '#f2ece0',
      '--dsw-alias-interactive-bg-active': '#3b342a1a',
      '--dsw-alias-interactive-bg-hover': '#3b342a0f',
      '--dsw-alias-interactive-bg-hover-accent': '#8a6a4524',
      '--dsw-alias-interactive-bg-hover-danger': '#a34a3c0d',
      '--dsw-alias-interactive-bg-hover-solid': '#f2ece0',
      '--dsw-alias-json-tree-icon': '#a49a89',
      '--dsw-alias-label-caption': '#a49a89',
      '--dsw-alias-label-dimmed': '#d8cfba',
      '--dsw-alias-label-document-preview': '#a49a89',
      '--dsw-alias-label-on-color': '#ffffff',
      '--dsw-alias-label-primary': '#3b342a',
      '--dsw-alias-label-primary-bluish': '#4f473a',
      '--dsw-alias-label-primary-dimmed': '#3b342a',
      '--dsw-alias-label-primary-foreground': '#ffffff',
      '--dsw-alias-label-primary-inverted': '#f7f3ea',
      '--dsw-alias-label-secondary': '#6f6557',
      '--dsw-alias-label-shimmer': '#3b342a',
      '--dsw-alias-label-tertiary': '#8a7f6e',
      '--dsw-alias-markdown-citation': '#f4eee1',
      '--dsw-alias-markdown-code-block': '#f4eee1',
      '--dsw-alias-markdown-code-block-banner': '#f4eee1',
      '--dsw-alias-markdown-code-segment-selected': '#f7f3ea',
      '--dsw-alias-markdown-code-segment-unselected': '#f2ece0',
      '--dsw-alias-markdown-inline-code': '#f4eee1',
      '--dsw-alias-markdown-placeholder': '#f7f3ea',
      '--dsw-alias-markdown-tag': '#f7f3ea',
      '--dsw-alias-menu-group-header-fill': '#f2ece0f0',
      '--dsw-alias-menu-icon': '#4f473a',
      '--dsw-alias-onboarding-card-fill': '#fbf6ec',
      '--dsw-alias-onboarding-secondary-fill': '#fbf6ec',
      '--dsw-alias-scrollbar-bg-l1': '#d8cfba',
      '--dsw-alias-scrollbar-bg-l2': '#d8cfba',
      '--dsw-alias-scrollbar-hover-l1': '#c6bba2',
      '--dsw-alias-scrollbar-hover-l2': '#c6bba2',
      '--dsw-alias-settings-card-fill': '#f7f3ea',
      '--dsw-alias-settings-card-stroke': '#c6bba2',
      '--dsw-alias-state-business-tertiary': '#f1e9da',
      '--dsw-alias-state-idle-primary': '#d8cfba',
      '--dsw-alias-state-success-tertiary': '#e9f1e2',
      '--dsw-alias-state-warn-tertiary': '#f5ecdd',
      '--dsw-alias-switch-thumb': '#fbf6ec',
      '--dsw-alias-toast-label': '#ffffff',
      '--dsw-alias-tooltip-label': '#ffffff',
      '--dsw-alias-turn-trigger-bg': '#f7f3ea',
      '--dsw-alias-turn-trigger-bg-hover': '#3b342a0f',
      '--dsw-specific-bubble': '#f2ecdf',
      '--dsw-specific-bubble-highlight': '#e9dfcb',
      '--dsw-specific-guide-hero': '#ece5d6',
      '--dsw-specific-input-major': '#f7f3ea',
      '--dsw-specific-login-input': '#f7f3ea',
      '--dsw-specific-menu': '#f8f3e8b3',
      '--dsw-specific-selector': '#f2ece0',
      '--dsw-specific-sidebar-fill': '#f7f3ea',
      '--dsw-menu-surface-fill': '#f7f3eab3',
      '--dsw-specific-sidebar-glass-fill': '#fbf6ec8c',
      '--dsw-specific-sidebar-glass-hover': '#fbf6ec4d',
      '--dsw-specific-sidebar-nav-item-active': '#efe9db',
      '--dsw-specific-sidebar-nav-item-active-accent': '#f1e9da',
      '--dsw-specific-sidebar-tint': '#f7f3ea',
      '--dsw-specific-tip': '#f2ece0',
      '--dsw-static-amber-100': '#f5ecdd',
      '--dsw-static-blue-100': '#efe6d4',
      '--dsw-static-blue-300': '#c6bba2',
      '--dsw-static-blue-50': '#f7f2e7',
      '--dsw-static-blue-50p': '#f5efdf',
      '--dsw-static-blue-75': '#f4edde',
      '--dsw-static-deepseek-100': '#efe6d4',
      '--dsw-static-deepseek-200': '#e9dfcb',
      '--dsw-static-deepseek-300': '#d8cfba',
      '--dsw-static-deepseek-400': '#8a6a45',
      '--dsw-static-deepseek-50': '#f1e9da',
      '--dsw-static-green-100': '#e9f1e2',
      '--dsw-static-neutral-00': '#f7f3ea',
      '--dsw-static-neutral-100': '#f7f3ea',
      '--dsw-static-neutral-150': '#f7f3ea',
      '--dsw-static-neutral-200': '#ece5d6',
      '--dsw-static-neutral-250': '#d8cfba',
      '--dsw-static-neutral-300': '#d8cfba',
      '--dsw-static-neutral-400': '#a49a89',
      '--dsw-static-neutral-50': '#f7f3ea',
      '--dsw-static-neutral-500': '#8a7f6e',
      '--dsw-static-neutral-550': '#8a7f6e',
      '--dsw-static-neutral-600': '#7d7262',
      '--dsw-static-neutral-700': '#6f6557',
      '--dsw-static-neutral-bluish-00': '#f7f3ea',
      '--dsw-static-neutral-bluish-100': '#f7f3ea',
      '--dsw-static-neutral-bluish-150': '#ece5d6',
      '--dsw-static-neutral-bluish-200': '#ece5d6',
      '--dsw-static-neutral-bluish-300': '#d8cfba',
      '--dsw-static-neutral-bluish-310': '#d8cfba',
      '--dsw-static-neutral-bluish-400': '#a49a89',
      '--dsw-static-neutral-bluish-50': '#f7f3ea',
      '--dsw-static-neutral-bluish-500': '#8a7f6e',
      '--dsw-static-neutral-bluish-55': '#f7f3ea',
      '--dsw-static-neutral-bluish-60': '#f7f3ea',
      '--dsw-static-neutral-bluish-600': '#7d7262',
      '--dsw-static-neutral-bluish-700': '#6f6557',
      '--dsw-static-neutral-bluish-75': '#f7f3ea',
      '--dsw-static-neutral-bluish-750': '#4f473a',
      '--dsw-static-neutral-bluish-800': '#3b342a',
      '--dsw-static-neutral-bluish-90': '#f7f3ea',
      '--dsw-static-red-100': '#f6e3d9',
      '--dsw-static-red-50': '#faf0e9',
      '--dsw-static-violet-400': '#a8875c',
    };

    // Paper-only rules the token layer cannot express. The light palette's
    // ordering is: page (darker sheet) -> cards brighter on top -> controls
    // and selected states one step darker. Every rule below keeps that order
    // and re-declares :hover so the !important backgrounds don't eat the
    // hover feedback.
    // Paper-only rules. Light palette facts (measured): page #fff, layer
    // fills #fff (== page), card fill #fafafa (near page), selected/controls
    // #f5f6f7. Paper keeps the same order: page #f7f3ea, cards fill with the
    // page colour, hover/selected go one step darker (#f2ece0).
    const PAPER_RULES = `
body[data-wb-paper="1"] .VOzbGW_panel { background: #f7f3ea !important; }
body[data-wb-paper="1"] .rtSEdW_card { border-width: 1px; background: #f7f3ea !important; }
body[data-wb-paper="1"] .rtSEdW_card:hover { background: #f2ece0 !important; }
body[data-wb-paper="1"] .rtSEdW_cardActive,
body[data-wb-paper="1"] .rtSEdW_cardActive:hover { border-color: #c6bba2 !important; background: #f2ece0 !important; }
body[data-wb-paper="1"] .rtSEdW_cardMain,
body[data-wb-paper="1"] .rtSEdW_cardHead,
body[data-wb-paper="1"] .rtSEdW_cardIdentity,
body[data-wb-paper="1"] .rtSEdW_cardId,
body[data-wb-paper="1"] .rtSEdW_cardDesc,
body[data-wb-paper="1"] .rtSEdW_cardHelp,
body[data-wb-paper="1"] .rtSEdW_cardFoot { background: transparent !important; }
body[data-wb-paper="1"] .uV2eYG_card { background: #f7f3ea !important; }
body[data-wb-paper="1"] ._8HJdBW_themeCube { border-width: 1px; background: #f7f3ea !important; }
body[data-wb-paper="1"] ._8HJdBW_themeCube:hover { background: #f2ece0 !important; }
body[data-wb-paper="1"] ._8HJdBW_themeCube._8HJdBW_selected,
body[data-wb-paper="1"] ._8HJdBW_themeCube._8HJdBW_selected:hover { background: #f2ece0 !important; }
body[data-wb-paper="1"] .qSYn7G_card { background: #f7f3ea !important; }
body[data-wb-paper="1"] .qSYn7G_cards,
body[data-wb-paper="1"] .qSYn7G_cardDescription,
body[data-wb-paper="1"] .qSYn7G_cardMeta,
body[data-wb-paper="1"] .qSYn7G_cardMainRow,
body[data-wb-paper="1"] .qSYn7G_cardTitle,
body[data-wb-paper="1"] .qSYn7G_cardTrailing { background: transparent !important; }

body[data-wb-paper="1"] .qSYn7G_cardContent { background: transparent !important; }
body[data-wb-paper="1"] .qSYn7G_card:hover,
body[data-wb-paper="1"] .qSYn7G_card:hover .qSYn7G_cardContent { background: #f2ece0 !important; }
body[data-wb-paper="1"] .X_2TxG_card,
body[data-wb-paper="1"] .X_2TxG_cardHead,
body[data-wb-paper="1"] .X_2TxG_cardMain,
body[data-wb-paper="1"] .X_2TxG_cards,
body[data-wb-paper="1"] .X_2TxG_cardDesc,
body[data-wb-paper="1"] .X_2TxG_cardIcon,
body[data-wb-paper="1"] .X_2TxG_cardEnd,
body[data-wb-paper="1"] .X_2TxG_cardTitle,
body[data-wb-paper="1"] .X_2TxG_cardOpen { background: transparent !important; }
body[data-wb-paper="1"] .X_2TxG_card:hover { background: #f2ece0 !important; }
`;



    // Swatches double as both the current-state indicator and the toggle.
    const THEME_SWATCHES = [
      { id: 'dark', label: '深色', color: '#15171a', ring: 'rgba(255,255,255,0.28)' },
      { id: 'light', label: '浅色', color: '#f7f8fa', ring: 'rgba(0,0,0,0.35)' },
      { id: 'paper', label: '纸质', color: '#efe4cd', ring: 'rgba(0,0,0,0.28)' },
    ];

    function createThemeSwitcher(ctx) {
      const readScheme = () => {
        try {
          const value = window.localStorage.getItem(SCHEME_KEY);
          if (value === 'dark' || value === 'light' || value === 'paper') return value;
          // Migrate the old paper-only flag from before the palette was local.
          if (window.localStorage.getItem(LEGACY_PAPER_KEY) === '1') return 'paper';
        } catch (_error) { /* storage unavailable */ }
        return null;
      };
      const writeScheme = (value) => {
        try {
          window.localStorage.setItem(SCHEME_KEY, value);
          window.localStorage.removeItem(LEGACY_PAPER_KEY);
        } catch (_error) { /* storage unavailable */ }
      };
      // What the Host currently publishes; used only for the first visit.
      const hostScheme = () => {
        try {
          const theme = typeof ctx.get === 'function' ? ctx.get('theme') : ctx.theme;
          const snapshot = theme && typeof theme.getTheme === 'function' ? theme.getTheme() : null;
          if (snapshot) {
            if (snapshot.preference === 'dark') return 'dark';
            if (snapshot.preference === 'light') return 'light';
          }
          const media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
          return media && media.matches ? 'dark' : 'light';
        } catch (_error) { return 'dark'; }
      };

      const getTheme = () => {
        try {
          return typeof ctx.get === 'function' ? ctx.get('theme') : ctx.theme;
        } catch (_error) { return null; }
      };

      let paperDispose = null;
      let paperRetry = null;
      let paperAttempts = 0;
      function setPaperLayer(on) {
        if (paperRetry) { clearTimeout(paperRetry); paperRetry = null; }
        const theme = getTheme();
        if (on) {
          if (paperDispose) return;
          if (theme && typeof theme.overrideTokens === 'function') {
            const modes = {};
            Object.keys(PAPER_TOKENS).forEach((name) => {
              modes[name] = { light: PAPER_TOKENS[name], dark: PAPER_TOKENS[name] };
            });
            try {
              paperDispose = theme.overrideTokens('workbench:paper', modes);
              paperAttempts = 0;
            } catch (error) {
              console.warn('[workbench] paper override failed', error);
              paperDispose = null;
            }
          }
          // The theme service can still be loading on a freshly refreshed tab.
          // Without the override layer only the CSS rules below apply, so the
          // first paint keeps the Host palette and the page looks half-themed
          // until the switcher is used. Keep retrying until it exists.
          if (!paperDispose && paperAttempts < 40) {
            paperAttempts += 1;
            paperRetry = setTimeout(() => {
              paperRetry = null;
              if (readScheme() === 'paper') applyScheme('paper');
            }, 120);
          }
        } else if (paperDispose) {
          try { paperDispose(); } catch (_error) { /* already gone */ }
          paperDispose = null;
          paperAttempts = 0;
        }
        // Marker for paper-only rules (code surfaces) that tokens cannot reach.
        try {
          if (on) document.body.setAttribute('data-wb-paper', '1');
          else document.body.removeAttribute('data-wb-paper');
        } catch (_error) { /* body not ready */ }
      }

      // Paint one palette on this window only: the presenter keys the base
      // palettes off the body attribute, so flipping it here never touches the
      // Host preference other windows read.
      function applyScheme(scheme) {
        const body = document.body;
        if (!body) return;
        const dark = scheme === 'dark';
        try {
          if (dark) body.setAttribute('data-ds-dark-theme', '');
          else body.removeAttribute('data-ds-dark-theme');
          document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
        } catch (_error) { /* document not ready */ }
        setPaperLayer(scheme === 'paper');
      }

      function ThemeSwitcher() {
        const boxRef = React.useRef(null);
        // First visit adopts whatever the Host publishes; from then on this
        // window keeps its own palette.
        const [scheme, setScheme] = React.useState(() => readScheme() || hostScheme());

        React.useEffect(() => {
          const current = readScheme() || scheme;
          if (!readScheme()) writeScheme(current);
          applyScheme(current);
          // The presenter applies the Host snapshot asynchronously during load;
          // a handful of idempotent re-asserts keeps this window's palette from
          // being overwritten in the first frames after a refresh.
          let ticks = 0;
          const timer = setInterval(() => {
            ticks += 1;
            applyScheme(readScheme() || hostScheme());
            if (ticks >= 10) clearInterval(timer);
          }, 300);
          return () => clearInterval(timer);
        }, []);

        // The account block is fixed to the right and changes width (a reconnect
        // banner widens it), so park the swatches against its measured left edge
        // instead of a guessed margin.
        React.useEffect(() => {
          const box = boxRef.current;
          if (!box) return undefined;
          const place = () => {
            const settings = document.querySelector('[class*="settingsArea"]');
            if (!settings) {
              box.style.right = '150px';
              return;
            }
            const rect = settings.getBoundingClientRect();
            if (rect.width > 0) {
              box.style.right = (rect.width + 16 + 12) + 'px';
              box.style.top = rect.top + 'px';
              box.style.height = rect.height + 'px';
            } else {
              // Narrow screens hide the account block; pin the swatches right.
              box.style.right = '12px';
              box.style.top = '2px';
              box.style.height = '40px';
            }
          };
          place();
          let observer = null;
          const settings = document.querySelector('[class*="settingsArea"]');
          if (settings && typeof ResizeObserver !== 'undefined') {
            observer = new ResizeObserver(place);
            // border-box: the account's width changes through its chrome, not
            // just its text content.
            observer.observe(settings, { box: 'border-box' });
          }
          window.addEventListener('resize', place);
          return () => {
            if (observer) observer.disconnect();
            window.removeEventListener('resize', place);
          };
        }, []);

        // Another window changed the shared preference: the presenter resets the
        // DOM from that snapshot, so re-assert this window's palette right after.
        React.useEffect(() => {
          if (typeof ctx.on !== 'function') return undefined;
          let off = null;
          let timer = null;
          try {
            off = ctx.on('theme/change', () => {
              if (timer) clearTimeout(timer);
              timer = setTimeout(() => {
                timer = null;
                applyScheme(readScheme() || hostScheme());
              }, 0);
            });
          } catch (_error) {
            off = null;
          }
          return () => {
            if (timer) clearTimeout(timer);
            if (typeof off === 'function') off();
          };
        }, []);

        const choose = (id) => {
          writeScheme(id);
          setScheme(id);
          applyScheme(id);
        };

        return h('div', {
          ref: boxRef,
          style: {
            position: 'fixed', top: 2, height: 40, zIndex: 301,
            display: 'inline-flex', alignItems: 'center', gap: 8,
          },
          title: '主题（仅本窗口）',
        },
          THEME_SWATCHES.map((swatch) => {
            const active = scheme === swatch.id;
            return h('button', {
              key: swatch.id,
              type: 'button',
              title: swatch.label,
              'aria-label': swatch.label,
              'aria-pressed': active ? 'true' : 'false',
              onClick: () => choose(swatch.id),
              style: {
                width: 17, height: 17, padding: 0, borderRadius: '50%', flex: '0 0 auto',
                background: swatch.color,
                // A hairline ring keeps the dark swatch readable on a dark bar;
                // the selected one only thickens and takes the brand color.
                border: (active ? '1.5px' : '1px') + ' solid ' + (active ? 'var(--dsw-alias-brand-primary)' : swatch.ring),
                boxSizing: 'border-box',
                cursor: 'pointer',
                transition: 'border-color .12s, border-width .12s',
              },
            });
          }),
        );
      }
      return ThemeSwitcher;
    }

    // ---------- native sidebar panel mirror ----------
    // The workbench keeps no navigation list of its own: whatever the sidebar
    // lists (Plugins, Automations, More — plus any plugin that registers a
    // panel later) is mirrored, click delegated to that row. The placement
    // store decides whether each row shows in the system bar, the module row,
    // or nowhere.
    function useNativeEntries() {
      const [items, setItems] = React.useState(function () { return []; });

      React.useEffect(function () {
        function sync() {
          const list = document.querySelector('nav[class*="panelList"]');
          if (!list) return;
          const next = [];
          Array.prototype.forEach.call(list.children, function (node) {
            const btn = node.tagName === 'BUTTON'
              ? node
              : (node.querySelector ? node.querySelector('button') : null);
            if (!btn) return;
            const label = btn.getAttribute('aria-label') || String(node.textContent || '').trim();
            const svg = btn.querySelector('svg');
            next.push({ label: label || '入口', html: svg ? svg.outerHTML : '', btn: btn });
          });
          setItems(function (prev) {
            const same = prev.length === next.length && prev.every(function (item, index) {
              return item.label === next[index].label && item.html === next[index].html;
            });
            return same ? prev : next;
          });
        }
        sync();
        const observer = new MutationObserver(sync);
        observer.observe(document.body, { childList: true, subtree: true });
        return function () { observer.disconnect(); };
      }, []);

      return items;
    }

    function createTopBar(ctx, balance) {
      const ThemeSwitcher = createThemeSwitcher(ctx);

      function BalanceChip() {
        const snap = React.useSyncExternalStore(balance.subscribe, balance.getSnapshot);
        const [hover, setHover] = React.useState(false);
        const tone = snap.phase === 'ready' ? balanceTone(snap.amount) : 'muted';
        const value = snap.phase === 'ready' && typeof snap.amount === 'number' ? snap.amount.toFixed(2) : (snap.phase === 'loading' ? '…' : '—');
        const toneColor = tone === 'green' ? '#4ade80' : tone === 'amber' ? '#e3b341' : tone === 'red' ? '#f87171' : 'var(--dsw-alias-label-secondary)';
        // The border follows the theme: hard-coded dark greens read as a black
        // ring on light/paper backgrounds.
        const borderBase = 'var(--dsw-alias-border-l2)';
        const at = new Date(snap.updatedAt || Date.now()).toLocaleTimeString('zh-CN', { hour12: false });
        return h('div', {
          style: { position: 'relative', display: 'inline-flex' },
          onMouseEnter: () => setHover(true),
          onMouseLeave: () => setHover(false),
        },
          h('button', {
            type: 'button',
            className: 'wb-balance',
            onClick: () => window.open('https://platform.deepseek.com/top_up', '_blank', 'noopener,noreferrer'),
            style: { display: 'inline-flex', alignItems: 'center', gap: 3, height: 26, padding: '0 10px', borderRadius: 8, border: '1px solid ' + borderBase, background: 'transparent', color: toneColor, fontSize: 13, fontWeight: 600, fontVariantNumeric: 'tabular-nums', cursor: 'pointer', transition: 'background .12s, border-color .12s' },
          }, h('span', { 'aria-hidden': true }, '¥'), h('span', null, value)),
          hover && snap.phase === 'ready'
            ? h('div', { className: 'wb-balance-tip' },
                h('div', null, '充值余额 ¥' + (snap.amount || 0).toFixed(2)),
                h('div', { style: { opacity: 0.7 } }, '更新于 ' + at),
                h('div', null, '点击前往充值'),
              )
            : null,
        );
      }

      const accountStore = createAccountStore(ctx);
      accountStore.start();

      function AccountButton() {
        const snap = React.useSyncExternalStore(accountStore.subscribe, accountStore.getSnapshot);
        const [open, setOpen] = React.useState(false);
        const name = snap.phase === 'ready' ? snap.name : (snap.phase === 'loading' ? '…' : '账号');
        const menuItem = (label, onClick) => h('button', {
          type: 'button',
          onClick: () => { setOpen(false); onClick(); },
          style: { display: 'block', width: '100%', textAlign: 'left', padding: '7px 12px', border: 'none', background: 'transparent', color: 'var(--dsw-alias-label-primary)', cursor: 'pointer', fontSize: 12 },
        }, label);
        const account = ctx.remote && ctx.remote.account;
        const meta = { version: '1.0.0', locale: 'zh-CN', timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60 };
        return h('div', { style: { position: 'relative' } },
          h('button', {
            type: 'button', title: name, onClick: () => setOpen((v) => !v),
            style: { display: 'inline-flex', alignItems: 'center', gap: 6, height: 28, padding: '0 10px', borderRadius: 8, border: '1px solid var(--dsw-alias-border-l2)', background: 'transparent', color: 'var(--dsw-alias-label-primary)', cursor: 'pointer', fontSize: 12 },
          }, h('span', { style: { maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, name)),
          open ? h('div', {
            style: { position: 'absolute', right: 0, top: 'calc(100% + 6px)', minWidth: 160, background: 'var(--dsw-alias-bg-overlay)', border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 10, boxShadow: '0 8px 24px rgba(0,0,0,0.2)', padding: '4px 0', zIndex: 200 },
          },
            menuItem('设置', () => { const layout = ctx.get('layout'); if (layout) { try { layout.selectPanel('settings'); } catch (_e) {} } }),
            menuItem('意见反馈', () => window.open('https://github.com/deepseek-ai/deepseek-harness/issues', '_blank', 'noopener,noreferrer')),
            menuItem('退出登录', () => { if (account && account.signOut) Promise.resolve(account.signOut(meta)).catch(() => {}); }),
          ) : null,
        );
      }

      function TopBar(props) {
        const rootRef = React.useRef(null);
        const tabsRef = React.useRef(null);
        const enabled = useFeatures();
        const reg = useRegistry();
        const usePanelInfo = props.usePanelInfo;
        const panelInfo = typeof usePanelInfo === 'function' ? usePanelInfo((s) => s) : null;
        const activePanelId = panelInfo ? panelInfo.activePanelId : null;
        const placed = usePlacement();
        const ordered = useOrder();
        const viewPlacement = (id) => {
          const value = placed['view:' + id];
          return value === 'system' || value === 'modules' || value === 'hidden' ? value : 'modules';
        };
        const nativePlacement = (item) => {
          const value = placed['native:' + item.label];
          return value === 'system' || value === 'modules' || value === 'hidden' ? value : 'system';
        };
        const nativeItems = useNativeEntries();
        const tabViews = applyOrder(
          ordered,
          Array.from(reg.views.values())
            .filter((item) => item.tab !== false && viewPlacement(item.id) === 'modules')
            .sort((a, b) => a.order - b.order),
          (item) => 'view:' + item.id,
        );
        // Both bars render as one mixed list sorted by the settings order, so a
        // native row and a module page can trade places with each other.
        const systemEntries = applyOrder(ordered, [].concat(
          nativeItems
            .filter((item) => nativePlacement(item) === 'system')
            .map((item) => ({ kind: 'native', key: 'native:' + item.label, label: item.label, html: item.html, btn: item.btn })),
          Array.from(reg.views.values())
            .filter((item) => item.tab !== false && viewPlacement(item.id) === 'system')
            .sort((a, b) => a.order - b.order)
            .map((item) => ({ kind: 'view', key: 'view:' + item.id, id: item.id, label: item.title, icon: item.icon })),
        ), (entry) => entry.key);
        const moduleEntries = applyOrder(ordered, [].concat(
          tabViews.map((item) => ({ kind: 'view', key: 'view:' + item.id, id: item.id, label: item.title, icon: item.icon, badge: item.badge })),
          nativeItems
            .filter((item) => nativePlacement(item) === 'modules')
            .map((item) => ({ kind: 'native', key: 'native:' + item.label, label: item.label, html: item.html, btn: item.btn })),
        ), (entry) => entry.key);
        const tabs = [{ id: null, title: '会话', icon: IconChat, subtitle: '当前会话与对话记录' }];
        const tabKey = tabs.map((item) => (item.id === null ? '__conversation' : item.id)).join('|');
        // Kept outside the component: if the shell ever remounts the top bar while
        // switching panels, the plate still starts from where it was instead of
        // teleporting to the new tab.
        const [glider, setGlider] = React.useState(lastGlider.width > 0 ? lastGlider : null);

        // The selected tab's grey plate: measured from the live DOM and animated
        // between tabs, so the highlight slides instead of blinking tab to tab.
        React.useLayoutEffect(() => {
          const host = tabsRef.current;
          if (!host) return undefined;
          const measure = () => {
            const el = host.querySelector('[data-active="1"]');
            if (!el) { setGlider(null); return; }
            const next = { left: el.offsetLeft, width: el.offsetWidth };
            lastGlider = next;
            setGlider(next);
          };
          measure();
          const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
          if (observer) observer.observe(host);
          window.addEventListener('resize', measure);
          return () => {
            if (observer) observer.disconnect();
            window.removeEventListener('resize', measure);
          };
        }, [activePanelId, tabKey]);

        React.useEffect(() => {
          const el = rootRef.current;
          if (!el) return undefined;
          let frame = el.parentElement;
          while (frame && frame !== document.body && getComputedStyle(frame).display !== 'grid') frame = frame.parentElement;
          const cleanup = [];
          if (frame && frame !== document.body) {
            frame.style.paddingTop = TOPBAR_HEIGHT + 'px';
            frame.style.boxSizing = 'border-box';
            cleanup.push(() => {
              frame.style.paddingTop = '';
              frame.style.boxSizing = '';
            });
          }
          const wsRoot = document.querySelector('[class*="sidebarCol"] [class*="workspaces"]');
          if (wsRoot) {
            Array.from(wsRoot.children).forEach((g, i) => { if (i > 0) g.style.display = 'none'; });
          }
          // Narrow screens keep the official sidebar toggle: the workbench has no
          // session list of its own, so hiding it strands phone users.
          const narrowScreen = typeof window !== 'undefined' && window.innerWidth < 768;
          document.querySelectorAll('button[aria-label]').forEach((b) => {
            const label = b.getAttribute('aria-label') || '';
            if (!narrowScreen && (label.includes('侧栏') || label.includes('侧边栏') || label.includes('折叠') || label.includes('collapse') || label.includes('toggle'))) {
              b.style.display = 'none';
            }
          });
          if (narrowScreen) {
            // The official toggle lives inside the translated sidebar container,
            // so a fixed copy would ride along with it. Own button in <body>,
            // clicks delegated to the official one.
            const original = Array.from(document.querySelectorAll('button[aria-label]'))
              .find((b) => b.getAttribute('aria-label') === '打开侧边栏');
            if (original) {
              const toggle = document.createElement('button');
              toggle.type = 'button';
              toggle.className = 'wb-mobile-sidebar-toggle';
              toggle.setAttribute('aria-label', '显示会话列表');
              toggle.textContent = '☰';
              toggle.addEventListener('click', () => original.click());
              document.body.appendChild(toggle);
              cleanup.push(() => toggle.remove());
            }
          }
          const settings = document.querySelector('[class*="settingsArea"]');
          if (settings) {
            settings.style.position = 'fixed';
            settings.style.top = '2px';
            settings.style.right = '16px';
            settings.style.left = 'auto';
            settings.style.bottom = 'auto';
            settings.style.width = 'max-content';
            settings.style.zIndex = '300';
            cleanup.push(() => {
              settings.style.position = '';
              settings.style.top = '';
              settings.style.right = '';
              settings.style.left = '';
              settings.style.bottom = '';
              settings.style.width = '';
              settings.style.zIndex = '';
            });
          }
          const menuObserver = new MutationObserver(() => {
            document.querySelectorAll('[role="menu"]').forEach((menu) => {
              const txt = menu.textContent || '';
              if (txt.includes('退出登录')) menu.style.top = '56px';
            });
          });
          menuObserver.observe(document.body, { childList: true, subtree: true });
          return () => {
            cleanup.forEach((fn) => fn());
            menuObserver.disconnect();
          };
        }, []);

        const selectPanel = (id) => openView(id);
        const iconBtn = (id, label, Icon) => h('button', {
          key: id, type: 'button', onClick: () => selectPanel(id),
          className: 'wb-nav-item',
          'aria-label': label,
          style: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4, height: 34, padding: '0 9px', borderRadius: 8, border: 'none', background: 'transparent', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', flex: '0 0 auto', transition: 'background .15s, color .15s' },
        }, h(Icon, { size: 18 }), h('span', { className: 'wb-nav-label' }, label));

        const viewTab = (item) => {
          const active = item.id === null
            ? (activePanelId === null || activePanelId === undefined)
            : activePanelId === item.id;
          let badge = null;
          if (typeof item.badge === 'function') {
            try { badge = item.badge(); } catch (_error) { badge = null; }
          }
          const showBadge = badge !== null && badge !== undefined && badge !== '' && badge !== 0 && badge !== false;
          return h('button', {
            key: item.id === null ? '__conversation' : item.id,
            type: 'button',
            className: 'wb-view-tab',
            'data-active': active ? '1' : '0',
            onClick: () => selectPanel(item.id),
            style: {
              position: 'relative', zIndex: 1,
              display: 'inline-flex', alignItems: 'center', gap: 6,
              height: 31, padding: '0 11px', borderRadius: 7,
              border: 'none',
              background: 'transparent',
              color: active ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)',
              fontWeight: 400,
              fontSize: 12,
              cursor: 'pointer', flex: '0 0 auto',
              transition: 'color .12s',
            },
          },
            item.icon ? h(item.icon, { size: 15, active }) : null,
            h('span', null, item.title),
            showBadge ? h('span', { className: 'wb-view-tab-badge' }, String(badge)) : null,
          );
        };

        // A native sidebar row moved into the module row: same look as a page
        // tab, but the click is delegated to the original sidebar button.
        const nativeTab = (item) => h('button', {
          key: 'native:' + item.label,
          type: 'button',
          className: 'wb-view-tab',
          onClick: () => { try { item.btn.click(); } catch (_error) { /* row went away */ } },
          style: {
            position: 'relative', zIndex: 1,
            display: 'inline-flex', alignItems: 'center', gap: 6,
            height: 31, padding: '0 11px', borderRadius: 7,
            border: 'none', background: 'transparent',
            color: 'var(--dsw-alias-label-secondary)',
            fontWeight: 400, fontSize: 12,
            cursor: 'pointer', flex: '0 0 auto', transition: 'color .12s',
          },
        },
          item.html
            ? h('span', { 'aria-hidden': true, style: { display: 'inline-flex', width: 15, height: 15 }, dangerouslySetInnerHTML: { __html: item.html } })
            : null,
          h('span', null, item.label),
        );

        return h('div', { ref: rootRef, style: { position: 'fixed', top: 0, left: 0, right: 0, height: TOPBAR_HEIGHT, zIndex: 100, pointerEvents: 'auto', display: 'flex', flexDirection: 'column', background: 'var(--dsw-alias-bg-base)', borderBottom: '1px solid var(--dsw-alias-border-l1)' } },
          h('div', { style: { height: 56, display: 'flex', alignItems: 'center', gap: 10, padding: '0 14px' } },
            h('div', { className: 'wb-topbar-brand', style: { width: 214, flex: '0 0 auto' } }),
            // System-level entry, first in the top-left corner: the workbench's
            // own mark opens its settings (feature switches + module list).
            h('button', {
              type: 'button',
              className: 'wb-nav-item wb-settings-entry',
              'aria-label': '工作台设置',
              onClick: () => selectPanel(SETTINGS_VIEW_ID),
              style: {
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                gap: 4, height: 34, padding: '0 9px', borderRadius: 8, border: 'none',
                background: 'transparent', color: 'var(--dsw-alias-label-secondary)',
                cursor: 'pointer', flex: '0 0 auto', transition: 'background .15s, color .15s',
              },
            },
              h(IconWorkbenchTabs, { size: 18 }),
              h('span', { className: 'wb-nav-label' }, '工作台'),
            ),
            // Modules moved to the system bar sit right next to the workbench
            // mark: keeping them before the native mirror means they are not
            // pushed to the far right edge under the account chip.
            h('div', { className: 'wb-topbar-icons', style: { display: 'flex', gap: 2, flex: '1 1 auto', overflow: 'hidden' } },
              systemEntries.map((entry) => (entry.kind === 'view'
                ? iconBtn(entry.id, entry.label, entry.icon || IconChat)
                : h('button', {
                    key: entry.key,
                    type: 'button',
                    className: 'wb-nav-item',
                    'aria-label': entry.label,
                    onClick: () => { try { entry.btn.click(); } catch (_error) { /* row went away */ } },
                    style: {
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                      gap: 4, height: 34, padding: '0 9px', borderRadius: 8, border: 'none',
                      background: 'transparent', color: 'var(--dsw-alias-label-secondary)',
                      cursor: 'pointer', flex: '0 0 auto', transition: 'background .15s, color .15s',
                    },
                  },
                    h('span', { 'aria-hidden': true, style: { display: 'inline-flex', width: 18, height: 18, flex: '0 0 auto' }, dangerouslySetInnerHTML: { __html: entry.html } }),
                    h('span', { className: 'wb-nav-label' }, entry.label),
                  ))),
            ),
            enabled.theme ? h(ThemeSwitcher) : null,
          ),
          h('div', { style: { height: 45, display: 'flex', alignItems: 'center', gap: 8, padding: '0 14px', borderTop: '1px solid var(--dsw-alias-border-l1)' } },
            h('div', { ref: tabsRef, style: { position: 'relative', display: 'flex', alignItems: 'center', gap: 4, flex: 1, overflowX: 'auto', overflowY: 'hidden' } },
              glider
                ? h('div', {
                    className: 'wb-tab-glider',
                    'aria-hidden': true,
                    style: {
                      position: 'absolute', top: 0, height: 31, borderRadius: 7,
                      // translateX keeps the slide on the compositor: switching back
                      // to the (heavy) conversation page must not drop its frames.
                      left: 0, width: glider.width,
                      transform: 'translateX(' + glider.left + 'px)',
                      background: 'var(--dsw-alias-bg-layer-2)',
                      boxShadow: 'inset 0 0 0 1px var(--dsw-alias-border-l2)',
                      pointerEvents: 'none', zIndex: 0,
                    },
                  })
                : null,
              tabs.map(viewTab),
              moduleEntries.map((entry) => (entry.kind === 'view'
                ? viewTab({ id: entry.id, title: entry.label, icon: entry.icon, badge: entry.badge })
                : nativeTab(entry))),
            ),
            h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flex: '0 0 auto' } },
              enabled.balance ? h(BalanceChip, null) : null,
              enabled.restart ? h('button', {
                type: 'button', title: '重启 DSH', className: 'wb-restart',
                onClick: () => { restartDsh(ctx); },
                style: { width: 28, height: 28, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: 8, border: '1px solid var(--dsw-alias-border-l2)', background: 'transparent', color: 'var(--dsw-alias-label-secondary)', cursor: 'pointer', flex: '0 0 auto', transition: 'background .12s, color .12s, border-color .12s' },
              }, h(IconRestart, { size: 15 })) : null,
            ),
          ),
        );
      }
      return TopBar;
    }

    // ───────────────────────────── 每轮费用 ─────────────────────────────
    // 官方价目（2026-10-18，元 / 百万 tokens）：{ 空闲, 高峰 }
    var PRICING = {
      "deepseek-flash": {
        offPeak: { cacheHit: 0.02, cacheMiss: 1.0, output: 4.0 },
        peak: { cacheHit: 0.04, cacheMiss: 2.0, output: 8.0 },
      },
      "deepseek-v4-pro": {
        offPeak: { cacheHit: 0.15, cacheMiss: 4.5, output: 13.5 },
        peak: { cacheHit: 0.3, cacheMiss: 9.0, output: 27.0 },
      },
    };

    var BJ_FORMAT = null;
    function beijingParts(ts) {
      try {
        if (BJ_FORMAT === null) {
          BJ_FORMAT = new Intl.DateTimeFormat("en-US", {
            timeZone: "Asia/Shanghai",
            weekday: "short",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          });
        }
        var parts = BJ_FORMAT.formatToParts(new Date(ts));
        var out = {};
        for (var i = 0; i < parts.length; i += 1) out[parts[i].type] = parts[i].value;
        var hour = Number(out.hour);
        if (hour === 24) hour = 0;
        return { weekday: out.weekday, hour: hour, minute: Number(out.minute || 0) };
      } catch (_error) {
        var d = new Date(ts);
        var shifted = new Date(d.getTime() + (d.getTimezoneOffset() + 480) * 60000);
        return {
          weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][shifted.getDay()],
          hour: shifted.getHours(),
          minute: shifted.getMinutes(),
        };
      }
    }

    function isPeak(ts) {
      var p = beijingParts(ts == null ? Date.now() : ts);
      if (p.weekday === "Sat" || p.weekday === "Sun") return false;
      var minutes = p.hour * 60 + p.minute;
      return (
        (minutes >= 9 * 60 && minutes < 12 * 60) ||
        (minutes >= 14 * 60 && minutes < 18 * 60)
      );
    }

    function num(value) {
      return typeof value === "number" && isFinite(value) && value > 0 ? value : 0;
    }

    function modelOf(usage) {
      var routes = usage && usage.routes;
      if (Array.isArray(routes)) {
        for (var i = 0; i < routes.length; i += 1) {
          if (routes[i] && typeof routes[i].model === "string" && routes[i].model) {
            return routes[i].model;
          }
        }
      }
      return "deepseek-flash";
    }

    function pricesFor(model) {
      var key = String(model || "").toLowerCase();
      return key.indexOf("v4-pro") >= 0 ? PRICING["deepseek-v4-pro"] : PRICING["deepseek-flash"];
    }

    function timeMs(value) {
      var n = typeof value === "number" ? value : Number(value);
      if (!isFinite(n) || n <= 0) return undefined;
      // Turn times can arrive in seconds; anything below 1e12 ms is seconds.
      return n < 1e12 ? n * 1000 : n;
    }

    function computeCost(usage, ts) {
      var model = modelOf(usage);
      var peak = isPeak(timeMs(ts));
      var table = peak ? pricesFor(model).peak : pricesFor(model).offPeak;
      var hit = num(usage && usage.cacheReadTokens);
      var miss = num(usage && usage.uncachedInputTokens) + num(usage && usage.cacheWriteTokens);
      var output = num(usage && usage.outputTokens);
      return {
        cost: (hit * table.cacheHit + miss * table.cacheMiss + output * table.output) / 1e6,
        peak: peak,
        table: table,
        hit: hit,
        miss: miss,
        output: output,
        model: model,
      };
    }

    function formatMoney(value) {
      if (typeof value !== "number" || !isFinite(value)) return "—";
      if (value === 0) return "0.00";
      var abs = Math.abs(value);
      if (abs < 0.01) return value.toFixed(4);
      if (abs < 1) return value.toFixed(3);
      return value.toFixed(2);
    }

    function formatTokens(value) {
      if (typeof value !== "number" || !isFinite(value)) return "0";
      try {
        return value.toLocaleString("zh-CN");
      } catch (_error) {
        return String(value);
      }
    }

    function same(left, right) {
      return left !== undefined && right !== undefined && String(left) === String(right);
    }

    function matchesTail(data, seq, turnId) {
      if (!data) return false;
      if (same(data.seq, seq)) return true;
      if (data.closing && data.closing.finalNode && same(data.closing.finalNode.seq, seq)) return true;
      if (turnId !== undefined && same(data.turn, turnId)) return true;
      return false;
    }

    function findUsage(snapshot, seq, turn) {
      if (!snapshot) return undefined;
      var turnId = turn && turn.id !== undefined ? turn.id : undefined;

      var turns = snapshot.timeline && snapshot.timeline.turns;
      if (turns && typeof turns.values === "function") {
        var iterator = turns.values();
        for (var step = iterator.next(); !step.done; step = iterator.next()) {
          var entry = step.value;
          var tail =
            entry && entry.data && typeof entry.data.get === "function"
              ? entry.data.get("turn-tail")
              : undefined;
          if (tail && tail.tokenUsage && matchesTail(tail, seq, turnId)) {
            return tail;
          }
        }
      }

      if (snapshot.nodes && typeof snapshot.nodes.forEach === "function") {
        var found;
        snapshot.nodes.forEach(function (node) {
          if (!node || node.kind !== "turn-tail" || !node.data || !node.data.tokenUsage) return;
          if (matchesTail(node.data, seq, turnId)) found = node.data;
        });
        if (found) return found;
      }
      return undefined;
    }

    function detailText(entry) {
      return [
        "模型 " + entry.model,
        "时段 " + (entry.peak ? "高峰" : "空闲") + "（周一至周五 9–12、14–18 为高峰）",
        "缓存命中 " + formatTokens(entry.hit) + " tok × ¥" + entry.table.cacheHit + "/M",
        "缓存未命中 " + formatTokens(entry.miss) + " tok × ¥" + entry.table.cacheMiss + "/M",
        "输出 " + formatTokens(entry.output) + " tok × ¥" + entry.table.output + "/M",
        "合计 ¥" + formatMoney(entry.cost),
      ].join("\n");
    }

    var COST_STYLE = `
.dsh-cost {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  align-self: flex-end;
  margin: 4px 2px 0 0;
  padding: 2px 7px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.24));
  border-radius: 6px;
  color: var(--dsw-alias-label-tertiary, #8b949e);
  background: transparent;
  font: inherit;
  font-size: 11px;
  line-height: 1.6;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  cursor: default;
  user-select: none;
}
.dsh-cost[data-peak="1"] {
  color: #d29922;
  border-color: color-mix(in srgb, #d29922 40%, transparent);
}
.dsh-cost-symbol { opacity: 0.6; }
`;

    function createTurnCost() {
      return function TurnCost(props) {
        var useChat = props.useChat;
        var usage;
        if (typeof useChat === "function") {
          usage = useChat(function (snapshot) {
            return findUsage(snapshot, props.seq, props.turn);
          });
        }
        if (!usage) return null;
        // Price by the turn's own timestamp, not by when this row happens to
        // render: otherwise every historical turn reprices at the current hour.
        var entry = computeCost(usage.tokenUsage, usage.time);
        return h(
          "div",
          {
            className: "dsh-cost",
            "data-peak": entry.peak ? "1" : "0",
            title: detailText(entry),
          },
          h("span", { className: "dsh-cost-symbol", "aria-hidden": "true" }, "≈"),
          h("span", null, "¥" + formatMoney(entry.cost))
        );
      };
    }

    // ───────────────────────────── 运行光效 ─────────────────────────────
    var ORBIT_MS = 4800;
    var CORNER = 8;
    var SIGMA = 0.05;
    var STEP_PX = 2;

    function radiusOf(width, height) {
      return Math.max(0, Math.min(CORNER, width / 2, height / 2));
    }

    function perimeter(width, height) {
      var r = radiusOf(width, height);
      return 2 * (width - 2 * r) + 2 * (height - 2 * r) + 4 * ((Math.PI * r) / 2);
    }

    function pointOnRect(width, height, t) {
      var r = radiusOf(width, height);
      var straightX = Math.max(0, width - 2 * r);
      var straightY = Math.max(0, height - 2 * r);
      var arc = (Math.PI * r) / 2;
      var total = 2 * straightX + 2 * straightY + 4 * arc;
      if (total === 0) return { x: 0, y: 0 };
      var d = (((t % 1) + 1) % 1) * total;

      if (d < straightX) return { x: r + d, y: 0 };
      d -= straightX;
      if (d < arc) {
        var a1 = -Math.PI / 2 + (d / arc) * (Math.PI / 2);
        return { x: width - r + r * Math.cos(a1), y: r + r * Math.sin(a1) };
      }
      d -= arc;
      if (d < straightY) return { x: width, y: r + d };
      d -= straightY;
      if (d < arc) {
        var a2 = (d / arc) * (Math.PI / 2);
        return { x: width - r + r * Math.cos(a2), y: height - r + r * Math.sin(a2) };
      }
      d -= arc;
      if (d < straightX) return { x: width - r - d, y: height };
      d -= straightX;
      if (d < arc) {
        var a3 = Math.PI / 2 + (d / arc) * (Math.PI / 2);
        return { x: r + r * Math.cos(a3), y: height - r + r * Math.sin(a3) };
      }
      d -= arc;
      if (d < straightY) return { x: 0, y: height - r - d };
      d -= straightY;
      var a4 = Math.PI + (Math.min(d, arc) / arc) * (Math.PI / 2);
      return { x: r + r * Math.cos(a4), y: r + r * Math.sin(a4) };
    }

    function hotWeight(phase, t) {
      var delta = Math.abs(phase - t);
      var dist = Math.min(delta, 1 - delta);
      return Math.exp(-(dist * dist) / (2 * SIGMA * SIGMA));
    }

    var GLOW_STYLE = `
.dsh-glow-on {
  position: relative;
  border-radius: var(--dsw-radius-md, 8px);
}
.dsh-glow-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 1;
  filter: drop-shadow(0 0 2px rgba(170, 200, 255, 0.65));
}
body[data-wb-paper="1"] .dsh-glow-canvas {
  filter: drop-shadow(0 0 2px rgba(198, 156, 96, 0.6));
}
/* paper: every card-like surface follows the paper base; the code surface is
   deeper and overrides the card rule below (same specificity, later wins). */
body[data-wb-paper="1"] [class*="_tile"],
body[data-wb-paper="1"] [class*="_card"],
body[data-wb-paper="1"] [class*="_Card"],
body[data-wb-paper="1"] [class*="_fileCard"],
body[data-wb-paper="1"] [class*="hz8-rW_header"] {
  background: #f2ece0 !important;
}
body[data-wb-paper="1"] .md-code-block,
body[data-wb-paper="1"] pre,
body[data-wb-paper="1"] [class*="_header_1mqf1"] {
  background: #ece2cc !important;
}
body[data-wb-paper="1"] :not(pre) > code {
  background: #efe6d4 !important;
}
/* Session hover preview ships white-on-dark copy; invert it on paper. */
body[data-wb-paper="1"] [class*="_hoverTitle"] {
  color: #2f2a22 !important;
}
body[data-wb-paper="1"] [class*="_hoverStatus"] {
  color: #6f6557 !important;
}
body[data-wb-paper="1"] [class*="_hoverTime"] {
  color: #8a7f6e !important;
}
body[data-wb-paper="1"] [class*="_hoverPath"] {
  color: #6f6557 !important;
}
`;

    // The native "running" spinner is hidden only while the glow is on. This
    // block lives in installGlow's own lifetime instead of GLOW_STYLE: the
    // style tag used to be injected with the plugin, so turning the switch off
    // left the spinner hidden with nothing drawing in its place.
    var HIDDEN_SPINNER_STYLE = `
/* Only the session rows swap their spinner for the flowing glow. The
   background-task button keeps its own ring: hiding it left an empty slot on
   the left of the pill and the label drifted out of place. */
div[data-row-key^="session:"]:has(svg[data-state="ongoing"]) svg[data-state="ongoing"],
div[data-row-key^="session:"].dsh-glow-on > span:first-child > svg,
.dsh-glow-on svg[data-state="ongoing"]:not(button[aria-label*="后台任务"] *):not(button[aria-label*="background task"] *),
.dsh-glow-on [data-state="ongoing"]:not(button[aria-label*="后台任务"] *):not(button[aria-label*="background task"] *) {
  display: none !important;
}
`;

    function installGlow(ctx) {
      var active = new Map();
      var watched = new Map();
      var unsubscribeJobs = null;
      var frame = null;
      var observer = null;
      var scheduled = false;
      var disposed = false;
      var spinnerStyle = null;

      if (typeof document !== 'undefined') {
        spinnerStyle = document.createElement('style');
        spinnerStyle.dataset.plugin = 'dsh-workbench:glow-spinner';
        spinnerStyle.textContent = HIDDEN_SPINNER_STYLE;
        document.head.append(spinnerStyle);
      }

      function sessionIdOf(row) {
        var key = row.getAttribute("data-row-key");
        return key && key.indexOf("session:") === 0 ? key.slice(8) : null;
      }

      function hasRunningJob(sessionId) {
        var snapshot = ctx.jobs.state.getSnapshot();
        var jobs = snapshot.rows && snapshot.rows[sessionId];
        if (!jobs) return false;
        for (var i = 0; i < jobs.length; i += 1) {
          if (jobs[i].status === "running") return true;
        }
        return false;
      }

      function glowState(row) {
        // 2 = 双光（会话运行中），1 = 单光（仅后台任务），0 = 不亮
        if (row.querySelector('svg[data-state="ongoing"]') !== null) return 2;
        var sessionId = sessionIdOf(row);
        if (!sessionId) return 0;
        if (!watched.has(sessionId)) {
          watched.set(sessionId, ctx.jobs.watchRows(sessionId));
        }
        return hasRunningJob(sessionId) ? 1 : 0;
      }

      function currentSessionId() {
        var row = document.querySelector('div[data-row-key^="session:"][aria-selected="true"]');
        return row ? sessionIdOf(row) : null;
      }

      function activate(row, lights) {
        row.classList.add("dsh-glow-on");
        if (lights === 1) row.setAttribute("data-glow-dim", "1");
        else row.removeAttribute("data-glow-dim");
        var canvas = document.createElement("canvas");
        canvas.className = "dsh-glow-canvas";
        row.appendChild(canvas);
        active.set(row, { canvas: canvas, lights: lights });
      }

      function deactivate(row) {
        var entry = active.get(row);
        if (!entry) return;
        entry.canvas.remove();
        row.classList.remove("dsh-glow-on");
        row.removeAttribute("data-glow-dim");
        active.delete(row);
      }

      function sync() {
        if (disposed) return;
        var rows = document.querySelectorAll('div[data-row-key^="session:"]');
        for (var i = 0; i < rows.length; i += 1) {
          var row = rows[i];
          var lights = glowState(row);
          if (lights > 0) {
            var entry = active.get(row);
            if (entry === undefined) {
              activate(row, lights);
            } else if (
              row.classList.contains("dsh-glow-on") !== true ||
              row.contains(entry.canvas) !== true
            ) {
              // React 重渲染会话行时会覆盖 className、删掉手动 append 的 canvas；
              // active 里还记着已激活，所以这里要检测并重挂。
              deactivate(row);
              activate(row, lights);
            } else if (entry.lights !== lights) {
              entry.lights = lights;
              if (lights === 1) row.setAttribute("data-glow-dim", "1");
              else row.removeAttribute("data-glow-dim");
            }
          } else if (active.has(row)) {
            deactivate(row);
          }
        }

        // 后台任务按钮：有任务运行就亮双光，并隐藏它自己的圆环。
        var button =
          document.querySelector('button[aria-label*="后台任务"]') ||
          document.querySelector('button[aria-label*="background task"]');
        if (button !== null) {
          var currentId = currentSessionId();
          var jobLights = currentId && hasRunningJob(currentId) ? 1 : 0;
          if (jobLights > 0) {
            var buttonEntry = active.get(button);
            if (buttonEntry === undefined) {
              activate(button, jobLights);
            } else if (
              button.classList.contains("dsh-glow-on") !== true ||
              button.contains(buttonEntry.canvas) !== true
            ) {
              deactivate(button);
              activate(button, jobLights);
            } else if (buttonEntry.lights !== jobLights) {
              buttonEntry.lights = jobLights;
              if (jobLights === 1) button.setAttribute("data-glow-dim", "1");
              else button.removeAttribute("data-glow-dim");
            }
          } else if (active.has(button)) {
            deactivate(button);
          }
        }

        active.forEach(function (_entry, row) {
          if (row.isConnected !== true) deactivate(row);
        });
      }

      function schedule() {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(function () {
          scheduled = false;
          sync();
        });
      }

      function paint(entry, row, now) {
        var width = row.clientWidth;
        var height = row.clientHeight;
        if (width === 0 || height === 0) return;
        var canvas = entry.canvas;
        var dpr = window.devicePixelRatio || 1;
        if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
          canvas.width = Math.round(width * dpr);
          canvas.height = Math.round(height * dpr);
          canvas.style.width = width + "px";
          canvas.style.height = height + "px";
        }
        var context = canvas.getContext("2d");
        if (!context) return;
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        context.clearRect(0, 0, width, height);
        context.lineWidth = 1;
        context.lineCap = "round";

        var r = radiusOf(width, height);
        var total = perimeter(width, height);
        var t = (now % ORBIT_MS) / ORBIT_MS;
        // 呼吸边框：2.8s 一个周期，和原来 CSS 动画同节奏；在 canvas 内画，
        // 所以只会有一条边（不会再和 CSS box-shadow 叠成双线）。
        var breath = 0.5 + 0.5 * Math.sin((now / 2800) * Math.PI * 2);
        var dim = entry.lights === 1 ? 0.35 : 1;
        var edgeAlpha = (0.12 + breath * 0.33) * dim;
        // Paper turns the blue streak into a bronze one; blue reads as ink
        // smear on a warm sheet.
        var paperNow = false;
        try { paperNow = document.body.hasAttribute("data-wb-paper"); } catch (_error) { paperNow = false; }
        var glowBase = paperNow ? [138, 106, 69] : [99, 149, 255];
        var glowHot = paperNow ? [198, 156, 96] : [205, 180, 255];

        context.save();
        context.lineWidth = 1;
        context.strokeStyle = "rgba(" + glowBase[0] + ", " + glowBase[1] + ", " + glowBase[2] + ", " + edgeAlpha.toFixed(3) + ")";
        context.shadowBlur = (4 + breath * 10) * dim;
        context.shadowColor = "rgba(" + glowBase[0] + ", " + glowBase[1] + ", " + glowBase[2] + ", " + ((0.2 + breath * 0.35) * dim).toFixed(3) + ")";
        context.beginPath();
        if (typeof context.roundRect === "function") {
          context.roundRect(0.5, 0.5, width - 1, height - 1, r);
        } else {
          context.rect(0.5, 0.5, width - 1, height - 1);
        }
        context.stroke();
        context.restore();

        var count = Math.max(24, Math.ceil(total / STEP_PX));
        for (var i = 0; i < count; i += 1) {
          var phase = i / count;
          var weight = hotWeight(phase, t);
          if (weight < 0.02) continue;
          var p0 = pointOnRect(width, height, phase);
          var p1 = pointOnRect(width, height, (i + 1) / count);
          var rChannel = Math.round(glowBase[0] + (glowHot[0] - glowBase[0]) * weight);
          var gChannel = Math.round(glowBase[1] + (glowHot[1] - glowBase[1]) * weight);
          var bChannel = Math.round(glowBase[2] + (glowHot[2] - glowBase[2]) * weight);
          // lights === 1 表示「只有后台任务」，整体压暗。
          var alpha = (0.05 + 0.95 * weight) * (entry.lights === 1 ? 0.35 : 1);
          context.strokeStyle =
            "rgba(" + rChannel + "," + gChannel + "," + bChannel + "," + alpha.toFixed(3) + ")";
          context.beginPath();
          context.moveTo(p0.x, p0.y);
          context.lineTo(p1.x, p1.y);
          context.stroke();
        }
      }

      function tick(now) {
        if (disposed) return;
        active.forEach(function (entry, row) {
          paint(entry, row, now);
        });
        frame = requestAnimationFrame(tick);
      }

      if (typeof MutationObserver !== "undefined" && document.body !== null) {
        observer = new MutationObserver(schedule);
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["data-state"],
        });
      }
      window.addEventListener("resize", schedule);
      unsubscribeJobs = ctx.jobs.state.subscribe(schedule);
      sync();
      frame = requestAnimationFrame(tick);

      return function () {
        disposed = true;
        if (spinnerStyle !== null) spinnerStyle.remove();
        if (frame !== null) cancelAnimationFrame(frame);
        if (observer !== null) observer.disconnect();
        window.removeEventListener("resize", schedule);
        if (unsubscribeJobs !== null) unsubscribeJobs();
        watched.forEach(function (release) {
          release();
        });
        watched.clear();
        active.forEach(function (_entry, row) {
          deactivate(row);
        });
      };
    }

    // 费用与光效样式（迁移自 dsh-usage-hud）
    var USAGE_STYLE = COST_STYLE + "\n" + GLOW_STYLE;

    return {
      inject: ['slots', 'remote', 'remote.account', 'jobs'],
      apply(ctx) {
        try {
        // Paper-only rules get their own style appended to <body>.
        ctx.effect(() => {
          const tag = document.createElement('style');
          tag.textContent = PAPER_RULES;
          document.body.appendChild(tag);
          return () => tag.remove();
        });
        if (typeof document !== 'undefined') {
          ctx.effect(() => {
            const tag = document.createElement('style');
            tag.textContent = '@keyframes wb-spin { to { transform: rotate(360deg); } }'
              + '\n[class*="sidebarCol"] [class*="panelList"], [class*="sidebarCol"] [class*="newSession"], [class*="sidebarCol"] [class*="topStrip"] { display: none !important; }'
              + '\n[class*="sidebarCol"] [class*="logoRow"] { height: 0 !important; min-height: 0 !important; padding: 0 !important; margin: 0 !important; overflow: visible !important; }'
              + '\n[class*="sidebarCol"] [class*="workspaces"] { background: var(--dsw-alias-bg-base) !important; border: 1px solid var(--dsw-alias-border-l1) !important; border-radius: 12px !important; margin: 0 12px 8px 0 !important; overflow: hidden !important; }'
              + '\n[class*="sidebarCol"] [class*="workspaces"] > *:nth-child(n+2) { display: none !important; }'
              + '\n[class*="sidebarCol"] [class*="brand"]:not([class*="Identity"]):not([class*="Mark"]):not([class*="Name"]) { position: fixed !important; top: 14px !important; left: 16px !important; z-index: 300 !important; width: 260px !important; max-width: 260px !important; pointer-events: none !important; }'
              + '\n[class*="controls"] { display: none !important; }'
              + '\n[class*="sidebarCol"] [class*="brandIdentity"] { display: flex !important; align-items: center !important; gap: 6px !important; }'
              + '\n[role="menu"][style*="--dsh-menu-r3v"] { top: 56px !important; }'
              + '\n[class*="sidebarCol"] { border: none !important; }'
              + '\n.wb-session-row { display: flex; align-items: center; gap: 6px; width: 100%; padding: 5px 8px; border: none; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-primary); cursor: pointer; text-align: left; font-size: 12px; }'
              + '\n.wb-session-row:hover { background: var(--dsw-alias-bg-layer-2); }'
              + '\n.wb-session-row .wb-session-more { opacity: 0; transition: opacity .12s; }'
              + '\n.wb-balance-tip { position: absolute; top: calc(100% + 6px); right: 0; z-index: 500; padding: 8px 10px; border-radius: 8px; background: var(--dsw-alias-bg-overlay, #23262c); border: 1px solid var(--dsw-alias-border-l2, #2f333b); color: var(--dsw-alias-label-primary); font-size: 11px; line-height: 1.7; white-space: nowrap; max-width: 240px; box-sizing: border-box; box-shadow: 0 6px 20px rgba(0,0,0,.28); pointer-events: none; }'
              + '\n.wb-mobile-sidebar-toggle { position: fixed; left: 10px; top: 10px; z-index: 5000; width: 30px; height: 30px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 15px; line-height: 1; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; box-shadow: 0 1px 4px rgba(0,0,0,.12); }'
              + '\n@media (max-width: 767px) { .wb-topbar-brand, [class*="settingsArea"] { display: none !important; } .wb-topbar-icons { margin-left: 42px; } [class*="sidebarCol"] [class*="brand"] { display: none !important; } [class*="sidebarCol"] { padding-top: 44px !important; } [aria-label="收起侧边栏"] { display: none !important; } }'
              + '\n.wb-balance:hover { border-color: #4ade80 !important; background: rgba(74,222,128,.12) !important; }'
              + '\n.wb-settings-page { padding: 24px 28px; height: 100%; box-sizing: border-box; overflow-y: auto; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); }'
              + '\n.wb-settings-head { max-width: 1280px; margin: 0 auto 20px; }'
              + '\n.wb-settings-grid { max-width: 1280px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; align-items: start; }'
              + '\n.wb-settings-wide { grid-column: 1 / -1; }'
              + '\n@media (max-width: 1100px) { .wb-settings-grid { grid-template-columns: minmax(0, 1fr); } }'
              + '\n.wb-placement-list { display: flex; flex-direction: column; }'
              + '\n.wb-placement-row { transition: transform .18s ease, box-shadow .18s ease, background .18s ease; }'
              + '\n.wb-drag-grip { width: 14px; text-align: center; color: var(--dsw-alias-label-secondary); font-size: 12px; letter-spacing: -2px; cursor: grab; user-select: none; flex: 0 0 auto; opacity: .7; }'
              + '\n.wb-drag-grip:hover { opacity: 1; }'
              + '\n.wb-placement-row.dragging { position: fixed; z-index: 40; margin: 0; pointer-events: none; cursor: grabbing; transform: scale(1.02); border-radius: 10px; box-shadow: 0 18px 48px rgba(0,0,0,.35); background: var(--dsw-alias-bg-layer-2); transition: none; }'
              + '\n.wb-placement-row.placeholder { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent) !important; border: 1px dashed color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, transparent) !important; box-shadow: none; }'
              + '\n.wb-nav-item { position: relative; }'
              + '\n.wb-nav-label { max-width: 0; opacity: 0; overflow: hidden; white-space: nowrap; font-size: 12px; transition: max-width .18s ease, opacity .18s ease; }'
              + '\n.wb-nav-item:hover .wb-nav-label { max-width: 110px; opacity: 1; }'
              + '\n.wb-nav-item:hover { background: var(--dsw-alias-bg-layer-2) !important; color: var(--dsw-alias-label-primary) !important; }'
              + '\n.wb-view-tab[data-active="0"]:hover { background: var(--dsw-alias-bg-layer-1) !important; color: var(--dsw-alias-label-primary) !important; }'
              + '\n.wb-tab-glider { transition: transform .26s cubic-bezier(.4,0,.2,1), width .26s cubic-bezier(.4,0,.2,1); will-change: transform; }'
              + '\n@media (prefers-reduced-motion: reduce) { .wb-tab-glider { transition: none; } }'
              + '\n.wb-view-tab-badge { display: inline-flex; align-items: center; justify-content: center; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 999px; background: var(--dsw-alias-brand-primary); color: #fff; font-size: 10px; font-weight: 650; font-variant-numeric: tabular-nums; box-sizing: border-box; }'
              + '\n.wb-restart:hover { background: var(--dsw-alias-bg-layer-2) !important; color: var(--dsw-alias-label-primary) !important; border-color: var(--dsw-alias-border-l1) !important; }';
            document.head.append(tag);
            return () => tag.remove();
          }, 'workbench: spinner keyframes');
        }

        const api = createApi(ctx);
        ctx.effect(() => ctx.provide('workbench', api), 'workbench: provide api');

        layoutService = ctx.get('layout') || null;
        layoutGetter = () => ctx.get('layout') || null;

        // The shell's own overview lives above the tab row: it is reachable from
        // the top-bar "工作台" icon, so it registers a page without a tab.
        ctx.effect(() => api.registerView({
          id: 'workbench',
          title: '工作台',
          subtitle: '工作台总览：已接入的视图与浮窗',
          icon: IconWorkbenchTabs,
          component: WorkbenchOverview,
          order: -10,
          tab: false,
        }), 'workbench: overview view');

        // Settings page: no tab — it is reached from the gear in the system bar.
        ctx.effect(() => api.registerView({
          id: SETTINGS_VIEW_ID,
          title: '工作台设置',
          subtitle: '功能开关与已注册的模块',
          icon: IconSettings,
          component: WorkbenchSettings,
          order: -20,
          tab: false,
        }), 'workbench: settings view');

        // 密钥库：跟功能开关走，关掉时把 tab 一起摘掉。
        ctx.effect(() => {
          let dispose = null;
          const sync = () => {
            if (dispose) { dispose(); dispose = null; }
            if (features.getSnapshot().keys) {
              dispose = api.registerView({
                id: 'keys',
                title: '密钥',
                subtitle: '本机加密密钥库',
                icon: KeysIcon,
                component: KeysView,
                order: 45,
              });
            }
          };
          sync();
          const unsubscribe = features.subscribe(sync);
          return () => { unsubscribe(); if (dispose) dispose(); };
        }, 'workbench: keys view');

        const balance = createBalanceStore(ctx);
        try {
          ctx.effect(() => { balance.start(); return () => balance.stop(); }, 'workbench: balance polling');
        } catch (err) {
          console.warn('[workbench] balance polling failed', err);
        }
        const TopBar = createTopBar(ctx, balance);
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay', id: 'workbench-topbar', order: -100,
        }, TopBar));

        // ── 每轮费用 + 运行光效（迁移自 dsh-usage-hud） ──
        if (typeof document !== 'undefined') {
          ctx.effect(() => {
            const tag = document.createElement('style');
            tag.dataset.plugin = 'dsh-workbench:usage';
            tag.textContent = USAGE_STYLE;
            document.head.append(tag);
            return () => tag.remove();
          }, 'workbench: usage styles');
        }

        const TurnCost = createTurnCost();
        function TurnCostGated(props) {
          const enabled = useFeatures();
          if (!enabled.cost) return null;
          return h(TurnCost, props);
        }
        ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
          name: 'conversation.chat.turnTail',
          id: 'workbench-turn-cost',
          order: 600,
        }, TurnCostGated));

        // 注意：ctx.effect 接收的是「返回 dispose 的函数」。
        // 直接传 installGlow(ctx) 的返回值会让 effect 立刻执行清理，光效刚装上就被拆掉。
        // The switch can turn it off at runtime, so mount/unmount follows the store.
        ctx.effect(() => {
          let dispose = null;
          const sync = () => {
            if (dispose) { dispose(); dispose = null; }
            if (features.getSnapshot().glow) dispose = installGlow(ctx);
          };
          sync();
          const unsubscribe = features.subscribe(sync);
          return () => { unsubscribe(); if (dispose) dispose(); };
        }, 'workbench: glow');

        } catch (err) {
          console.error('[workbench] apply failed:', err);
        }
      },
    };
  },
});
