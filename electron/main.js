const { app, BrowserWindow, ipcMain, dialog, Menu, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const pty = require('node-pty');

const CONFIG_PATH = path.join(os.homedir(), '.copilot-desktop-config.json');

let mainWindow;
let activePty = null;
let currentDir = process.env.HOME || process.cwd();

function loadConfig() {
  try {
    const data = fs.readFileSync(CONFIG_PATH, 'utf8');
    const parsed = JSON.parse(data);
    if (!parsed.configRoot) {
      parsed.configRoot = '/Users/226838/Documents/company/copilot_cli_desktop';
    }
    if (!parsed.providerMode) {
      parsed.providerMode = 'custom';
    }
    if (!parsed.customProvider) {
      parsed.customProvider = {
        baseUrl: process.env.COPILOT_PROVIDER_BASE_URL || '',
        apiKey: process.env.COPILOT_PROVIDER_API_KEY || '',
        model: process.env.COPILOT_MODEL || 'kimi-k2.6',
        type: process.env.COPILOT_PROVIDER_TYPE || 'openai',
      };
    }
    if (!parsed.copilotModel) {
      parsed.copilotModel = 'auto';
    }
    return parsed;
  } catch {
    return {
      directories: [],
      configRoot: '/Users/226838/Documents/company/copilot_cli_desktop',
      providerMode: 'custom',
      customProvider: {
        baseUrl: process.env.COPILOT_PROVIDER_BASE_URL || '',
        apiKey: process.env.COPILOT_PROVIDER_API_KEY || '',
        model: process.env.COPILOT_MODEL || 'kimi-k2.6',
        type: process.env.COPILOT_PROVIDER_TYPE || 'openai',
      },
      copilotModel: 'auto',
    };
  }
}

function saveConfig(config) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '../ui/index.html'));

  if (process.env.NODE_ENV === 'development') {
    mainWindow.webContents.openDevTools();
  }

  // Setup basic app menu so Copy/Paste/SelectAll shortcuts work across platforms
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'pasteAndMatchStyle' },
        { role: 'delete' },
        { role: 'selectAll' },
      ],
    },
  ];
  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (activePty) activePty.kill();
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// IPC Handlers
ipcMain.handle('get-config-root', () => {
  return loadConfig().configRoot;
});

ipcMain.handle('set-config-root', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    defaultPath: loadConfig().configRoot,
  });
  if (!result.canceled && result.filePaths.length > 0) {
    const dir = result.filePaths[0];
    const config = loadConfig();
    config.configRoot = dir;
    saveConfig(config);
    return { success: true, configRoot: dir };
  }
  return { success: false };
});

ipcMain.handle('open-devtools', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.openDevTools();
    return true;
  }
  return false;
});

// Model / Provider config IPC handlers
ipcMain.handle('get-provider-config', () => {
  const config = loadConfig();
  return {
    providerMode: config.providerMode || 'custom',
    customProvider: config.customProvider || {},
    copilotModel: config.copilotModel || 'auto',
  };
});

ipcMain.handle('set-provider-mode', (_, mode) => {
  const config = loadConfig();
  config.providerMode = mode === 'github-copilot' ? 'github-copilot' : 'custom';
  saveConfig(config);
  return { success: true, providerMode: config.providerMode };
});

ipcMain.handle('set-copilot-model', (_, model) => {
  const config = loadConfig();
  config.copilotModel = model || 'auto';
  saveConfig(config);
  return { success: true, copilotModel: config.copilotModel };
});

ipcMain.handle('set-custom-provider', (_, provider) => {
  const config = loadConfig();
  config.customProvider = {
    baseUrl: provider.baseUrl || '',
    apiKey: provider.apiKey || '',
    model: provider.model || 'kimi-k2.6',
    type: provider.type || 'openai',
  };
  saveConfig(config);
  return { success: true };
});

ipcMain.handle('get-available-agents', () => {
  const config = loadConfig();
  const root = config.configRoot || '/Users/226838/Documents/company/copilot_cli_desktop';
  const agentsDir = path.join(root, '.agents');
  const agents = [];
  try {
    const entries = fs.readdirSync(agentsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const configPath = path.join(agentsDir, entry.name, 'config.json');
        try {
          const data = fs.readFileSync(configPath, 'utf8');
          const cfg = JSON.parse(data);
          const agentName = cfg.name || entry.name;
          agents.push({
            id: entry.name,
            name: agentName,
            commandName: agentName,
          });
        } catch {
          agents.push({ id: entry.name, name: entry.name, commandName: entry.name });
        }
      }
    }
  } catch {
    // .agents not exist
  }
  return agents;
});

