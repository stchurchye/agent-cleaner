import type { ProjectCardData } from '../types/project';
import type { ActivityLine } from '../types/activity';
import { AnalysisStatusBadge } from '../components/AnalysisStatusBadge';
import { CommandStrip } from '../components/CommandStrip';
import { HudPanel } from '../components/HudPanel';
import { ScanConsole } from '../components/ScanConsole';

type Props = {
  project: ProjectCardData;
  activityLines: ActivityLine[];
  onAnalyze: () => void;
  onOpenClaudeCode: () => void;
  onRemove: () => void;
};

const confidenceText: Record<ProjectCardData['startupGuess']['confidence'], string> = {
  low: '低',
  medium: '中',
  high: '高',
};

export function ProjectDetailPanel({ project, activityLines, onAnalyze, onOpenClaudeCode, onRemove }: Props) {
  return (
    <div className="side-stack">
      <HudPanel
        title="当前项目"
        subtitle={project.name}
        action={<AnalysisStatusBadge status={project.analysisStatus} />}
      >
        <p className="project-summary">{project.summaryOneLine}</p>
        <p className="project-purpose">{project.purpose}</p>
        <div className="detail-list">
          <div className="detail-row">
            <strong>路径</strong>
            <span className="mono">{project.path}</span>
          </div>
          <div className="detail-row">
            <strong>启动命令猜测</strong>
            <span className="mono">{project.startupGuess.command}</span>
          </div>
          <div className="detail-row">
            <strong>加入流程</strong>
            <span>本地添加：选择文件夹 → 扫描 → Claude Code 分析。GitHub：粘贴仓库地址 → 新建目标文件夹 → clone → 自动分析。</span>
          </div>
          <div className="detail-row">
            <strong>移除说明</strong>
            <span>“从管理台移除”只删除这里的展示记录，不会删除真实项目文件夹。</span>
          </div>
        </div>
        <CommandStrip
          actions={[
            { label: '重新分析', onClick: onAnalyze },
            { label: 'Claude Code 打开', onClick: onOpenClaudeCode },
            { label: '从管理台移除', onClick: onRemove, tone: 'danger' },
          ]}
        />
      </HudPanel>

      <HudPanel title="关键目录" subtitle="AI 轻量项目卡片结构">
        <div className="detail-list">
          {project.keyDirectories.map((item) => (
            <div className="detail-row" key={item.path}>
              <strong className="mono">{item.path}</strong>
              <span>{item.reason}</span>
            </div>
          ))}
        </div>
      </HudPanel>

      <HudPanel title="处理过程" subtitle={`启动命令可信度：${confidenceText[project.startupGuess.confidence]}`}>
        <ScanConsole lines={activityLines} />
      </HudPanel>
    </div>
  );
}
