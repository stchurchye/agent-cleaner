import { useEffect, useRef, useState } from 'react';
import { ActionDock } from './components/ActionDock';
import { AppShell } from './components/AppShell';
import { ProjectEntryDialog, type ProjectEntryMode, type ProjectEntryPayload } from './components/ProjectEntryDialog';
import { ProjectDetailDialog } from './components/ProjectDetailDialog';
import { SkillLaunchDialog } from './components/SkillLaunchDialog';
import { ConfirmDialog, type DialogState } from './components/ConfirmDialog';
import { SkillCopyDialog } from './components/SkillCopyDialog';
import { sampleProjects } from './data/sampleProjects';
import { sampleSettings } from './data/sampleSettings';
import { sampleSkills } from './data/sampleSkills';
import { ProjectLibraryPage } from './routes/ProjectLibraryPage';
import { SettingsPage } from './routes/SettingsPage';
import { SkillsLibraryPage } from './routes/SkillsLibraryPage';
import {
  copySkillTo,
  cloneRepository,
  createFolder,
  discoverProjects,
  launchClaudeCode,
  loadActivity,
  loadProjects,
  loadSettings,
  loadSkillsCache,
  openFolder,
  openProject,
  runProjectAnalysis,
  runShellInTerminal,
  saveActivity,
  saveProjects,
  saveSettings,
  saveSkillsCache,
  scanProject,
  scanSkills,
  translateSkillDescription,
  validateProjectFolder,
} from './services/projectActions';
import type { ActivityLine } from './types/activity';
import type { RouteKey } from './types/navigation';
import type { DiscoveredProject, ProjectAnalysisResult, ProjectCardData, ProjectScanResult } from './types/project';
import type { ProjectOpenMode } from './services/projectActions';
import type { AppSettings } from './types/settings';
import type { SkillCardData } from './types/skill';

const projectsStorageKey = 'local-console.projects.v1';
const activityStorageKey = 'local-console.activity.v1';

function normalizePath(...parts: string[]) {
  const [firstPart, ...restParts] = parts.map((part) => part.trim()).filter(Boolean);
  if (!firstPart) return '';

  const normalizedFirst = firstPart.replace(/\/+$/, '');
  const normalizedRest = restParts.map((part) => part.replace(/^\/+|\/+$/g, '')).filter(Boolean);
  return [normalizedFirst, ...normalizedRest].join('/');
}

function shellQuote(value: string) {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function createProjectId(mode: ProjectEntryPayload['mode']) {
  return `${mode}-${crypto.randomUUID()}`;
}

function basename(path: string) {
  const parts = path.trim().replace(/\/+$/, '').split('/').filter(Boolean);
  return parts[parts.length - 1] || '未命名项目';
}

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;

  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch {
    return fallback;
  }
}