ipcMain.handle('get-directories', () => {
  return loadConfig().directories;
});

ipcMain.handle('add-directory', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
  });
  if (!result.canceled && result.filePaths.length > 0) {
    const dir = result.filePaths[0];
    const config = loadConfig();
    if (!config.directories.includes(dir)) {
      config.directories.push(dir);
      saveConfig(config);
    }
    return { success: true, directories: config.directories };
  }
  return { success: false };
});

ipcMain.handle('remove-directory', (_, dir) => {
  const config = loadConfig();
  config.directories = config.directories.filter((d) => d !== dir);
  saveConfig(config);
  return config.directories;
});

ipcMain.handle('switch-directory', (_, dir) => {
  currentDir = dir;
  if (activePty) {
    activePty.kill();
    activePty = null;
  }
  startCopilot(dir);
  return true;
});

ipcMain.handle('send-message', (_, message) => {
  if (activePty) {
    activePty.write(message + '\r');
    return true;
  }
  return false;
});

ipcMain.handle('send-raw-input', (_, sequence) => {
  if (activePty) {
    activePty.write(sequence);
    return true;
  }
  return false;
});

ipcMain.handle('interrupt-copilot', () => {
  if (activePty) {
    activePty.write('\u0003');
    return true;
  }
  return false;
});

ipcMain.handle('resize-pty', (_, cols, rows) => {
  if (activePty) {
    activePty.resize(cols, rows);
    return true;
  }
  return false;
});

ipcMain.handle('clipboard-copy', (_, text) => {
  clipboard.writeText(text || '');
  return true;
});

function syncAgentsToCopilotDir() {
  const config = loadConfig();
  const root = config.configRoot || '/Users/226838/Documents/company/copilot_cli_desktop';
  const sourceAgentsDir = path.join(root, '.agents');
  const targetAgentsDir = path.join(os.homedir(), '.copilot', 'agents');

  try {
    if (!fs.existsSync(sourceAgentsDir)) return;
    if (!fs.existsSync(targetAgentsDir)) {
      fs.mkdirSync(targetAgentsDir, { recursive: true });
    }

    const entries = fs.readdirSync(sourceAgentsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;

      const agentDir = path.join(sourceAgentsDir, entry.name);
      const configPath = path.join(agentDir, 'config.json');
      const systemPath = path.join(agentDir, 'system.md');

      if (!fs.existsSync(configPath)) continue;

      const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      const name = cfg.name || entry.name;
      const description = cfg.description || '';
      const model = cfg.model || '';
      const tools = Array.isArray(cfg.tools) ? cfg.tools : [];

      let body = '';
      if (fs.existsSync(systemPath)) {
        body = fs.readFileSync(systemPath, 'utf8').trim();
      }

      const yamlLines = ['---'];
      yamlLines.push(`name: ${name}`);
      if (description) yamlLines.push(`description: ${description}`);
      if (model) yamlLines.push(`model: ${model}`);
      if (tools.length > 0) {
        yamlLines.push('tools:');
        for (const t of tools) yamlLines.push(`  - ${t}`);
      }
      yamlLines.push('---');
      yamlLines.push('');

      const markdownContent = yamlLines.join('\n') + (body ? body + '\n' : '');
      const targetPath = path.join(targetAgentsDir, `${name}.md`);
      fs.writeFileSync(targetPath, markdownContent);
    }
  } catch (err) {
    console.error('Failed to sync agents:', err);
  }
}

