use portable_pty::{Child, CommandBuilder, MasterPty, NativePtySystem, PtySize, PtySystem};
use serde::Serialize;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::Path;
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct TerminalOutput {
    id: String,
    data: String,
}

struct TerminalSession {
    writer: Box<dyn Write + Send>,
    master: Box<dyn MasterPty + Send>,
    child: Box<dyn Child + Send>,
}

fn registry() -> &'static Mutex<HashMap<String, TerminalSession>> {
    static REGISTRY: OnceLock<Mutex<HashMap<String, TerminalSession>>> = OnceLock::new();
    REGISTRY.get_or_init(|| Mutex::new(HashMap::new()))
}

fn next_session_id() -> String {
    use std::sync::atomic::{AtomicU64, Ordering};
    static COUNTER: AtomicU64 = AtomicU64::new(1);
    let value = COUNTER.fetch_add(1, Ordering::SeqCst);
    format!("term-{value}")
}

#[tauri::command]
pub fn open_terminal(
    app: AppHandle,
    path: String,
    claude_command: Option<String>,
) -> Result<String, String> {
    let root = Path::new(&path);
    if !root.exists() {
        return Err(format!("项目路径不存在：{}", path));
    }
    if !root.is_dir() {
        return Err(format!("项目路径不是文件夹：{}", path));
    }

    let pty_system = NativePtySystem::default();
    let pair = pty_system
        .openpty(PtySize {
            rows: 24,
            cols: 80,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|error| format!("创建 PTY 失败：{}", error))?;

    let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/zsh".to_string());
    let mut command = CommandBuilder::new(shell);
    command.cwd(root);
    command.env("TERM", "xterm-256color");

    let claude = claude_command
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| "claude".to_string());
    command.arg("-i");
    command.arg("-c");
    command.arg(format!("{}; exec $SHELL -l", shell_quote(&claude)));

    let child = pair
        .slave
        .spawn_command(command)
        .map_err(|error| format!("启动终端子进程失败：{}", error))?;

    drop(pair.slave);

    let mut reader = pair
        .master
        .try_clone_reader()
        .map_err(|error| format!("克隆 PTY 读取端失败：{}", error))?;
    let writer = pair
        .master
        .take_writer()
        .map_err(|error| format!("获取 PTY 写入端失败：{}", error))?;

    let session_id = next_session_id();
    let event_id = session_id.clone();
    let app_handle = app.clone();

    std::thread::spawn(move || {
        let mut buffer = [0u8; 8192];
        loop {
            match reader.read(&mut buffer) {
                Ok(0) => break,
                Ok(read) => {
                    let data = String::from_utf8_lossy(&buffer[..read]).to_string();
                    let _ = app_handle.emit(
                        "terminal-output",
                        TerminalOutput {
                            id: event_id.clone(),
                            data,
                        },
                    );
                }
                Err(error) if error.kind() == std::io::ErrorKind::Interrupted => continue,
                Err(_) => break,
            }
        }
        let _ = app_handle.emit(
            "terminal-output",
            TerminalOutput {
                id: event_id.clone(),
                data: "\r\n[管理台] 终端会话已结束。\r\n".to_string(),
            },
        );
    });

    let master: Box<dyn MasterPty + Send> = pair.master;

    registry()
        .lock()
        .map_err(|error| format!("锁定终端注册表失败：{}", error))?
        .insert(
            session_id.clone(),
            TerminalSession {
                writer,
                master,
                child,
            },
        );

    Ok(session_id)
}

#[tauri::command]
pub fn write_terminal(session_id: String, data: String) -> Result<(), String> {
    let mut registry = registry()
        .lock()
        .map_err(|error| format!("锁定终端注册表失败：{}", error))?;
    let session = registry
        .get_mut(&session_id)
        .ok_or_else(|| format!("终端会话不存在：{}", session_id))?;
    session
        .writer
        .write_all(data.as_bytes())
        .map_err(|error| format!("写入终端失败：{}", error))?;
    session
        .writer
        .flush()
        .map_err(|error| format!("刷新终端失败：{}", error))?;
    Ok(())
}

#[tauri::command]
pub fn resize_terminal(session_id: String, cols: u16, rows: u16) -> Result<(), String> {
    let registry = registry()
        .lock()
        .map_err(|error| format!("锁定终端注册表失败：{}", error))?;
    let session = registry
        .get(&session_id)
        .ok_or_else(|| format!("终端会话不存在：{}", session_id))?;
    session
        .master
        .resize(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|error| format!("调整终端尺寸失败：{}", error))?;
    Ok(())
}

#[tauri::command]
pub fn close_terminal(session_id: String) -> Result<(), String> {
    let mut registry = registry()
        .lock()
        .map_err(|error| format!("锁定终端注册表失败：{}", error))?;
    if let Some(mut session) = registry.remove(&session_id) {
        let _ = session.child.kill();
        let _ = session.child.wait();
    }
    Ok(())
}

fn shell_quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', "'\\''"))
}
