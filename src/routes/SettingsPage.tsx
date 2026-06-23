import type { AppSettings } from '../types/settings';
import { HudPanel } from '../components/HudPanel';

type Props = {
  settings: AppSettings;
  onResetConsole: () => void;
};

const terminalModeText: Record<AppSettings['terminalMode'], string> = {
  external: '外部终端优先',
  embedded: '内嵌终端',
};

export function SettingsPage({ settings, onResetConsole }: Props) {
  return (
    <div className="card-grid">
      <HudPanel title="项目扫描目录" subtitle="本地项目扫描入口">
        <div className="settings-list">
          {settings.projectScanRoots.map((root) => (
            <div className="detail-row" key={root}>
              <strong className="mono">{root}</strong>
              <span>候选项目会在此目录下被发现并生成扫描事实。</span>
            </div>
          ))}
        </div>
      </HudPanel>

      <HudPanel title="技能扫描目录" subtitle="Claude / Hermes 技能库">
        <div className="settings-list">
          {settings.skillRoots.map((root) => (
            <div className="detail-row" key={root}>
              <strong className="mono">{root}</strong>
              <span>扫描 SKILL.md 前置元数据，并合并 Hermes 使用记录。</span>
            </div>
          ))}
        </div>
      </HudPanel>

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
