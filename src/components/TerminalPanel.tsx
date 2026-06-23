import { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { closeTerminal, openTerminal, resizeTerminal, writeTerminal } from '../services/projectActions';
import type { ProjectCardData } from '../types/project';
import '@xterm/xterm/css/xterm.css';

type Props = {
  project: ProjectCardData | undefined;
  claudeCommand: string;
};

export function TerminalPanel({ project, claudeCommand }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const [status, setStatus] = useState('等待选择项目…');

  useEffect(() => {
    if (!project) {
      setStatus('请先在项目库选择一个项目，再在内嵌终端中启动 Claude Code。');
      return;
    }

    const terminal = new Terminal({
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: 13,
      cursorBlink: true,
      theme: {
        background: '#08060f',
        foreground: '#e6e6f0',
        cursor: '#39ff88',
        selectionBackground: '#7c3aed88',
      },
    });
    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);
    if (containerRef.current) {
      terminal.open(containerRef.current);
      fitAddon.fit();
    }
    terminalRef.current = terminal;

    let unlisten: UnlistenFn | undefined;
    let cancelled = false;
    let pendingSessionId: string | null = null;

    const sendResize = () => {
      const id = sessionIdRef.current;
      if (id) {
        resizeTerminal(id, terminal.cols, terminal.rows);
      }
    };

    const start = async () => {
      setStatus(`正在为「${project.name}」启动内嵌 Claude Code…`);
      const result = await openTerminal(project.path, claudeCommand);
      if (cancelled) {
        if (result.ok) closeTerminal(result.data);
        return;
      }
      if (!result.ok) {
        setStatus(`内嵌终端启动失败：${result.message}`);
        return;
      }
      sessionIdRef.current = result.data;
      pendingSessionId = result.data;
      setStatus(`内嵌终端已就绪：${project.name}（会话 ${result.data}）`);

      unlisten = await listen<{ id: string; data: string }>('terminal-output', (event) => {
        if (cancelled) return;
        if (event.payload.id === sessionIdRef.current) {
          terminal.write(event.payload.data);
        }
      });

      if (cancelled) {
        unlisten();
        return;
      }

      terminal.onData((data) => {
        if (sessionIdRef.current) {
          writeTerminal(sessionIdRef.current, data);
        }
      });
      terminal.onResize(() => sendResize());
      sendResize();
    };

    start();

    let resizeTimer: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        fitAddon.fit();
      }, 80);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelled = true;
      window.removeEventListener('resize', onResize);
      if (resizeTimer) clearTimeout(resizeTimer);
      if (unlisten) unlisten();
      const idToClose = sessionIdRef.current ?? pendingSessionId;
      if (idToClose) {
        closeTerminal(idToClose);
      }
      sessionIdRef.current = null;
      pendingSessionId = null;
      terminal.dispose();
      terminalRef.current = null;
      setStatus('已关闭终端。');
    };
  }, [project, claudeCommand]);

  return (
    <div className="terminal-panel">
      <div className="terminal-status-line">{status}</div>
      <div className="terminal-host" ref={containerRef} />
    </div>
  );
}
