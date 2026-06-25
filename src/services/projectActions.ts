import { invoke } from '@tauri-apps/api/core';

import type { ActivityLine } from '../types/activity';
import type { AppSettings } from '../types/settings';
import type { DiscoveredProject, ProjectAnalysisResult, ProjectCardData, ProjectScanResult } from '../types/project';
import type { SkillCardData } from '../types/skill';

export type ActionResult = {
  ok: boolean;
  message: string;
};

type LaunchOptions = {
  claudeCommand?: string;
  terminalApp?: string;
};

function isTauriRuntime() {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

async function callCommand(command: string, args: Record<string, unknown>, previewMessage: string): Promise<ActionResult> {
  if (!isTauriRuntime()) {
    return { ok: false, message: `浏览器预览模式未执行真实操作：${previewMessage}` };
  }

  try {
    const message = await invoke<string>(command, args);
    return { ok: true, message };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

type DataResult<T> = { ok: true; data: T } | { ok: false; message: string };

async function callDataCommand<T>(command: string, args: Record<string, unknown>, previewMessage: string): Promise<DataResult<T>> {
  if (!isTauriRuntime()) {
    return { ok: false, message: `浏览器预览模式未执行真实操作：${previewMessage}` };
  }

  try {
    const data = await invoke<T>(command, args);
    return { ok: true, data };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

export function scanProject(path: string) {
  return callDataCommand<ProjectScanResult>('scan_project', { path }, `扫描项目 ${path}`);
}

export function discoverProjects(scanRoots: string[], excludeRoots: string[]) {
  return callDataCommand<DiscoveredProject[]>('discover_projects', { scanRoots, excludeRoots }, '扫描目录发现项目');
}

export function runProjectAnalysis(path: string, claudeCommand?: string) {
  return callDataCommand<ProjectAnalysisResult>('run_project_analysis', { path, claudeCommand }, `调用 Claude Code 分析项目 ${path}`);
}

export function scanSkills(skillRoots: string[]) {
  return callDataCommand<SkillCardData[]>('scan_skills', { skillRoots }, '扫描 Claude/Hermes 技能目录');
}

export function translateSkillDescription(skillName: string, skillPath: string, claudeCommand?: string) {
  return callDataCommand<string>('translate_skill_description', { skillName, skillPath, claudeCommand }, '调用 Claude 生成中文技能简介');
}

export function copySkillTo(sourcePath: string, destRoot: string) {
  return callCommand('copy_skill_to', { sourcePath, destRoot }, `复制技能到 ${destRoot}`);
}

export function loadProjects() {
  return callDataCommand<ProjectCardData[] | null>('load_projects', {}, '读取 SQLite 项目记录');
}

export function saveProjects(projects: ProjectCardData[]) {
  return callCommand('save_projects', { projects }, '保存项目记录到 SQLite');
}

export function loadActivity() {
  return callDataCommand<Record<string, ActivityLine[]> | null>('load_activity', {}, '读取 SQLite 处理过程');
}

export function saveActivity(activity: Record<string, ActivityLine[]>) {
  return callCommand('save_activity', { activity }, '保存处理过程到 SQLite');
}

export function loadSkillsCache() {
  return callDataCommand<SkillCardData[] | null>('load_skills_cache', {}, '读取 SQLite 技能缓存');
}

export function saveSkillsCache(skills: SkillCardData[]) {
  return callCommand('save_skills_cache', { skills }, '保存技能缓存到 SQLite');
}

export function loadSettings() {
  return callDataCommand<AppSettings | null>('load_settings', {}, '读取设置');
}

export function saveSettings(settings: AppSettings) {
  return callCommand('save_settings', { settings }, '保存设置到 SQLite');
}

export function validateProjectFolder(path: string) {
  return callCommand('validate_project_folder', { path }, `验证项目文件夹 ${path}`);
}

export function openFolder(path: string) {
  return callCommand('open_folder', { path }, `用系统文件管理器打开 ${path}`);
}

export function openPath(path: string) {
  return callCommand('open_path', { path }, `打开路径 ${path}`);
}

export function launchClaudeCode(path: string, options: LaunchOptions = {}) {
  return callCommand(
    'launch_claude_code',
    { path, claudeCommand: options.claudeCommand, terminalApp: options.terminalApp },
    `在外部终端进入 ${path} 并执行 ${options.claudeCommand || 'claude'}`,
  );
}

export type ProjectOpenMode = 'claude' | 'codex' | 'xcode';

export function openProject(path: string, mode: ProjectOpenMode, options: LaunchOptions = {}, initialPrompt?: string) {
  const label = mode === 'xcode' ? 'Xcode' : (mode === 'codex' ? 'Codex' : (options.claudeCommand || 'Claude Code'));
  return callCommand(
    'open_project',
    { path, mode, claudeCommand: options.claudeCommand, terminalApp: options.terminalApp, initialPrompt },
    `用 ${label} 打开 ${path}`,
  );
}

export function runShellInTerminal(shellCommand: string, options: LaunchOptions = {}) {
  return callCommand(
    'run_shell_in_terminal',
    { shellCommand, terminalApp: options.terminalApp },
    `在终端执行 ${shellCommand}`,
  );
}

export function createFolder(path: string) {
  return callCommand('create_folder', { path }, `创建文件夹 ${path}`);
}

export function cloneRepository(repoUrl: string, targetPath: string) {
  return callCommand('clone_repository', { repoUrl, targetPath }, `clone ${repoUrl} 到 ${targetPath}`);
}
