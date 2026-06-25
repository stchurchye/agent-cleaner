import { useState } from 'react';
import type { AppSettings } from '../types/settings';
import { HudPanel } from '../components/HudPanel';
import { PathPickerInput } from '../components/PathPickerInput';

type Props = {
  settings: AppSettings;
  onResetConsole: () => void;
  onChangeSettings: (next: AppSettings) => void;
};

const terminalModeText: Record<AppSettings['terminalMode'], string> = {
  external: '外部终端优先',
  embedded: '内嵌终端',
};

function RootEditor({
  title,
  subtitle,
  roots,
  onChange,
  placeholder,
}: {
  title: string;
  subtitle: string;
  roots: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
}) {
  const [input, setInput] = useState('');

  const add = () => {
    const trimmed = input.trim();
    if (!trimmed || roots.includes(trimmed)) return;
    onChange([...roots, trimmed]);
    setInput('');
  };

  return (
    <HudPanel title={title} subtitle={subtitle}>
      <div className="settings-list">
        {roots.length === 0 ? <div className="detail-row"><span>暂无目录，添加一个开始扫描。</span></div> : null}
        {roots.map((root) => (
          <div className="detail-row settings-root-row" key={root}>
            <strong className="mono">{root}</strong>
            <button
              type="button"
              className="command-button command-danger settings-root-remove"
              onClick={() => onChange(roots.filter((item) => item !== root))}
            >
              删除
            </button>
          </div>
        ))}
      </div>
      <div className="settings-add-row">
        <PathPickerInput value={input} onChange={setInput} placeholder={placeholder} />
        <button type="button" className="command-button command-primary" onClick={add} disabled={!input.trim()}>
          添加
        </button>
      </div>
    </HudPanel>
  );
}

export function SettingsPage({ settings, onResetConsole, onChangeSettings }: Props) {
  return (
    <div className="card-grid">
      <RootEditor
        title="项目扫描目录"
        subtitle="本地项目扫描入口"
        roots={settings.projectScanRoots}
        placeholder="/Users/hongpengwang/Projects"
        onChange={(next) => onChangeSettings({ ...settings, projectScanRoots: next })}
      />

      <RootEditor
        title="技能扫描目录"
        subtitle="Claude / Hermes / Codex 技能库"
        roots={settings.skillRoots}
        placeholder="/Users/hongpengwang/.claude/skills"
        onChange={(next) => onChangeSettings({ ...settings, skillRoots: next })}
      />

      <HudPanel title="运行设置" subtitle="分析和启动策略">
        <div className="settings-list">
          <div className="detail-row">
            <strong>Claude Code 命令</strong>
            <span className="mono">{settings.claudeCommand}</span>
          </div>
          <div className="detail-row">
            <strong>终端</strong>
            <span>{terminalModeText[settings.terminalMode]} / {settings.externalTerminalApp}</span>
          </div>
          <div className="detail-row">
            <strong>主题</strong>
            <span>{settings.themeMode} · 减少动效：{settings.reducedMotion ? '开启' : '关闭'}</span>
          </div>
        </div>
      </HudPanel>

      <HudPanel title="数据维护" subtitle="管理台展示记录">
        <div className="settings-list">
          <div className="detail-row">
            <strong>重置项目记录</strong>
            <span>把管理台项目卡片和处理过程重置为示例数据。不会删除真实项目文件夹，只清理展示记录。</span>
          </div>
        </div>
        <button type="button" className="command-button command-danger" onClick={onResetConsole}>重置为示例数据</button>
      </HudPanel>
    </div>
  );
}