function createProjectFromPayload(payload: ProjectEntryPayload): ProjectCardData {
  const now = new Date().toLocaleString('zh-CN', { hour12: false });

  if (payload.mode === 'local') {
    const name = basename(payload.path);
    return {
      id: createProjectId(payload.mode),
      name,
      path: payload.path,
      summaryOneLine: `已加入本地项目「${name}」，正在验证目录，后续接入 Claude Code 生成更准确的轻量理解卡片。`,
      purpose: '从已有文件夹加入管理台，先验证路径可用，再读取关键文件、识别技术栈并生成项目说明。',
      detectedType: '本地项目 · 验证中',
      isGitRepo: false,
      techStack: ['待扫描', 'Claude Code'],
      keyDirectories: [{ path: './', reason: '新加入的本地项目根目录，等待扫描关键文件。' }],
      startupGuess: { command: `cd ${shellQuote(payload.path)} && claude`, confidence: 'medium', reason: '本地项目加入后，默认使用 Claude Code 打开。' },
      importantFiles: [],
      analysisStatus: 'running',
      lastScannedAt: now,
      lastAnalyzedAt: now,
    };
  }

  const projectPath = normalizePath(payload.targetParent, payload.folderName);

  if (payload.mode === 'github') {
    return {
      id: createProjectId(payload.mode),
      name: payload.folderName,
      path: projectPath,
      summaryOneLine: `准备从 GitHub 拉取「${payload.folderName}」，新建文件夹后自动登记到管理台。`,
      purpose: `仓库地址：${payload.repoUrl}。流程为新建目标目录、clone、扫描关键文件、调用 Claude Code 生成项目卡片。`,
      detectedType: 'GitHub 项目 · 拉取中',
      isGitRepo: true,
      techStack: ['GitHub', 'Git', 'Claude Code'],
      keyDirectories: [{ path: './', reason: 'clone 完成后将扫描仓库根目录。' }],
      startupGuess: { command: `git clone ${shellQuote(payload.repoUrl)} ${shellQuote(projectPath)} && cd ${shellQuote(projectPath)} && claude`, confidence: 'medium', reason: 'GitHub 项目拉取完成后，默认使用 Claude Code 打开。' },
      importantFiles: ['README.md', 'package.json / go.mod / pyproject.toml / Cargo.toml'],
      analysisStatus: 'running',
      lastScannedAt: now,
      lastAnalyzedAt: now,
    };
  }

  return {
    id: createProjectId(payload.mode),
    name: payload.folderName,
    path: projectPath,
    summaryOneLine: `已规划新项目文件夹「${payload.folderName}」，创建后可直接用 Claude Code 启动。`,
    purpose: '用于快速启动一个新想法：先创建空文件夹和管理台卡片，再进入 Claude Code 开始 brainstorming / 初始化。',
    detectedType: '新建项目 · 创建中',
    isGitRepo: false,
    techStack: ['新项目', 'Claude Code'],
    keyDirectories: [{ path: './', reason: '新建空目录，等待初始化 README、代码和配置。' }],
    startupGuess: { command: `mkdir -p ${shellQuote(projectPath)} && cd ${shellQuote(projectPath)} && claude`, confidence: 'high', reason: '新项目启动优先进入 Claude Code。' },
    importantFiles: ['README.md'],
    analysisStatus: 'pending',
    lastScannedAt: now,
  };
}

