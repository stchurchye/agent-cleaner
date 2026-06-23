import { useEffect, useState } from 'react';

export type ProjectEntryMode = 'local' | 'github' | 'new';

export type ProjectEntryPayload =
  | { mode: 'local'; path: string }
  | { mode: 'github'; repoUrl: string; targetParent: string; folderName: string }
  | { mode: 'new'; targetParent: string; folderName: string };

type Props = {
  mode: ProjectEntryMode | null;
  onClose: () => void;
  onSubmit: (payload: ProjectEntryPayload) => void;
};

const modeCopy: Record<ProjectEntryMode, { title: string; description: string; submit: string }> = {
  local: {
    title: '添加本地项目',
    description: '输入已有项目文件夹路径，加入后自动扫描并生成 AI 项目卡片。',
    submit: '加入并分析',
  },
  github: {
    title: '拉取 GitHub 项目',
    description: '粘贴仓库地址，先新建目标文件夹，再 clone、扫描、分析和建卡。',
    submit: '新建文件夹并拉取',
  },
  new: {
    title: '新建项目文件夹',
    description: '创建空文件夹，生成项目卡片，并准备使用 Claude Code 打开。',
    submit: '新建并启动',
  },
};

const defaultParent = '/Users/hongpengwang/Projects';

function inferFolderName(repoUrl: string) {
  const clean = repoUrl.trim().replace(/\.git$/, '');
  const parts = clean.split('/').filter(Boolean);
  const name = parts[parts.length - 1];
  return sanitizeFolderName(name || 'new-github-project');
}

function sanitizeFolderName(value: string) {
  return value.trim().replace(/[^a-zA-Z0-9._-]/g, '-').replace(/-+/g, '-');
}

function isSafeFolderName(value: string) {
  const trimmed = value.trim();
  return Boolean(trimmed) && trimmed !== '.' && trimmed !== '..' && !trimmed.includes('/') && !trimmed.includes('\\');
}

export function ProjectEntryDialog({ mode, onClose, onSubmit }: Props) {
  const [path, setPath] = useState('/Users/hongpengwang/');
  const [repoUrl, setRepoUrl] = useState('');
  const [targetParent, setTargetParent] = useState(defaultParent);
  const [folderName, setFolderName] = useState('');
  const [folderNameEdited, setFolderNameEdited] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!mode) return;

    setError('');
    if (mode === 'local') {
      setPath('/Users/hongpengwang/');
    } else {
      setTargetParent(defaultParent);
      setFolderName('');
      setFolderNameEdited(false);
      if (mode === 'github') {
        setRepoUrl('');
      }
    }
  }, [mode]);

  useEffect(() => {
    if (mode === 'github' && repoUrl && !folderNameEdited) {
      setFolderName(inferFolderName(repoUrl));
    }
  }, [folderNameEdited, mode, repoUrl]);

  if (!mode) return null;

  const copy = modeCopy[mode];

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    if (mode === 'local') {
      const trimmedPath = path.trim();
      if (!trimmedPath) {
        setError('项目文件夹路径不能为空。');
        return;
      }
      onSubmit({ mode, path: trimmedPath });
    } else if (mode === 'github') {
      const trimmedRepoUrl = repoUrl.trim();
      const trimmedTargetParent = targetParent.trim();
      const trimmedFolderName = folderName.trim();
      if (!trimmedRepoUrl || !trimmedTargetParent || !trimmedFolderName) {
        setError('仓库地址、目标父目录和文件夹名都不能为空。');
        return;
      }
      if (!isSafeFolderName(trimmedFolderName)) {
        setError('文件夹名只能是单个目录名，不能包含 /、\\、. 或 ..。');
        return;
      }
      onSubmit({ mode, repoUrl: trimmedRepoUrl, targetParent: trimmedTargetParent, folderName: trimmedFolderName });
    } else {
      const trimmedTargetParent = targetParent.trim();
      const trimmedFolderName = folderName.trim();
      if (!trimmedTargetParent || !trimmedFolderName) {
        setError('目标父目录和文件夹名都不能为空。');
        return;
      }
      if (!isSafeFolderName(trimmedFolderName)) {
        setError('文件夹名只能是单个目录名，不能包含 /、\\、. 或 ..。');
        return;
      }
      onSubmit({ mode, targetParent: trimmedTargetParent, folderName: trimmedFolderName });
    }
  };

  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <section className="dialog-panel" role="dialog" aria-modal="true" aria-labelledby="project-entry-title" onClick={(event) => event.stopPropagation()}>
        <header className="dialog-header">
          <div>
            <p className="brand-kicker">加入即分析</p>
            <h3 id="project-entry-title">{copy.title}</h3>
            <p>{copy.description}</p>
          </div>
          <button className="dialog-close" type="button" onClick={onClose} aria-label="关闭弹窗">×</button>
        </header>

        <form className="dialog-form" onSubmit={handleSubmit}>
          {mode === 'local' ? (
            <label>
              <span>项目文件夹路径</span>
              <input value={path} onChange={(event) => setPath(event.target.value)} placeholder="/Users/hongpengwang/Projects/my-app" required />
            </label>
          ) : null}

          {mode === 'github' ? (
            <>
              <label>
                <span>GitHub 仓库地址</span>
                <input value={repoUrl} onChange={(event) => setRepoUrl(event.target.value)} placeholder="https://github.com/owner/repo" required />
              </label>
              <label>
                <span>目标父目录</span>
                <input value={targetParent} onChange={(event) => setTargetParent(event.target.value)} placeholder="/Users/hongpengwang/Projects" required />
              </label>
              <label>
                <span>新建文件夹名</span>
                <input
                  value={folderName}
                  onChange={(event) => {
                    setFolderName(event.target.value);
                    setFolderNameEdited(true);
                  }}
                  placeholder="repo-name"
                  required
                />
              </label>
            </>
          ) : null}

          {mode === 'new' ? (
            <>
              <label>
                <span>目标父目录</span>
                <input value={targetParent} onChange={(event) => setTargetParent(event.target.value)} placeholder="/Users/hongpengwang/Projects" required />
              </label>
              <label>
                <span>新建文件夹名</span>
                <input value={folderName} onChange={(event) => setFolderName(event.target.value)} placeholder="local-console-experiment" required />
              </label>
            </>
          ) : null}

          {error ? <div className="dialog-error">{error}</div> : null}

          <div className="dialog-flow">
            <strong>处理流程</strong>
            <span>{mode === 'local' ? '加入展示 → 扫描目录 → 调用 Claude Code → 生成轻量卡片' : null}</span>
            <span>{mode === 'github' ? '新建文件夹 → git clone → 扫描目录 → 调用 Claude Code → 生成轻量卡片' : null}</span>
            <span>{mode === 'new' ? '新建文件夹 → 生成卡片 → Claude Code 打开 → 后续补充项目说明' : null}</span>
          </div>

          <footer className="dialog-actions">
            <button className="command-button command-secondary" type="button" onClick={onClose}>取消</button>
            <button className="command-button command-primary" type="submit">{copy.submit}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}
