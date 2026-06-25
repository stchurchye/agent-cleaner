import type { ProjectCardData } from '../types/project';
import type { ActivityLine } from '../types/activity';
import { AnalysisStatusBadge } from './AnalysisStatusBadge';

type Props = {
  project: ProjectCardData | null;
  activityLines: ActivityLine[];
  onClose: () => void;
  onOpenProject: (mode: 'claude' | 'codex') => void;
  onOpenFolder: () => void;
  onRemove: () => void;
};

const confidenceText: Record<ProjectCardData['startupGuess']['confidence'], string> = {
  low: '低',
  medium: '中',
  high: '高',
};

export function ProjectDetailDialog({ project, activityLines, onClose, onOpenProject, onOpenFolder, onRemove }: Props) {
  if (!project) return null;

  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <section className="dialog-panel project-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="project-detail-title" onClick={(event) => event.stopPropagation()}>
        <header className="dialog-header">
          <div>
            <p className="brand-kicker">{project.detectedType}</p>
            <h3 id="project-detail-title">{project.name}</h3>
            <p>{project.summaryOneLine}</p>
          </div>
          <div className="dialog-header-action">
            <AnalysisStatusBadge status={project.analysisStatus} />
            <button className="dialog-close" type="button" onClick={onClose} aria-label="关闭弹窗">×</button>
          </div>
        </header>

        <div className="project-detail-body">
          <div className="detail-list">
            <div className="detail-row">
              <strong>路径</strong>
              <span className="mono">{project.path}</span>
            </div>
            <div className="detail-row">
              <strong>项目用途</strong>
              <span>{project.purpose}</span>
            </div>
            <div className="detail-row">
              <strong>启动命令（可信度 {confidenceText[project.startupGuess.confidence]}）</strong>
              <code className="detail-code">{project.startupGuess.command}</code>
            </div>
            <div className="detail-row">
              <strong>技术栈</strong>
              <span className="chip-row">
                {project.techStack.map((item) => (
                  <span className="tech-chip" key={item}>{item}</span>
                ))}
                <span className="meta-chip">{project.isGitRepo ? 'Git' : '未 Git'}</span>
              </span>
            </div>
            {project.gitOrigin ? (
              <div className="detail-row">
                <strong>Git Origin</strong>
                <span className="mono">{project.gitOrigin}</span>
              </div>
            ) : null}
            {project.importantFiles.length > 0 ? (
              <div className="detail-row">
                <strong>关键文件</strong>
                <span className="mono">{project.importantFiles.join(' · ')}</span>
              </div>
            ) : null}
            <div className="detail-row">
              <strong>关键目录</strong>
              <span className="key-dir-list">
                {project.keyDirectories.map((dir) => (
                  <span className="key-dir-item" key={dir.path}>
                    <code>{dir.path}</code> <em>{dir.reason}</em>
                  </span>
                ))}
              </span>
            </div>
          </div>

          {activityLines.length > 0 ? (
            <div className="card-activity">
              <strong>处理过程</strong>
              <div className="console-lines">
                {activityLines.map((line, index) => (
                  <div className="console-line" key={index}>
                    <span className="console-time mono">{line.time}</span>
                    <span>{line.message}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <footer className="dialog-actions project-detail-actions">
          <button type="button" className="command-button command-secondary" onClick={onOpenFolder}>文件夹</button>
          <button type="button" className="command-button command-danger" onClick={onRemove}>移除</button>
          <span className="project-detail-actions-spacer" />
          <button type="button" className="command-button command-primary project-launch-button" onClick={() => onOpenProject('claude')}>Claude</button>
          <button type="button" className="command-button command-primary project-launch-button" onClick={() => onOpenProject('codex')}>Codex</button>
        </footer>
      </section>
    </div>
  );
}
