import { useEffect, useState } from 'react';
import type { ProjectCardData } from '../types/project';
import type { SkillCardData } from '../types/skill';

type Props = {
  skill: SkillCardData | null;
  mode: 'claude' | 'codex';
  projects: ProjectCardData[];
  onClose: () => void;
  onLaunchExisting: (project: ProjectCardData) => void;
  onCreateAndLaunch: (parent: string, folderName: string) => void;
};

const defaultParent = '/Users/hongpengwang/Workspace';

type Tab = 'existing' | 'new';

function isSafeFolderName(value: string) {
  const trimmed = value.trim();
  return Boolean(trimmed) && trimmed !== '.' && trimmed !== '..' && !trimmed.includes('/') && !trimmed.includes('\\');
}

export function SkillLaunchDialog({ skill, mode, projects, onClose, onLaunchExisting, onCreateAndLaunch }: Props) {
  const [tab, setTab] = useState<Tab>('existing');
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [parent, setParent] = useState(defaultParent);
  const [folderName, setFolderName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!skill) return;
    setError('');
    setTab('existing');
    setSelectedProjectId(projects[0]?.id ?? '');
    setParent(defaultParent);
    setFolderName('');
  }, [skill, projects]);

  if (!skill) return null;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    if (tab === 'existing') {
      const target = projects.find((project) => project.id === selectedProjectId);
      if (!target) {
        setError('请选择一个项目。');
        return;
      }
      onLaunchExisting(target);
      return;
    }

    const trimmedParent = parent.trim();
    const trimmedFolder = folderName.trim();
    if (!trimmedParent || !trimmedFolder) {
      setError('父目录和文件夹名都不能为空。');
      return;
    }
    if (!isSafeFolderName(trimmedFolder)) {
      setError('文件夹名只能是单个目录名，不能包含 /、\\、. 或 ..。');
      return;
    }
    onCreateAndLaunch(trimmedParent, trimmedFolder);
  };

  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <section className="dialog-panel" role="dialog" aria-modal="true" aria-labelledby="skill-launch-title" onClick={(event) => event.stopPropagation()}>
        <header className="dialog-header">
          <div>
            <p className="brand-kicker">技能优先入口</p>
            <h3 id="skill-launch-title">用「{skill.name}」开始 · {mode === 'codex' ? 'Codex' : 'Claude'}</h3>
            <p>选择一个已有项目打开{mode === 'codex' ? ' Codex' : ' Claude Code'}，或新建一个工作区文件夹。技能会自动可用。</p>
          </div>
          <button className="dialog-close" type="button" onClick={onClose} aria-label="关闭弹窗">×</button>
        </header>

        <form className="dialog-form" onSubmit={handleSubmit}>
          <div className="mode-switch">
            <button type="button" className={`mode-button ${tab === 'existing' ? 'active' : ''}`} onClick={() => setTab('existing')}>
              在已有项目中
            </button>
            <button type="button" className={`mode-button ${tab === 'new' ? 'active' : ''}`} onClick={() => setTab('new')}>
              新建文件夹
            </button>
          </div>

          {tab === 'existing' ? (
            <label>
              <span>选择项目</span>
              <select value={selectedProjectId} onChange={(event) => setSelectedProjectId(event.target.value)} required>
                {projects.length === 0 ? <option value="">（暂无项目，请先添加）</option> : null}
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>{project.name} — {project.path}</option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label>
                <span>父目录</span>
                <input value={parent} onChange={(event) => setParent(event.target.value)} placeholder={defaultParent} required />
              </label>
              <label>
                <span>新文件夹名</span>
                <input value={folderName} onChange={(event) => setFolderName(event.target.value)} placeholder="meeting-notes-2026-06" required />
              </label>
            </>
          )}

          {error ? <div className="dialog-error">{error}</div> : null}

          <footer className="dialog-actions">
            <button className="command-button command-secondary" type="button" onClick={onClose}>取消</button>
            <button className="command-button command-primary" type="submit">打开 {mode === 'codex' ? 'Codex' : 'Claude Code'}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}