function App() {
  const [activeRoute, setActiveRoute] = useState<RouteKey>('projects');
  const [projects, setProjects] = useState<ProjectCardData[]>(() => readStorage(projectsStorageKey, sampleProjects));
  const [selectedProjectId, setSelectedProjectId] = useState(() => readStorage<ProjectCardData[]>(projectsStorageKey, sampleProjects)[0]?.id ?? '');
  const [entryMode, setEntryMode] = useState<ProjectEntryMode | null>(null);
  const [settings, setSettings] = useState<AppSettings>(sampleSettings);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [launchSkill, setLaunchSkill] = useState<SkillCardData | null>(null);
  const [copySkill, setCopySkill] = useState<SkillCardData | null>(null);
  const [detailProjectId, setDetailProjectId] = useState<string | null>(null);
  const detailProject = detailProjectId ? (projects.find((p) => p.id === detailProjectId) ?? null) : null;
  const [dialog, setDialog] = useState<DialogState | null>(null);

  const confirmDialog = (title: string, message: string) =>
    new Promise<boolean>((resolve) => setDialog({ kind: 'confirm', title, message, resolve }));

  const alertDialog = (title: string, message: string) =>
    new Promise<void>((resolve) => setDialog({ kind: 'alert', title, message, resolve: () => resolve() }));
  const [storageLoaded, setStorageLoaded] = useState(false);
  const [skills, setSkills] = useState<SkillCardData[]>(sampleSkills);
  const [translatingSkillIds, setTranslatingSkillIds] = useState<Set<string>>(new Set());
  const [skillCategoryFilter, setSkillCategoryFilter] = useState<string>('all');
  const [skillSourceFilter, setSkillSourceFilter] = useState<string>('claude');
  const [skillScanMessage, setSkillScanMessage] = useState('正在扫描 Claude / Hermes 技能目录…');
  const [activityByProjectId, setActivityByProjectId] = useState<Record<string, ActivityLine[]>>(() => readStorage(activityStorageKey, {
    [sampleProjects[0]?.id ?? '']: [
      { time: '17:30:12', message: '等待选择项目或添加入口' },
      { time: '17:31:44', message: '加入项目后会自动验证目录并登记到管理台' },
    ],
  }));

  useEffect(() => {
    let cancelled = false;

    async function loadPersistedState() {
      const [projectsResult, activityResult] = await Promise.all([loadProjects(), loadActivity()]);
      if (cancelled) return;

      if (projectsResult.ok && projectsResult.data && projectsResult.data.length > 0) {
        setProjects(projectsResult.data);
        setSelectedProjectId(projectsResult.data[0]?.id ?? '');
      }
      if (activityResult.ok && activityResult.data) {
        setActivityByProjectId(activityResult.data);
      }
      setStorageLoaded(true);
    }

    loadPersistedState();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!storageLoaded) return;
    const timer = setTimeout(() => {
      saveProjects(projects);
    }, 300);
    return () => clearTimeout(timer);
  }, [projects, storageLoaded]);

  useEffect(() => {
    if (!storageLoaded) return;
    const timer = setTimeout(() => {
      saveActivity(activityByProjectId);
    }, 300);
    return () => clearTimeout(timer);
  }, [activityByProjectId, storageLoaded]);

  useEffect(() => {
    let cancelled = false;
    loadSettings().then((result) => {
      if (cancelled) return;
      if (result.ok && result.data) {
        setSettings((current) => ({ ...current, ...result.data }));
      }
      setSettingsLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!settingsLoaded) return;
    const timer = setTimeout(() => {
      saveSettings(settings);
    }, 300);
    return () => clearTimeout(timer);
  }, [settings, settingsLoaded]);

  useEffect(() => {
    if (!settingsLoaded) return;
    let cancelled = false;

    async function loadSkills() {
      const cache = await loadSkillsCache();
      if (cancelled) return;
      if (cache.ok && cache.data && cache.data.length > 0) {
        setSkills(cache.data);
        setSkillScanMessage(`已从缓存载入 ${cache.data.length} 个技能，正在后台刷新…`);
      }

      const result = await scanSkills(settings.skillRoots);
      if (cancelled) return;

      if (result.ok) {
        const next = result.data.length > 0 ? result.data : sampleSkills;
        setSkills(next);
        setSkillScanMessage(result.data.length > 0 ? `已扫描 ${result.data.length} 个技能。` : '未扫描到技能，已显示示例数据。');
        saveSkillsCache(next);
        if (result.data.length > 0) {
          autoTranslateSkills(result.data);
        }
      } else {
        setSkills((current) => (current.length > 0 ? current : sampleSkills));
        setSkillScanMessage(`技能扫描失败，已显示缓存或示例数据：${result.message}`);
      }
    }

    loadSkills();
    return () => {
      cancelled = true;
    };
  }, [settingsLoaded]);

  const pushActivity = (projectId: string, message: string) => {
    const now = new Date();
    const time = now.toLocaleTimeString('zh-CN', { hour12: false });
    setActivityByProjectId((current) => ({
      ...current,
      [projectId]: [...(current[projectId] ?? []), { time, message }].slice(-6),
    }));
  };

  const updateProject = (projectId: string, updater: (project: ProjectCardData) => ProjectCardData) => {
    setProjects((currentProjects) => currentProjects.map((project) => (
      project.id === projectId ? updater(project) : project
    )));
  };

  const updateProjectStatus = (projectId: string, analysisStatus: ProjectCardData['analysisStatus']) => {
    updateProject(projectId, (project) => ({ ...project, analysisStatus }));
  };

  const applyProjectScan = (projectId: string, scan: ProjectScanResult) => {
    updateProject(projectId, (project) => ({
      ...project,
      name: scan.name || project.name,
      path: scan.path,
      gitOrigin: scan.gitOrigin ?? project.gitOrigin,
      summaryOneLine: scan.summaryOneLine,
      purpose: scan.purpose,
      detectedType: scan.detectedType,
      isGitRepo: scan.isGitRepo,
      techStack: scan.techStack,
      keyDirectories: scan.keyDirectories,
      startupGuess: scan.startupGuess,
      importantFiles: scan.importantFiles,
      analysisStatus: 'ready',
      lastScannedAt: new Date().toLocaleString('zh-CN', { hour12: false }),
    }));
  };

  const runProjectScan = async (projectId: string, path: string) => {
    updateProjectStatus(projectId, 'running');
    pushActivity(projectId, '正在扫描项目结构：识别配置文件、技术栈、关键目录和启动命令。');
    const result = await scanProject(path);
    if (result.ok) {
      applyProjectScan(projectId, result.data);
      pushActivity(projectId, '扫描完成：已更新项目简介、技术栈、关键目录和启动命令猜测。');
      return true;
    }

    pushActivity(projectId, result.message);
    updateProjectStatus(projectId, 'failed');
    return false;
  };

  const applyProjectAnalysis = (projectId: string, analysis: ProjectAnalysisResult) => {
    updateProject(projectId, (project) => ({
      ...project,
      summaryOneLine: analysis.summaryOneLine,
      purpose: analysis.purpose,
      techStack: analysis.techStack.length > 0 ? analysis.techStack : project.techStack,
      keyDirectories: analysis.keyDirectories.length > 0 ? analysis.keyDirectories : project.keyDirectories,
      startupGuess: analysis.startupGuess,
      importantFiles: analysis.importantFiles.length > 0 ? analysis.importantFiles : project.importantFiles,
      analysisStatus: 'ready',
      lastAnalyzedAt: new Date().toLocaleString('zh-CN', { hour12: false }),
    }));
  };

  const runClaudeAnalysis = async (projectId: string, path: string) => {
    updateProjectStatus(projectId, 'running');
    pushActivity(projectId, '正在调用本机 Claude Code：读取项目摘要 → 生成轻量项目卡片 JSON。');
    const result = await runProjectAnalysis(path, settings.claudeCommand);
    if (result.ok) {
      applyProjectAnalysis(projectId, result.data);
      const unknownMessage = result.data.unknowns.length > 0 ? ` 未确定项：${result.data.unknowns.slice(0, 2).join('；')}` : '';
      pushActivity(projectId, `Claude Code 分析完成，可信度：${result.data.confidence}.${unknownMessage}`);
      return true;
    }

    pushActivity(projectId, `Claude Code 分析失败：${result.message}`);
    updateProjectStatus(projectId, 'stale');
    return false;
  };

  const launchOptions = {
    claudeCommand: settings.claudeCommand,
    terminalApp: settings.externalTerminalApp,
  };

  const handleProjectEntry = async (payload: ProjectEntryPayload) => {
    const project = createProjectFromPayload(payload);
    setProjects((currentProjects) => [project, ...currentProjects]);
    setSelectedProjectId(project.id);
    setEntryMode(null);

    if (payload.mode === 'local') {
      pushActivity(project.id, `正在验证本地项目文件夹「${project.name}」。`);
      const result = await validateProjectFolder(project.path);
      pushActivity(project.id, result.message);
      if (result.ok) {
        const scanned = await runProjectScan(project.id, project.path);
        if (scanned) {
          await runClaudeAnalysis(project.id, project.path);
        }
      } else {
        updateProjectStatus(project.id, 'failed');
      }
      return;
    }

    if (payload.mode === 'github') {
      pushActivity(project.id, `正在新建目标文件夹并拉取「${project.name}」。`);
      const result = await cloneRepository(payload.repoUrl, project.path);
      pushActivity(project.id, result.message);
      if (result.ok) {
        const scanned = await runProjectScan(project.id, project.path);
        if (scanned) {
          await runClaudeAnalysis(project.id, project.path);
        }
      } else {
        updateProjectStatus(project.id, 'failed');
      }
      return;
    }

    pushActivity(project.id, `正在创建新项目文件夹「${project.name}」。`);
    const createResult = await createFolder(project.path);
    pushActivity(project.id, createResult.message);
    if (!createResult.ok) {
      updateProjectStatus(project.id, 'failed');
      return;
    }

    const scanned = await runProjectScan(project.id, project.path);
    if (!scanned) return;

    await runClaudeAnalysis(project.id, project.path);

    const launchResult = await launchClaudeCode(project.path, launchOptions);
    pushActivity(project.id, launchResult.message);
    if (!launchResult.ok) {
      updateProjectStatus(project.id, 'failed');
    }
  };

  const handleRemoveProject = async (project: ProjectCardData) => {
    const confirmed = await confirmDialog('移除项目', `确定从管理台移除「${project.name}」吗？\n\n这只会删除管理台里的展示记录，不会删除真实项目文件夹。`);
    if (!confirmed) return;

    setProjects((currentProjects) => currentProjects.filter((item) => item.id !== project.id));
    if (project.id === selectedProjectId) {
      const nextId = projects.find((item) => item.id !== project.id)?.id ?? '';
      setSelectedProjectId(nextId);
    }
    setActivityByProjectId((current) => {
      const { [project.id]: _removed, ...rest } = current;
      return rest;
    });
  };

  const handleOpenProject = async (project: ProjectCardData, mode: ProjectOpenMode) => {
    const result = await openProject(project.path, mode, launchOptions);
    pushActivity(project.id, result.message);
    if (!result.ok) {
      updateProjectStatus(project.id, 'failed');
    }
  };

  const handleRunStartup = async (project: ProjectCardData) => {
    const result = await runShellInTerminal(project.startupGuess.command, launchOptions);
    pushActivity(project.id, `启动命令：${result.message}`);
    if (!result.ok) {
      updateProjectStatus(project.id, 'failed');
    }
  };

  const handleOpenFolder = async (project: ProjectCardData) => {
    const result = await openFolder(project.path);
    pushActivity(project.id, result.message);
    if (!result.ok) {
      updateProjectStatus(project.id, 'failed');
    }
  };

  const autoTranslateRunningRef = useRef(false);

  const descriptionNeedsChinese = (description: string) =>
    /[a-zA-Z]/.test(description) && !/[一-鿿]/.test(description);

  const autoTranslateSkills = async (scanned: SkillCardData[]) => {
    if (autoTranslateRunningRef.current) return;
    const pending = scanned.filter((skill) => descriptionNeedsChinese(skill.description));
    if (pending.length === 0) return;

    autoTranslateRunningRef.current = true;
    setSkillScanMessage(`检测到 ${pending.length} 个技能尚无中文简介，正在逐个汉化…`);
    try {
      for (const skill of pending) {
        setTranslatingSkillIds((current) => new Set(current).add(skill.id));
        try {
          const result = await translateSkillDescription(skill.name, skill.path, settings.claudeCommand);
          if (result.ok && result.data) {
            setSkills((current) => current.map((item) => (
              item.id === skill.id ? { ...item, description: result.data } : item
            )));
          }
        } finally {
          setTranslatingSkillIds((current) => {
            const next = new Set(current);
            next.delete(skill.id);
            return next;
          });
        }
      }
      setSkillScanMessage(`已扫描 ${scanned.length} 个技能，汉化完成。`);
    } finally {
      autoTranslateRunningRef.current = false;
    }
  };

  const skillRootSource = (root: string): string => {
    if (root.includes('.codex')) return 'codex';
    if (root.includes('.hermes')) return 'hermes';
    return 'claude';
  };

  const copyTargets = copySkill
    ? settings.skillRoots
        .map((root) => ({ source: skillRootSource(root), root }))
        .filter((t) => t.source !== copySkill.source)
    : [];

  const handleConfirmCopySkill = async (destRoot: string) => {
    const skill = copySkill;
    setCopySkill(null);
    if (!skill) return;
    const result = await copySkillTo(skill.path, destRoot);
    if (result.ok) {
      await alertDialog('复制成功', result.message);
      handleRefreshSkills();
    } else {
      await alertDialog('复制失败', result.message);
    }
  };

  const handleLaunchInExisting = async (project: ProjectCardData, mode: 'claude' | 'codex', message: string) => {
    const skillName = launchSkill?.name ?? '';
    const initialPrompt = message.length > 0 ? message : skillName;
    setLaunchSkill(null);
    const result = await openProject(project.path, mode, launchOptions, initialPrompt);
    pushActivity(project.id, `用「${skillName}」打开 ${mode === 'codex' ? 'Codex' : 'Claude Code'}：${result.message}`);
    if (!result.ok) {
      updateProjectStatus(project.id, 'failed');
    }
  };

  const handleCreateAndLaunch = async (parent: string, folderName: string, mode: 'claude' | 'codex', message: string) => {
    const skillName = launchSkill?.name ?? '';
    const initialPrompt = message.length > 0 ? message : skillName;
    const projectPath = normalizePath(parent, folderName);
    setLaunchSkill(null);

    const createResult = await createFolder(projectPath);
    if (!createResult.ok) {
      await alertDialog('创建失败', createResult.message);
      return;
    }

    const now = new Date().toLocaleString('zh-CN', { hour12: false });
    const newCard: ProjectCardData = {
      id: `workspace-${crypto.randomUUID()}`,
      name: folderName,
      path: projectPath,
      summaryOneLine: `用技能「${skillName}」创建的工作区。`,
      purpose: `从技能入口新建的工作区文件夹，用于在此运行 ${mode === 'codex' ? 'Codex' : 'Claude Code'} 和「${skillName}」。`,
      detectedType: '工作区 · 空目录',
      isGitRepo: false,
      techStack: ['工作区', mode === 'codex' ? 'Codex' : 'Claude Code'],
      keyDirectories: [{ path: './', reason: '新建空目录，等待初始化。' }],
      startupGuess: { command: `cd ${shellQuote(projectPath)} && ${mode === 'codex' ? 'codex' : 'claude'}`, confidence: 'high', reason: '工作区默认用 Claude Code 打开。' },
      importantFiles: [],
      analysisStatus: 'pending',
      lastScannedAt: now,
    };
    setProjects((current) => [newCard, ...current]);
    setSelectedProjectId(newCard.id);
    pushActivity(newCard.id, `已为「${skillName}」创建工作区：${projectPath}`);

    const launchResult = await openProject(projectPath, mode, launchOptions, initialPrompt);
    pushActivity(newCard.id, launchResult.message);
    if (!launchResult.ok) {
      updateProjectStatus(newCard.id, 'failed');
    }
  };

  const handleRefreshSkills = async () => {
    setSkillScanMessage('正在重新扫描 Claude / Hermes / Codex 技能目录…');
    const result = await scanSkills(settings.skillRoots);
    if (result.ok) {
      const next = result.data.length > 0 ? result.data : sampleSkills;
      setSkills(next);
      setSkillScanMessage(result.data.length > 0 ? `已重新扫描 ${result.data.length} 个技能。` : '未扫描到技能，已显示示例数据。');
      saveSkillsCache(next);
      if (result.data.length > 0) {
        autoTranslateSkills(result.data);
      }
    } else {
      setSkills(sampleSkills);
      setSkillScanMessage(`技能扫描失败，已显示示例数据：${result.message}`);
    }
  };

  const [rescanAllRunning, setRescanAllRunning] = useState(false);

  const handleRescanAll = async () => {
    if (rescanAllRunning || projects.length === 0) return;
    setRescanAllRunning(true);
    try {
      for (const project of projects) {
        // 已成功分析过的（ready/stale）一律跳过，不限时间；
        // 只重扫 pending / failed / 从未分析过的项目。
        // 想强制重跑某项目，点卡片「分析」按钮。
        if (project.lastAnalyzedAt && (project.analysisStatus === 'ready' || project.analysisStatus === 'stale')) {
          continue;
        }
        try {
          const scanned = await runProjectScan(project.id, project.path);
          if (scanned) {
            await runClaudeAnalysis(project.id, project.path);
          }
        } catch (error) {
          updateProjectStatus(project.id, 'failed');
          pushActivity(project.id, `重扫时发生异常：${error instanceof Error ? error.message : String(error)}`);
        }
      }
    } finally {
      setRescanAllRunning(false);
    }
  };

  const handleResetConsole = async () => {
    const confirmed = await confirmDialog('重置项目记录', '确定要把管理台项目记录重置为示例数据吗？这不会删除真实项目文件夹，只清理管理台展示记录。');
    if (!confirmed) return;

    setProjects(sampleProjects);
    setSelectedProjectId(sampleProjects[0]?.id ?? '');
    setActivityByProjectId({
      [sampleProjects[0]?.id ?? '']: [
        { time: new Date().toLocaleTimeString('zh-CN', { hour12: false }), message: '已重置为示例项目数据。' },
      ],
    });
  };

  const handleDiscoverProjects = async () => {
    const result = await discoverProjects(settings.projectScanRoots, settings.skillRoots);
    if (!result.ok) {
      await alertDialog('扫描失败', `扫描目录失败：${result.message}`);
      return;
    }
    const discovered: DiscoveredProject[] = result.data;

    // 按 gitOrigin 和 path 建立现有项目索引，支持移动/改名后识别同一项目
    const existingByOrigin = new Map<string, ProjectCardData>();
    const existingByPath = new Map<string, ProjectCardData>();
    for (const project of projects) {
      if (project.gitOrigin) existingByOrigin.set(project.gitOrigin, project);
      existingByPath.set(project.path, project);
    }

    const now = new Date().toLocaleString('zh-CN', { hour12: false });
    const newCards: ProjectCardData[] = [];
    let movedCount = 0;

    for (const item of discovered) {
      const matchByOrigin = item.gitOrigin ? existingByOrigin.get(item.gitOrigin) : undefined;
      if (matchByOrigin) {
        // 同一 git origin：若路径变了，说明项目被移动/改名，更新路径而非新增
        if (matchByOrigin.path !== item.path) {
          updateProject(matchByOrigin.id, (project) => ({
            ...project,
            path: item.path,
            name: item.name,
            summaryOneLine: `检测到项目位置变更，已更新为 ${item.path}。`,
          }));
          pushActivity(matchByOrigin.id, `项目位置已更新：${matchByOrigin.path} → ${item.path}`);
          movedCount += 1;
        }
        continue;
      }
      if (existingByPath.has(item.path)) continue;

      newCards.push({
        id: `discovered-${crypto.randomUUID()}`,
        name: item.name,
        path: item.path,
        gitOrigin: item.gitOrigin,
        summaryOneLine: `从扫描目录发现：${item.name}。`,
        purpose: '通过扫描项目目录自动发现，加入后可进一步扫描和 Claude 分析。',
        detectedType: item.isGitRepo ? '本地项目 · Git' : '本地项目 · 待识别',
        isGitRepo: item.isGitRepo,
        techStack: ['待扫描'],
        keyDirectories: [{ path: './', reason: '项目根目录，等待扫描。' }],
        startupGuess: { command: `cd ${shellQuote(item.path)} && claude`, confidence: 'low', reason: '发现后默认用 Claude Code 打开，扫描后会校正。' },
        importantFiles: [],
        analysisStatus: 'pending' as const,
        lastScannedAt: now,
      });
    }

    if (newCards.length > 0) {
      setProjects((current) => [...newCards, ...current]);
      setSelectedProjectId(newCards[0]?.id ?? '');
    }
    await alertDialog('扫描完成', `扫描到 ${discovered.length} 个项目，新增 ${newCards.length} 个${movedCount > 0 ? `，更新 ${movedCount} 个已移动项目路径` : ''}。`);
  };

  const navItems = [
    { key: 'projects' as const, label: '项目库', count: projects.length },
    { key: 'skills' as const, label: '技能库', count: skills.length },
    { key: 'settings' as const, label: '设置', count: settings.skillRoots.length + settings.projectScanRoots.length },
  ];

  const titleMap: Record<RouteKey, { title: string; description: string }> = {
    projects: {
      title: '项目库',
      description: '本地项目卡片、AI 轻量理解和快捷启动动作。',
    },
    skills: {
      title: '技能库',
      description: 'Claude / Hermes 技能的统一索引和使用状态。',
    },
    settings: {
      title: '设置',
      description: '扫描根目录、Claude Code 命令、终端偏好和主题边界。',
    },
  };

  const quickActions = [
    {
      title: '添加本地项目',
      description: '手动添加已有文件夹，包括空的或还没内容的新项目目录。',
      buttonLabel: '选择文件夹',
      tone: 'green' as const,
      onClick: () => setEntryMode('local'),
    },
    {
      title: '拉取 GitHub 项目',
      description: '粘贴仓库地址后先新建目标文件夹，再 clone、登记和后续分析。',
      buttonLabel: '粘贴并新建',
      tone: 'purple' as const,
      onClick: () => setEntryMode('github'),
    },
    {
      title: '新建项目文件夹',
      description: '快速创建空文件夹，建卡后用 Claude Code 打开，适合启动新想法。',
      buttonLabel: '新建并启动',
      tone: 'orange' as const,
      onClick: () => setEntryMode('new'),
    },
  ];

  return (
    <AppShell activeRoute={activeRoute} navItems={navItems} onNavigate={setActiveRoute}>
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-title">
            <h2>{titleMap[activeRoute].title}</h2>
            <p>{titleMap[activeRoute].description}</p>
          </div>
          {activeRoute === 'projects' ? (
            <div className="topbar-actions">
              <button
                type="button"
                className="command-button command-secondary"
                onClick={handleDiscoverProjects}
              >
                重新扫描项目
              </button>
              <button
                type="button"
                className="command-button command-secondary"
                onClick={handleRescanAll}
                disabled={rescanAllRunning || projects.length === 0}
              >
                {rescanAllRunning ? '正在解析全部项目…' : '解析全部项目'}
              </button>
            </div>
          ) : null}
        </header>

        {activeRoute === 'projects' ? <ActionDock actions={quickActions} /> : null}

        {activeRoute === 'projects' ? (
          <section className="scroll-area">
            <ProjectLibraryPage
              projects={projects}
              onSelectProject={(id) => {
                setSelectedProjectId(id);
                const target = projects.find((p) => p.id === id);
                if (target) setDetailProjectId(target.id);
              }}
              onOpenProject={handleOpenProject}
              onRunStartup={handleRunStartup}
              onOpenFolder={handleOpenFolder}
              onRemoveProject={handleRemoveProject}
            />
          </section>
        ) : null}

        {activeRoute === 'skills' ? (
          <section className="scroll-area">
            <SkillsLibraryPage
              skills={skills}
              scanMessage={skillScanMessage}
              translatingIds={translatingSkillIds}
              filter={skillCategoryFilter}
              onFilterChange={setSkillCategoryFilter}
              sourceFilter={skillSourceFilter}
              onSourceFilterChange={setSkillSourceFilter}
              onRefresh={handleRefreshSkills}
              onLaunchSkill={setLaunchSkill}
              onCopySkill={setCopySkill}
            />
          </section>
        ) : null}

        {activeRoute === 'settings' ? (
          <section className="scroll-area">
            <SettingsPage
              settings={settings}
              onResetConsole={handleResetConsole}
              onChangeSettings={setSettings}
            />
          </section>
        ) : null}
      </main>

      <ProjectEntryDialog mode={entryMode} onClose={() => setEntryMode(null)} onSubmit={handleProjectEntry} />
      <ProjectDetailDialog
        project={detailProject}
        activityLines={detailProject ? (activityByProjectId[detailProject.id] ?? []) : []}
        onClose={() => setDetailProjectId(null)}
        onOpenProject={(mode) => {
          if (detailProject) {
            handleOpenProject(detailProject, mode);
            setDetailProjectId(null);
          }
        }}
        onOpenFolder={() => {
          if (detailProject) {
            handleOpenFolder(detailProject);
            setDetailProjectId(null);
          }
        }}
        onRemove={() => {
          if (detailProject) {
            handleRemoveProject(detailProject);
            setDetailProjectId(null);
          }
        }}
      />
      <SkillLaunchDialog
        skill={launchSkill}
        projects={projects}
        onClose={() => setLaunchSkill(null)}
        onLaunchExisting={handleLaunchInExisting}
        onCreateAndLaunch={handleCreateAndLaunch}
      />
      <ConfirmDialog state={dialog} onClose={(value) => { dialog?.resolve(value); setDialog(null); }} />
      <SkillCopyDialog
        skill={copySkill}
        targets={copyTargets}
        onClose={() => setCopySkill(null)}
        onCopy={handleConfirmCopySkill}
      />
    </AppShell>
  );
}

export default App;
