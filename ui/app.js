const { useState, useEffect, useRef } = React;

const GITHUB_COPILOT_MODELS = [
  { id: 'auto', name: 'Auto (自动选择)' },
  { id: 'claude-sonnet-5', name: 'Claude Sonnet 5' },
  { id: 'claude-opus-5', name: 'Claude Opus 5' },
  { id: 'claude-haiku-5', name: 'Claude Haiku 5' },
  { id: 'gpt-5.4', name: 'GPT 5.4' },
  { id: 'gpt-5.6', name: 'GPT 5.6' },
  { id: 'gemini-2.5-pro', name: 'Gemini 2.5 Pro' },
  { id: 'kimi-k2.7', name: 'Kimi K2.7' },
];

// Built-in slash commands for the input box autocomplete dropdown.
// These are merged with any dynamically-discovered commands cached from Copilot CLI.
const BUILTIN_SLASH_COMMANDS = [
  { name: '/help', description: '显示帮助信息' },
  { name: '/clear', description: '清除终端内容' },
  { name: '/model', description: '切换 AI 模型' },
  { name: '/agent', description: '切换自定义 Agent' },
  { name: '/exit', description: '退出 Copilot 会话' },
  { name: '/settings', description: '打开设置' },
  { name: '/permissions', description: '管理权限设置' },
  { name: '/allow-all', description: '允许所有工具自动运行' },
  { name: '/resume', description: '恢复最近的会话' },
  { name: '/compact', description: '压缩会话历史' },
  { name: '/context', description: '设置上下文窗口级别' },
  { name: '/terminal-setup', description: '配置终端集成' },
  { name: '/statusline', description: '切换状态栏显示' },
  { name: '/theme', description: '切换主题' },
  { name: '/version', description: '显示版本信息' },
  { name: '/update', description: '检查更新' },
  { name: '/diagnose', description: '诊断问题' },
  { name: '/feedback', description: '提交反馈' },
  { name: '/changelog', description: '查看更新日志' },
  { name: '/instructions', description: '查看系统指令' },
  { name: '/env', description: '查看环境变量' },
  { name: '/restart', description: '重启 Copilot' },
  { name: '/new', description: '开始新会话' },
  { name: '/fork', description: '派生当前会话' },
  { name: '/share', description: '分享会话' },
  { name: '/copy', description: '复制内容' },
  { name: '/search', description: '搜索代码' },
  { name: '/research', description: '深度研究' },
  { name: '/plan', description: '制定计划' },
  { name: '/refine', description: '优化提示词' },
  { name: '/ask', description: '询问问题' },
  { name: '/diff', description: '查看代码差异' },
  { name: '/pr', description: '创建 Pull Request' },
  { name: '/review', description: '代码审查' },
  { name: '/security-review', description: '安全审查' },
  { name: '/lsp', description: '语言服务器协议' },
  { name: '/ide', description: 'IDE 集成' },
  { name: '/delegate', description: '委派任务' },
  { name: '/fleet', description: '管理多个 Agent' },
  { name: '/autopilot', description: '自动模式' },
  { name: '/tasks', description: '查看任务列表' },
  { name: '/memory', description: '管理记忆' },
  { name: '/limits', description: '查看限额' },
  { name: '/login', description: '登录' },
  { name: '/logout', description: '登出' },
  { name: '/voice', description: '语音输入' },
  { name: '/user', description: '用户信息' },
  { name: '/subagents', description: '子 Agent 列表' },
  { name: '/cwd', description: '查看当前目录' },
  { name: '/list-dirs', description: '列出允许的目录' },
  { name: '/add-dir', description: '添加允许访问的目录' },
  { name: '/reset-allowed-tools', description: '重置允许的工具' },
  { name: '/mcp', description: 'MCP 服务器管理' },
  { name: '/skills', description: '查看可用技能' },
  { name: '/plugin', description: '插件管理' },
  { name: '/init', description: '初始化 Agent 环境' },
  { name: '/chronicle', description: '查看会话编年史' },
  { name: '/rewind', description: '回滚到之前的状态' },
  { name: '/remote', description: '远程会话' },
  { name: '/experimental', description: '实验性功能' },
  { name: '/app', description: '应用相关' },
  { name: '/keep-alive', description: '保持会话活跃' },
];