function startCopilot(cwd) {
  if (activePty) {
    activePty.kill();
    activePty = null;
  }

  syncAgentsToCopilotDir();

  const shell = process.platform === 'win32' ? 'powershell.exe' : process.env.SHELL || 'bash';
  const config = loadConfig();

  // Always let the shell pick up its own rc files first, then we send
  // explicit commands via stdin to override/restore BYOK settings.
  const env = {
    ...process.env,
    COPILOT_CONFIG_ROOT: config.configRoot || '/Users/226838/Documents/company/copilot_cli_desktop',
  };

  activePty = pty.spawn(shell, [], {
    name: 'xterm-color',
    cols: 120,
    rows: 36,
    cwd: cwd,
    env,
  });

  // Capture the pty instance we're responsible for so that stale
  // event callbacks from a previously killed shell cannot leak
  // into the current terminal window.
  const thisPty = activePty;

  let buffer = '';
  let flushTimer = null;

  function flushBuffer() {
    // Only forward data if this is still the active pty.
    if (activePty === thisPty && buffer && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('pty-data', buffer);
    }
    buffer = '';
    flushTimer = null;
  }

  activePty.onData((data) => {
    // If activePty has already been replaced (user switched directories),
    // discard any leftover output from the old shell.
    if (activePty !== thisPty) return;
    buffer += data;
    if (!flushTimer) {
      flushTimer = setTimeout(flushBuffer, 30);
    }
  });

  activePty.onExit(({ exitCode }) => {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushBuffer();
    }
    // Only notify the renderer if this is still the active pty.
    // This prevents the "Copilot exited" message from appearing
    // in a newly created session after the user switched directories.
    if (activePty === thisPty && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('pty-exit', exitCode);
    }
    if (activePty === thisPty) {
      activePty = null;
    }
  });

  // After shell starts (zshrc/bashrc already sourced), we send a startup script
  // that explicitly unsets all BYOK env vars to override anything set in rc files.
  setTimeout(() => {
    if (activePty !== thisPty) return;

    const isWindows = process.platform === 'win32';
    const byokVars = [
      'COPILOT_PROVIDER_BASE_URL',
      'COPILOT_PROVIDER_API_KEY',
      'COPILOT_PROVIDER_BEARER_TOKEN',
      'COPILOT_PROVIDER_TYPE',
      'COPILOT_PROVIDER_WIRE_API',
      'COPILOT_PROVIDER_TRANSPORT',
      'COPILOT_PROVIDER_AZURE_API_VERSION',
      'COPILOT_PROVIDER_HEADERS',
      'COPILOT_PROVIDER_MODEL_ID',
      'COPILOT_PROVIDER_WIRE_MODEL',
      'COPILOT_PROVIDER_MAX_PROMPT_TOKENS',
      'COPILOT_PROVIDER_MAX_OUTPUT_TOKENS',
      'COPILOT_MODEL',
    ];

    let startupScript = '';

    if (isWindows) {
      if (config.providerMode === 'github-copilot') {
        byokVars.forEach((v) => { startupScript += `Remove-Item Env:${v} -ErrorAction SilentlyContinue; `; });
        startupScript += `copilot --model '${(config.copilotModel || 'auto').replace(/'/g, "''")}'`;
      } else {
        const cp = config.customProvider || {};
        if (cp.baseUrl) startupScript += `$env:COPILOT_PROVIDER_BASE_URL = '${cp.baseUrl.replace(/'/g, "''")}'; `;
        if (cp.apiKey) startupScript += `$env:COPILOT_PROVIDER_API_KEY = '${cp.apiKey.replace(/'/g, "''")}'; `;
        if (cp.model) startupScript += `$env:COPILOT_MODEL = '${cp.model.replace(/'/g, "''")}'; `;
        if (cp.type) startupScript += `$env:COPILOT_PROVIDER_TYPE = '${cp.type.replace(/'/g, "''")}'; `;
        startupScript += 'copilot';
      }
      activePty.write(startupScript + '\r');
    } else {
      if (config.providerMode === 'github-copilot') {
        // Unset ALL BYOK env vars so that nothing from zshrc can take effect.
        startupScript += `unset ${byokVars.join(' ')}; `;
        const model = config.copilotModel || 'auto';
        startupScript += `copilot --model '${model.replace(/'/g, "'\\''")}'`;
      } else {
        // Custom provider: only override the fields that the user explicitly set in the UI.
        // Fields left blank keep whatever zshrc/bashrc exported.
        const cp = config.customProvider || {};
        if (cp.baseUrl) startupScript += `export COPILOT_PROVIDER_BASE_URL='${cp.baseUrl.replace(/'/g, "'\\''")}'; `;
        if (cp.apiKey) startupScript += `export COPILOT_PROVIDER_API_KEY='${cp.apiKey.replace(/'/g, "'\\''")}'; `;
        if (cp.model) startupScript += `export COPILOT_MODEL='${cp.model.replace(/'/g, "'\\''")}'; `;
        if (cp.type) startupScript += `export COPILOT_PROVIDER_TYPE='${cp.type.replace(/'/g, "'\\''")}'; `;
        startupScript += 'copilot';
      }
      activePty.write(startupScript + '\r');
    }
  }, 800);
}