function App() {
  const [directories, setDirectories] = useState([]);
  const [activeDir, setActiveDir] = useState(null);
  const [configRoot, setConfigRoot] = useState('/Users/226838/Documents/company/copilot_cli_desktop');
  const [customAgents, setCustomAgents] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isReady, setIsReady] = useState(false);
  const [inputHeight, setInputHeight] = useState(120);
  const terminalContainerRef = useRef(null);
  const xtermRef = useRef(null);
  const inputRef = useRef(null);
  const isDraggingRef = useRef(false);
  const startYRef = useRef(0);
  const startHeightRef = useRef(120);
  const maxRowsRef = useRef(200);

  // Provider / Model state
  const [providerMode, setProviderMode] = useState('custom');
  const [customProvider, setCustomProvider] = useState({ baseUrl: '', apiKey: '', model: 'kimi-k2.6', type: 'openai' });
  const [copilotModel, setCopilotModel] = useState('auto');
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  // Terminal max rows (fixed so content never shrinks; viewport scrolls instead)
  const [maxTerminalRows, setMaxTerminalRows] = useState(200);

  // Slash command autocomplete state
  const [slashCommands, setSlashCommands] = useState(BUILTIN_SLASH_COMMANDS);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [dropdownFilter, setDropdownFilter] = useState('');
  const dropdownRef = useRef(null);

  // Load directories, config root, custom agents, provider config
  useEffect(function() {
    window.electronAPI.getDirectories().then(function(dirs) {
      setDirectories(dirs);
    });
    window.electronAPI.getConfigRoot().then(function(root) {
      if (root) setConfigRoot(root);
    });
    window.electronAPI.getAvailableAgents().then(function(agents) {
      setCustomAgents(agents || []);
    });
    window.electronAPI.getProviderConfig().then(function(cfg) {
      if (cfg.providerMode) setProviderMode(cfg.providerMode);
      if (cfg.customProvider) setCustomProvider(cfg.customProvider);
      if (cfg.copilotModel) setCopilotModel(cfg.copilotModel);
    });

    // Load maxTerminalRows from localStorage
    try {
      var cachedMaxRows = localStorage.getItem('copilot_max_terminal_rows');
      if (cachedMaxRows) {
        var parsed = parseInt(cachedMaxRows, 10);
        if (!isNaN(parsed) && parsed >= 50 && parsed <= 1000) {
          setMaxTerminalRows(parsed);
          maxRowsRef.current = parsed;
        }
      }
    } catch (e) {
      // ignore localStorage errors
    }

    // Load cached slash commands from localStorage (merged with builtins)
    try {
      var cached = localStorage.getItem('copilot_slash_commands');
      if (cached) {
        var parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Merge: builtins as base, cached items override or append
          var mergedMap = {};
          BUILTIN_SLASH_COMMANDS.forEach(function(c) { mergedMap[c.name] = c; });
          parsed.forEach(function(c) { if (c && c.name) mergedMap[c.name] = c; });
          var merged = Object.values(mergedMap);
          merged.sort(function(a, b) { return a.name.localeCompare(b.name); });
          setSlashCommands(merged);
        }
      }
    } catch (e) {
      // ignore localStorage errors
    }
  }, []);

  // Initialize xterm
  useEffect(function() {
    if (!terminalContainerRef.current) return;

    const term = new Terminal({
      theme: {
        background: '#0d1117',
        foreground: '#c9d1d9',
        cursor: '#c9d1d9',
        selectionBackground: '#1f6feb',
        black: '#161b22',
        red: '#ff7b72',
        green: '#7ee787',
        yellow: '#e3b341',
        blue: '#79c0ff',
        magenta: '#d2a8ff',
        cyan: '#56d4dd',
        white: '#c9d1d9',
        brightBlack: '#484f58',
        brightRed: '#ffa198',
        brightGreen: '#56d364',
        brightYellow: '#e3b341',
        brightBlue: '#79c0ff',
        brightMagenta: '#d2a8ff',
        brightCyan: '#39c5cf',
        brightWhite: '#f0f6fc',
      },
      fontFamily: 'Menlo, Monaco, "SF Mono", "Courier New", monospace',
      fontSize: 13,
      cursorBlink: true,
      scrollback: 10000,
      disableStdin: false,
      allowTransparency: true,
    });

    term.open(terminalContainerRef.current);
    // Explicitly disable all mouse-tracking modes so the local selection and
    // scroll behaviour are never hijacked by the hosted CLI.
    term.write('\x1b[?1000;1001;1002;1003;1004;1005;1006;1015l');
    term.write('\r\n\x1b[38;5;240m选择一个项目目录开始对话...\x1b[0m\r\n');
    xtermRef.current = term;

    // Enable copying on selection via Electron clipboard API (more reliable
    // than navigator.clipboard inside Electron).
    term.onSelectionChange(function() {
      const selection = term.getSelection();
      if (selection && selection.trim().length > 0) {
        window.electronAPI.writeClipboard(selection);
      }
    });

    // Context menu for copy / select all on the terminal canvas area.
    const contextMenuEl = document.createElement('div');
    contextMenuEl.className = 'terminal-context-menu';
    contextMenuEl.style.display = 'none';
    contextMenuEl.innerHTML =
      '<div class="tcm-item" data-action="copy">复制</div>' +
      '<div class="tcm-item" data-action="selectAll">全选</div>';
    document.body.appendChild(contextMenuEl);

    function showContextMenu(x, y) {
      contextMenuEl.style.display = 'block';
      const rect = contextMenuEl.getBoundingClientRect();
      let left = x;
      let top = y;
      if (left + rect.width > window.innerWidth) left = window.innerWidth - rect.width - 8;
      if (top + rect.height > window.innerHeight) top = window.innerHeight - rect.height - 8;
      contextMenuEl.style.left = left + 'px';
      contextMenuEl.style.top = top + 'px';
    }

    function hideContextMenu() {
      contextMenuEl.style.display = 'none';
    }

    const onContextMenu = function(e) {
      // Only show custom menu inside the terminal area.
      if (!terminalContainerRef.current.contains(e.target)) return;
      e.preventDefault();
      showContextMenu(e.clientX, e.clientY);
    };

    const onMenuItemClick = function(e) {
      const action = e.target.getAttribute('data-action');
      if (action === 'copy') {
        const selection = term.getSelection();
        if (selection) window.electronAPI.writeClipboard(selection);
      } else if (action === 'selectAll') {
        term.selectAll();
        const selection = term.getSelection();
        if (selection) window.electronAPI.writeClipboard(selection);
      }
      hideContextMenu();
    };

    const onDocClick = function() {
      hideContextMenu();
    };

    terminalContainerRef.current.addEventListener('contextmenu', onContextMenu);
    contextMenuEl.addEventListener('click', onMenuItemClick);
    document.addEventListener('click', onDocClick);

    let pending = '';
    const mouseModes = ['1000','1001','1002','1003','1004','1005','1006','1015'];

    const dataHandler = function(data) {
      let combined = pending + data;

      // Strip mouse-mode ANSI sequences so the user can still select/scroll
      // after copilot (or any underlying library) enables them.
      // Handle multi-parameter sequences like \x1b[?1000;1002;1006h as well.
      combined = combined.replace(/\x1b\[\?([\d;]*)([hl])/g, function(match, params, flag) {
        var parts = params.split(';');
        var filtered = parts.filter(function(p) { return !mouseModes.includes(p); });
        if (filtered.length === parts.length) return match;
        if (filtered.length === 0) return '';
        return '\x1b[?' + filtered.join(';') + flag;
      });

      // Keep up to 16 trailing bytes if they start with ESC, in case an
      // escape sequence was split across IPC chunks.
      pending = '';
      if (combined.length > 16) {
        var lastEsc = combined.lastIndexOf('\x1b');
        if (lastEsc !== -1 && lastEsc >= combined.length - 16) {
          pending = combined.substring(lastEsc);
          combined = combined.substring(0, lastEsc);
        }
      }

      if (combined) {
        term.write(combined);
      }
      setIsReady(true);
    };
    window.electronAPI.onPtyData(dataHandler);

    const exitHandler = function(code) {
      term.write('\r\n\x1b[91mCopilot 已退出 (code: ' + code + ')。选择其他目录重新启动。\x1b[0m\r\n');
      setIsReady(false);
    };
    window.electronAPI.onPtyExit(exitHandler);

    // Handle resize
    // Use a fixed maxTerminalRows so historical lines are never removed from the
    // DOM. The xterm viewport scrolls when the container is smaller.
    const resizeObserver = new ResizeObserver(function(entries) {
      if (!xtermRef.current) return;
      const { width, height } = entries[0].contentRect;
      const { cw, ch } = measureCellSize();
      // Reserve a small margin for scrollbar / rounding
      const scrollbar = 8;
      const cols = Math.floor((width - scrollbar) / cw);
      if (cols > 20) {
        xtermRef.current.resize(cols, maxRowsRef.current);
        window.electronAPI.resizePty && window.electronAPI.resizePty(cols, maxRowsRef.current);
      }
    });
    resizeObserver.observe(terminalContainerRef.current);

    return function() {
      resizeObserver.disconnect();
      window.electronAPI.removeAllListeners('pty-data');
      window.electronAPI.removeAllListeners('pty-exit');
      if (terminalContainerRef.current) {
        terminalContainerRef.current.removeEventListener('contextmenu', onContextMenu);
      }
      contextMenuEl.removeEventListener('click', onMenuItemClick);
      document.removeEventListener('click', onDocClick);
      if (contextMenuEl.parentNode) contextMenuEl.parentNode.removeChild(contextMenuEl);
      term.dispose();
      xtermRef.current = null;
    };
  }, []);

  const handleAddDirectory = function() {
    window.electronAPI.addDirectory().then(function(result) {
      if (result.success) {
        setDirectories(result.directories);
      }
    });
  };

  const handleRemoveDirectory = function(dir) {
    window.electronAPI.removeDirectory(dir).then(function(dirs) {
      setDirectories(dirs);
      if (activeDir === dir) {
        setActiveDir(null);
        setIsReady(false);
        if (xtermRef.current) {
          xtermRef.current.clear();
          xtermRef.current.write('\x1b[?1000;1001;1002;1003;1004;1005;1006;1015l');
          xtermRef.current.write('\r\n\x1b[38;5;240m选择一个项目目录开始对话...\x1b[0m\r\n');
        }
      }
    });
  };

  // Sync maxTerminalRows changes to ref, localStorage, and xterm
  useEffect(function() {
    maxRowsRef.current = maxTerminalRows;
    try {
      localStorage.setItem('copilot_max_terminal_rows', String(maxTerminalRows));
    } catch (e) { /* ignore */ }
    if (xtermRef.current && terminalContainerRef.current) {
      var rect = terminalContainerRef.current.getBoundingClientRect();
      var _m = measureCellSize();
      var _cols = Math.floor((rect.width - 8) / _m.cw);
      if (_cols > 20) {
        xtermRef.current.resize(_cols, maxTerminalRows);
        window.electronAPI.resizePty && window.electronAPI.resizePty(_cols, maxTerminalRows);
      }
    }
  }, [maxTerminalRows]);

  const handleSetConfigRoot = function() {
    window.electronAPI.setConfigRoot().then(function(result) {
      if (result.success) {
        setConfigRoot(result.configRoot);
      }
    });
  };

  const handleSwitchDirectory = function(dir) {
    if (dir === activeDir) return;
    setActiveDir(dir);
    setIsReady(false);
    if (xtermRef.current) {
      xtermRef.current.clear();
      xtermRef.current.write('\x1b[?1000;1001;1002;1003;1004;1005;1006;1015l');
      xtermRef.current.write('\r\n\x1b[92m正在启动 Copilot (目录: ' + dir + ')...\x1b[0m\r\n\r\n');
    }
    window.electronAPI.switchDirectory(dir);
  };

  // Provider / Model handlers
  const handleProviderModeChange = function(mode) {
    if (mode === providerMode) return;
    setProviderMode(mode);
    window.electronAPI.setProviderMode(mode).then(function() {
      if (activeDir) {
        setIsReady(false);
        if (xtermRef.current) {
          xtermRef.current.clear();
          xtermRef.current.write('\x1b[?1000;1001;1002;1003;1004;1005;1006;1015l');
          xtermRef.current.write('\r\n\x1b[92m切换Provider模式，正在重启 Copilot...\x1b[0m\r\n\r\n');
        }
        window.electronAPI.switchDirectory(activeDir);
      }
    });
  };

  const handleCopilotModelChange = function(model) {
    if (model === copilotModel) return;
    setCopilotModel(model);
    window.electronAPI.setCopilotModel(model).then(function() {
      // If already running in github-copilot mode, send /model command
      if (isReady && providerMode === 'github-copilot' && activeDir) {
        window.electronAPI.sendMessage('/model ' + model);
        if (xtermRef.current) {
          xtermRef.current.write('\r\n\x1b[38;5;240m[UI] 切换模型: ' + model + '\x1b[0m\r\n');
        }
      }
    });
  };

  const handleSaveCustomProvider = function(provider) {
    setCustomProvider(provider);
    window.electronAPI.setCustomProvider(provider).then(function() {
      if (activeDir && providerMode === 'custom') {
        setIsReady(false);
        if (xtermRef.current) {
          xtermRef.current.clear();
          xtermRef.current.write('\x1b[?1000;1001;1002;1003;1004;1005;1006;1015l');
          xtermRef.current.write('\r\n\x1b[92m更新自定义Provider配置，正在重启 Copilot...\x1b[0m\r\n\r\n');
        }
        window.electronAPI.switchDirectory(activeDir);
      }
    });
  };

  const handleSend = function() {
    if (!inputValue.trim() || !activeDir || !isReady) return;
    const msg = inputValue.trim();
    setInputValue('');
    window.electronAPI.sendMessage(msg);
    setTimeout(function() {
      inputRef.current && inputRef.current.focus();
    }, 50);
  };

  // Slash command helpers
  function getFilteredCommands() {
    if (!dropdownFilter) return slashCommands;
    var filter = dropdownFilter.toLowerCase();
    return slashCommands.filter(function(cmd) {
      return cmd.name.toLowerCase().includes(filter) ||
             (cmd.description && cmd.description.toLowerCase().includes(filter));
    });
  }

  function insertCommand(commandName) {
    var el = inputRef.current;
    if (!el) return;
    var val = inputValue;
    var pos = el.selectionStart || 0;
    var before = val.slice(0, pos);
    var after = val.slice(pos);
    // Find the start of the current slash command in the text before cursor
    var slashStart = before.lastIndexOf('/');
    if (slashStart === -1) slashStart = before.length;
    var newBefore = before.slice(0, slashStart) + commandName + ' ';
    var newValue = newBefore + after;
    setInputValue(newValue);
    setShowDropdown(false);
    setDropdownFilter('');
    setSelectedIndex(0);
    // Restore cursor after the inserted command + space
    setTimeout(function() {
      if (inputRef.current) {
        var newPos = newBefore.length;
        inputRef.current.setSelectionRange(newPos, newPos);
        inputRef.current.focus();
      }
    }, 0);
  }

  function updateDropdown(val, cursorPos) {
    var before = val.slice(0, cursorPos);
    var lastSlash = before.lastIndexOf('/');
    var lastNewline = before.lastIndexOf('\n');
    // Only show dropdown if we're at the very beginning or after a newline,
    // and there are no spaces between the slash and the cursor.
    if (lastSlash !== -1 && lastSlash > lastNewline) {
      var between = before.slice(lastSlash, cursorPos);
      if (!between.includes(' ')) {
        setDropdownFilter(between.slice(1)); // remove leading '/'
        setShowDropdown(true);
        setSelectedIndex(0);
        return;
      }
    }
    setShowDropdown(false);
    setDropdownFilter('');
    setSelectedIndex(0);
  }

  // Global keydown listener to ensure Cmd/Ctrl+Enter works even when focus is not in textarea
  useEffect(function() {
    function onGlobalKeyDown(e) {
      if (e.key !== 'Enter' || (!e.metaKey && !e.ctrlKey) || e.isComposing) return;
      if (!isReady || !activeDir) return;
      var el = inputRef.current;
      if (el && el.value.trim()) {
        e.preventDefault();
        var msg = el.value.trim();
        setInputValue('');
        window.electronAPI.sendMessage(msg);
        setTimeout(function() {
          inputRef.current && inputRef.current.focus();
        }, 50);
      }
    }
    document.addEventListener('keydown', onGlobalKeyDown);
    return function() {
      document.removeEventListener('keydown', onGlobalKeyDown);
    };
  }, [activeDir, isReady]);

  // Close slash dropdown when clicking outside
  useEffect(function() {
    function onDocClick(e) {
      if (!showDropdown) return;
      var wrapper = inputRef.current && inputRef.current.closest('.input-wrapper');
      var dropdown = dropdownRef.current;
      if (dropdown && dropdown.contains(e.target)) return;
      if (wrapper && wrapper.contains(e.target)) return;
      setShowDropdown(false);
    }
    document.addEventListener('click', onDocClick);
    return function() {
      document.removeEventListener('click', onDocClick);
    };
  }, [showDropdown]);

  // Auto-scroll slash dropdown to keep selected item visible
  useEffect(function() {
    if (!showDropdown || !dropdownRef.current) return;
    var dropdown = dropdownRef.current;
    var selected = dropdown.querySelector('.slash-dropdown-item.selected');
    if (selected) {
      selected.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex, showDropdown]);

  const handleResizeStart = function(e) {
    isDraggingRef.current = true;
    startYRef.current = e.clientY;
    startHeightRef.current = inputHeight;
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', handleResizeMove);
    window.addEventListener('mouseup', handleResizeEnd);
    window.addEventListener('blur', handleResizeEnd, { once: true });
  };

  const handleResizeMove = function(e) {
    if (!isDraggingRef.current) return;
    const delta = startYRef.current - e.clientY;
    const newHeight = Math.max(60, Math.min(400, startHeightRef.current + delta));
    setInputHeight(newHeight);
  };

  const handleResizeEnd = function() {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    window.removeEventListener('mousemove', handleResizeMove);
    window.removeEventListener('mouseup', handleResizeEnd);
    window.removeEventListener('blur', handleResizeEnd);
  };

  function measureCellSize() {
    const term = xtermRef.current;
    if (!term) return { cw: 9.6, ch: 18 };
    const span = document.createElement('span');
    span.style.font = term.options.fontSize + 'px ' + term.options.fontFamily;
    span.style.position = 'absolute';
    span.style.visibility = 'hidden';
    span.style.whiteSpace = 'nowrap';
    span.textContent = 'W';
    document.body.appendChild(span);
    const rect = span.getBoundingClientRect();
    document.body.removeChild(span);
    return { cw: rect.width || 9.6, ch: rect.height || 18 };
  }

  const handleKeyDown = function(e) {
    if (!activeDir || !isReady || e.isComposing) return;

    // If slash command dropdown is visible, handle navigation inside it
    if (showDropdown) {
      var filtered = getFilteredCommands();
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(function(idx) { return (idx + 1) % filtered.length; });
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(function(idx) { return (idx - 1 + filtered.length) % filtered.length; });
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        if (filtered.length > 0) {
          insertCommand(filtered[selectedIndex].name);
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowDropdown(false);
        return;
      }
    }

    // Command/Ctrl+Enter always sends the composed message
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleSend();
      return;
    }

    // Forward navigation keys to PTY
    let sequence = null;
    const el = inputRef.current;
    const val = inputValue;
    const pos = el ? Math.min(el.selectionStart || 0, el.selectionEnd || 0) : 0;
    const before = val.slice(0, pos);
    const after = val.slice(pos);
    const isFirstLine = !before.includes('\n');
    const isLastLine = !after.includes('\n');

    // Alt+arrow keys always go to PTY (for quick nav)
    if (e.altKey) {
      if (e.key === 'ArrowUp')       sequence = '\u001b\u001b[A';
      else if (e.key === 'ArrowDown') sequence = '\u001b\u001b[B';
    }
    // ArrowUp: only forward when cursor is on the first line (or empty)
    else if (e.key === 'ArrowUp' && isFirstLine)    sequence = '\u001b[A';
    // ArrowDown: only forward when cursor is on the last line
    else if (e.key === 'ArrowDown' && isLastLine)   sequence = '\u001b[B';
    else if (e.key === 'Home')       sequence = '\u001b[H';
    else if (e.key === 'End')        sequence = '\u001b[F';
    else if (e.key === 'Escape')     sequence = '\u001b';
    else if (e.key === 'Tab')        sequence = '\t';
    else if (e.key === 'Backspace' && !inputValue) sequence = '\u007f';
    else if (e.key === 'Enter' && !e.shiftKey && !inputValue.trim()) {
      // Plain Enter when textarea is empty → send Enter to PTY (e.g. confirm list selection)
      e.preventDefault();
      sequence = '\r';
    }

    if (sequence !== null) {
      e.preventDefault();
      window.electronAPI.sendRawInput && window.electronAPI.sendRawInput(sequence);
    }
  };

  // Render sidebar
  const sidebar = React.createElement('div', { className: 'sidebar', key: 'sidebar' }, [
    // Top: Project directories
    React.createElement('div', { className: 'sidebar-top', key: 'top' }, [
      React.createElement('div', { className: 'sidebar-header', key: 'header' }, [
        React.createElement('h2', { key: 'title' }, '项目目录'),
        React.createElement('button', {
          className: 'add-btn',
          onClick: handleAddDirectory,
          title: '添加目录',
          key: 'add'
        }, '+')
      ]),
      React.createElement('div', { className: 'directory-list', key: 'list' },
        directories.length === 0
          ? React.createElement('div', { className: 'empty-tip', key: 'empty' }, '点击 + 按钮添加项目目录')
          : directories.map(function(dir) {
              const name = dir.split('/').pop() || dir;
              return React.createElement('div', {
                key: dir,
                className: 'directory-item ' + (activeDir === dir ? 'active' : ''),
                onClick: function() { handleSwitchDirectory(dir); }
              }, [
                React.createElement('div', { className: 'dir-info', key: 'info' }, [
                  React.createElement('div', { className: 'dir-name', key: 'name' }, name),
                  React.createElement('div', { className: 'dir-path', key: 'path' }, dir)
                ]),
                React.createElement('button', {
                  className: 'remove-btn',
                  onClick: function(e) { e.stopPropagation(); handleRemoveDirectory(dir); },
                  title: '移除',
                  key: 'remove'
                }, '\u00d7')
              ]);
            })
      )
    ]),

    // Divider
    React.createElement('div', { className: 'sidebar-divider', key: 'divider' }),

    // Bottom: Config root
    React.createElement('div', { className: 'sidebar-bottom', key: 'bottom' }, [
      React.createElement('div', { className: 'config-header', key: 'cfg-header' }, [
        React.createElement('h2', { key: 'cfg-title' }, '🤖 配置根目录'),
        React.createElement('button', {
          className: 'config-edit-btn',
          onClick: handleSetConfigRoot,
          title: '修改根目录',
          key: 'cfg-edit'
        }, '✎')
      ]),
      React.createElement('div', { className: 'config-info', key: 'cfg-info' }, [
        React.createElement('div', { className: 'config-label', key: 'cfg-label' }, 'Agent / MCP / Skill'),
        React.createElement('div', {
          className: 'config-root-path',
          title: configRoot,
          key: 'cfg-path'
        }, configRoot)
      ]),
      React.createElement('div', { className: 'config-files', key: 'cfg-files' }, [
        React.createElement('div', { className: 'config-file-item', key: 'agents' }, '.agents/'),
        React.createElement('div', { className: 'config-file-item', key: 'mcp' }, 'mcp.json'),
        React.createElement('div', { className: 'config-file-item', key: 'agents-md' }, 'AGENTS.md')
      ])
    ])
  ]);

  // Render main panel
  const mainPanel = React.createElement('div', { className: 'main-panel', key: 'main' }, [
    React.createElement('div', { className: 'chat-header', key: 'header' }, [
      React.createElement('div', { className: 'chat-header-left', key: 'left' }, [
        React.createElement('h3', { key: 'title' },
          activeDir ? '\ud83d\udcc1 ' + activeDir.split('/').pop() : 'Copilot CLI Desktop'
        ),
        React.createElement('span', {
          className: 'status-badge ' + (isReady ? 'ready' : 'running'),
          key: 'status'
        }, isReady ? '\u5c31\u7eea' : '\u8fde\u63a5\u4e2d...')
      ]),
      React.createElement('select', {
        className: 'agent-select',
        value: '',
        disabled: !isReady || customAgents.length === 0,
        onChange: function(e) {
          const agentId = e.target.value;
          e.target.value = '';
          if (!agentId || !isReady) return;
          const agentObj = customAgents.find(function(a) { return a.id === agentId; });
          const agentName = agentObj ? agentObj.commandName || agentObj.name || agentId : agentId;
          window.electronAPI.sendMessage('/agent ' + agentName);
          if (xtermRef.current) {
            xtermRef.current.write('\r\n\x1b[38;5;240m[UI] \u5207\u6362 Agent: ' + agentName + '\x1b[0m\r\n');
          }
          setTimeout(function() {
            inputRef.current && inputRef.current.focus();
          }, 50);
        },
        key: 'agent-select'
      }, [
        React.createElement('option', { value: '', disabled: true, key: 'placeholder' },
          customAgents.length === 0 ? '暂无自定义 Agent' : '🤖 切换 Agent'
        )
      ].concat(customAgents.map(function(a) {
        return React.createElement('option', { value: a.id, key: 'custom-' + a.id }, a.name);
      }))),

      // Provider mode selector
      React.createElement('select', {
        className: 'provider-select',
        value: providerMode,
        onChange: function(e) { handleProviderModeChange(e.target.value); },
        title: '切换模型提供者',
        key: 'provider-select'
      }, [
        React.createElement('option', { value: 'custom', key: 'provider-custom' }, '⛅ 自定义Provider'),
        React.createElement('option', { value: 'github-copilot', key: 'provider-copilot' }, '🐙 GitHub Copilot')
      ]),

      // Model selector (GitHub Copilot mode)
      providerMode === 'github-copilot' && React.createElement('select', {
        className: 'model-select',
        value: copilotModel,
        disabled: !isReady,
        onChange: function(e) { handleCopilotModelChange(e.target.value); },
        title: '选择AI模型',
        key: 'model-select'
      }, GITHUB_COPILOT_MODELS.map(function(m) {
        return React.createElement('option', { value: m.id, key: 'model-' + m.id }, m.name);
      })),

      // Custom provider model label (Custom mode)
      providerMode === 'custom' && React.createElement('span', {
        className: 'custom-model-label',
        title: '当前模型: ' + customProvider.model,
        key: 'custom-model-label'
      }, customProvider.model || '未配置'),

      // DevTools button
      React.createElement('button', {
        className: 'devtools-btn',
        onClick: function() {
          if (window.electronAPI && window.electronAPI.openDevTools) {
            window.electronAPI.openDevTools();
          }
        },
        title: '打开开发者工具',
        key: 'devtools-btn'
      }, '🛠️'),

      // Settings button
      React.createElement('button', {
        className: 'settings-btn',
        onClick: function() { setShowSettingsModal(true); },
        title: '模型设置',
        key: 'settings-btn'
      }, '⚙️')
    ]),
    React.createElement('div', {
      className: 'terminal-container',
      ref: terminalContainerRef,
      key: 'terminal'
    }),
    React.createElement('div', {
      className: 'resize-handle',
      onMouseDown: handleResizeStart,
      key: 'resize'
    }, '\u22ef'),
    React.createElement('div', {
      className: 'input-area',
      style: { height: inputHeight + 'px' },
      key: 'input'
    }, [
      React.createElement('div', { className: 'input-wrapper', key: 'wrapper' }, [
        React.createElement('textarea', {
          ref: inputRef,
          className: 'chat-input',
          placeholder: activeDir ? '\u5728\u6b64\u8f93\u5165\u6d88\u606f...' : '\u8bf7\u5148\u5728\u5de6\u4fa7\u9009\u62e9\u4e00\u4e2a\u76ee\u5f55',
          value: inputValue,
          onChange: function(e) {
            var val = e.target.value;
            var pos = e.target.selectionStart || 0;
            setInputValue(val);
            updateDropdown(val, pos);
          },
          onKeyDown: handleKeyDown,
          onClick: function(e) {
            updateDropdown(inputValue, e.target.selectionStart || 0);
          },
          disabled: !activeDir || !isReady,
          key: 'textarea'
        }),
        React.createElement('button', {
          className: 'send-btn',
          onClick: handleSend,
          disabled: !activeDir || !inputValue.trim() || !isReady,
          title: '\u53d1\u9001',
          key: 'send'
        }, '\u27a4')
      ]),
      showDropdown && React.createElement('div', {
        className: 'slash-dropdown',
        ref: dropdownRef,
        key: 'slash-dropdown'
      }, function() {
        var filtered = getFilteredCommands();
        if (filtered.length === 0) {
          return React.createElement('div', { className: 'slash-dropdown-empty', key: 'empty' },
            '\u672a\u627e\u5230\u5339\u914d\u7684\u547d\u4ee4'
          );
        }
        return filtered.slice(0, 10).map(function(cmd, idx) {
          return React.createElement('div', {
            className: 'slash-dropdown-item ' + (idx === selectedIndex ? 'selected' : ''),
            key: 'cmd-' + cmd.name,
            onMouseEnter: function() { setSelectedIndex(idx); },
            onClick: function() { insertCommand(cmd.name); }
          }, [
            React.createElement('span', { className: 'slash-cmd-name', key: 'name' }, cmd.name),
            React.createElement('span', { className: 'slash-cmd-desc', key: 'desc' }, cmd.description || '')
          ]);
        });
      }()),
      React.createElement('div', { className: 'input-hint', key: 'hint' }, [
        React.createElement('kbd', { key: 'kbd1' }, '\u2318+Enter'),
        ' \u53d1\u9001 \u00b7 \u70b9\u51fb\u27a4 \u4e5f\u53ef\u53d1\u9001'
      ])
    ])
  ]);

  // Settings Modal component rendered inline
  const settingsModal = showSettingsModal && React.createElement('div', {
    className: 'modal-overlay',
    onClick: function(e) { if (e.target === e.currentTarget) setShowSettingsModal(false); },
    key: 'modal-overlay'
  }, React.createElement('div', { className: 'modal-content', key: 'modal-content' }, [
    React.createElement('div', { className: 'modal-header', key: 'modal-header' }, [
      React.createElement('h3', { key: 'modal-title' }, '设置'),
      React.createElement('button', {
        className: 'modal-close-btn',
        onClick: function() { setShowSettingsModal(false); },
        key: 'modal-close'
      }, '\u00d7')
    ]),

    React.createElement('div', { className: 'modal-body', key: 'modal-body' }, [
      // Provider mode section
      React.createElement('div', { className: 'form-group', key: 'form-mode' }, [
        React.createElement('label', { key: 'label-mode' }, 'Provider 模式'),
        React.createElement('select', {
          className: 'form-select',
          value: providerMode,
          onChange: function(e) { handleProviderModeChange(e.target.value); },
          key: 'select-mode'
        }, [
          React.createElement('option', { value: 'custom', key: 'opt-custom' }, '自定义Provider (BYOK)'),
          React.createElement('option', { value: 'github-copilot', key: 'opt-copilot' }, 'GitHub Copilot')
        ])
      ]),

      // Divider
      React.createElement('div', { className: 'modal-divider', key: 'divider' }),

      // Custom Provider settings (only shown in custom mode)
      providerMode === 'custom' && React.createElement(React.Fragment, { key: 'custom-settings' }, [
        React.createElement('div', { className: 'form-group', key: 'form-baseUrl' }, [
          React.createElement('label', { key: 'label-baseUrl' }, 'Base URL'),
          React.createElement('input', {
            className: 'form-input',
            type: 'text',
            placeholder: 'https://api.example.com/v1',
            defaultValue: customProvider.baseUrl,
            ref: function(el) { if (el) el.dataset.field = 'baseUrl'; },
            key: 'input-baseUrl'
          })
        ]),
        React.createElement('div', { className: 'form-group', key: 'form-apiKey' }, [
          React.createElement('label', { key: 'label-apiKey' }, 'API Key'),
          React.createElement('input', {
            className: 'form-input',
            type: 'password',
            placeholder: 'sk-...',
            defaultValue: customProvider.apiKey,
            ref: function(el) { if (el) el.dataset.field = 'apiKey'; },
            key: 'input-apiKey'
          })
        ]),
        React.createElement('div', { className: 'form-group', key: 'form-model' }, [
          React.createElement('label', { key: 'label-model' }, 'Model'),
          React.createElement('input', {
            className: 'form-input',
            type: 'text',
            placeholder: 'kimi-k2.6',
            defaultValue: customProvider.model,
            ref: function(el) { if (el) el.dataset.field = 'model'; },
            key: 'input-model'
          })
        ]),
        React.createElement('div', { className: 'form-group', key: 'form-type' }, [
          React.createElement('label', { key: 'label-type' }, 'Provider Type'),
          React.createElement('select', {
            className: 'form-select',
            defaultValue: customProvider.type || 'openai',
            ref: function(el) { if (el) el.dataset.field = 'type'; },
            key: 'select-type'
          }, [
            React.createElement('option', { value: 'openai', key: 'opt-openai' }, 'OpenAI-compatible'),
            React.createElement('option', { value: 'azure', key: 'opt-azure' }, 'Azure OpenAI'),
            React.createElement('option', { value: 'anthropic', key: 'opt-anthropic' }, 'Anthropic')
          ])
        ])
      ]),

      // GitHub Copilot model settings
      providerMode === 'github-copilot' && React.createElement('div', { className: 'form-group', key: 'form-copilot-model' }, [
        React.createElement('label', { key: 'label-copilot-model' }, '默认模型'),
        React.createElement('select', {
          className: 'form-select',
          value: copilotModel,
          onChange: function(e) { handleCopilotModelChange(e.target.value); },
          key: 'select-copilot-model'
        }, GITHUB_COPILOT_MODELS.map(function(m) {
          return React.createElement('option', { value: m.id, key: 'opt-model-' + m.id }, m.name);
        }))
      ]),

      // Divider
      React.createElement('div', { className: 'modal-divider', key: 'divider-terminal' }),

      // Terminal settings
      React.createElement('div', { className: 'form-group', key: 'form-max-rows' }, [
        React.createElement('label', { key: 'label-max-rows' }, '最大终端行数 (50-1000)'),
        React.createElement('input', {
          className: 'form-input',
          type: 'number',
          min: 50,
          max: 1000,
          value: maxTerminalRows,
          onChange: function(e) {
            var val = parseInt(e.target.value, 10);
            if (!isNaN(val) && val >= 50 && val <= 1000) {
              setMaxTerminalRows(val);
            }
          },
          key: 'input-max-rows'
        })
      ]),

      // Save button for custom provider
      providerMode === 'custom' && React.createElement('button', {
        className: 'modal-save-btn',
        onClick: function() {
          var modal = document.querySelector('.modal-content');
          var inputs = modal.querySelectorAll('[data-field]');
          var newProvider = {
            baseUrl: '',
            apiKey: '',
            model: 'kimi-k2.6',
            type: 'openai'
          };
          inputs.forEach(function(el) {
            var field = el.dataset.field;
            if (field && newProvider.hasOwnProperty(field)) {
              newProvider[field] = el.value;
            }
          });
          handleSaveCustomProvider(newProvider);
          setShowSettingsModal(false);
        },
        key: 'modal-save'
      }, '保存并应用')
    ])
  ]));

  return React.createElement('div', { className: 'app-container' }, [sidebar, mainPanel, settingsModal]);
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(React.createElement(App));
