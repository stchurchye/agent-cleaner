use std::fs;
use std::path::Path;
use std::process::Command;

#[tauri::command]
pub fn validate_project_folder(path: String) -> Result<String, String> {
    ensure_directory(&path, "项目路径")?;
    Ok(format!("已验证项目文件夹：{}", path))
}

#[tauri::command]
pub fn open_folder(path: String) -> Result<String, String> {
    ensure_directory(&path, "文件夹路径")?;

    Command::new("open")
        .arg(&path)
        .spawn()
        .map_err(|error| format!("打开文件夹失败：{}", error))?;

    Ok(format!("已用系统文件管理器打开：{}", path))
}

#[tauri::command]
pub fn open_path(path: String) -> Result<String, String> {
    if !Path::new(&path).exists() {
        return Err(format!("路径不存在：{}", path));
    }

    Command::new("open")
        .arg(&path)
        .spawn()
        .map_err(|error| format!("打开路径失败：{}", error))?;

    Ok(format!("已打开：{}", path))
}

#[tauri::command]
pub fn launch_claude_code(
    path: String,
    claude_command: Option<String>,
    terminal_app: Option<String>,
) -> Result<String, String> {
    ensure_directory(&path, "项目路径")?;

    let command = claude_command
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| "claude".to_string());
    let terminal = terminal_app
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| "Terminal".to_string());
    run_in_terminal(&path, &command, &terminal)?;
    Ok(format!("已在 {} 中用 Claude Code 打开：{}", terminal, path))
}

#[tauri::command]
pub fn open_project(
    path: String,
    mode: String,
    claude_command: Option<String>,
    terminal_app: Option<String>,
    initial_prompt: Option<String>,
) -> Result<String, String> {
    ensure_directory(&path, "项目路径")?;

    let prompt_suffix = |base: &str| -> String {
        match &initial_prompt {
            Some(p) if !p.trim().is_empty() => format!("{} {}", base.trim(), shell_quote(p.trim())),
            _ => base.trim().to_string(),
        }
    };

    match mode.as_str() {
        "claude" => {
            let command = claude_command
                .filter(|value| !value.trim().is_empty())
                .unwrap_or_else(|| "claude".to_string());
            let terminal = terminal_app
                .filter(|value| !value.trim().is_empty())
                .unwrap_or_else(|| "Terminal".to_string());
            run_in_terminal(&path, &prompt_suffix(&command), &terminal)?;
            Ok(format!("已在 {} 中用 Claude Code 打开：{}", terminal, path))
        }
        "codex" => {
            let terminal = terminal_app
                .filter(|value| !value.trim().is_empty())
                .unwrap_or_else(|| "Terminal".to_string());
            run_in_terminal(&path, &prompt_suffix("codex"), &terminal)?;
            Ok(format!("已在 {} 中用 Codex 打开：{}", terminal, path))
        }
        "xcode" => {
            let status = Command::new("open")
                .arg("-a")
                .arg("Xcode")
                .arg(&path)
                .status()
                .map_err(|error| format!("启动 Xcode 失败：{}", error))?;
            if !status.success() {
                return Err(format!("启动 Xcode 失败，退出码：{}", status));
            }
            Ok(format!("已用 Xcode 打开：{}", path))
        }
        other => Err(format!("未知的打开方式：{}", other)),
    }
}

#[tauri::command]
pub fn run_shell_in_terminal(
    shell_command: String,
    terminal_app: Option<String>,
) -> Result<String, String> {
    let terminal = terminal_app
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| "Terminal".to_string());
    let script = terminal_script(&terminal, shell_command.trim())?;

    let status = Command::new("osascript")
        .arg("-e")
        .arg(script)
        .status()
        .map_err(|error| format!("启动终端失败：{}", error))?;

    if !status.success() {
        return Err(format!("启动终端失败，退出码：{}", status));
    }
    Ok("已在终端中执行启动命令。".to_string())
}

fn run_in_terminal(path: &str, command: &str, terminal: &str) -> Result<(), String> {
    let shell_command = format!("cd -- {} && {}", shell_quote(path), command.trim());
    let script = terminal_script(terminal, &shell_command)?;

    let status = Command::new("osascript")
        .arg("-e")
        .arg(script)
        .status()
        .map_err(|error| format!("启动终端失败：{}", error))?;

    if !status.success() {
        return Err(format!("启动终端失败，退出码：{}", status));
    }
    Ok(())
}

#[tauri::command]
pub fn create_folder(path: String) -> Result<String, String> {
    let target = Path::new(&path);
    if target.exists() {
        return Err(format!("目标文件夹已存在，未覆盖：{}", path));
    }

    fs::create_dir_all(target).map_err(|error| format!("创建文件夹失败：{}", error))?;
    Ok(format!("已创建文件夹：{}", path))
}

#[tauri::command]
pub fn clone_repository(repo_url: String, target_path: String) -> Result<String, String> {
    let target = Path::new(&target_path);
    if target.exists() {
        return Err(format!("目标文件夹已存在：{}", target_path));
    }

    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|error| format!("创建目标父目录失败：{}", error))?;
    }

    let status = Command::new("git")
        .arg("clone")
        .arg(&repo_url)
        .arg(&target_path)
        .status()
        .map_err(|error| format!("执行 git clone 失败：{}", error))?;

    if !status.success() {
        cleanup_created_target(target);
        return Err(format!("git clone 失败，退出码：{}；已清理未完成的目标目录", status));
    }

    Ok(format!("已拉取仓库到：{}", target_path))
}

fn ensure_directory(path: &str, label: &str) -> Result<(), String> {
    let target = Path::new(path);
    if !target.exists() {
        return Err(format!("{}不存在：{}", label, path));
    }
    if !target.is_dir() {
        return Err(format!("{}不是文件夹：{}", label, path));
    }
    Ok(())
}

fn cleanup_created_target(target: &Path) {
    if target.is_dir() {
        let _ = fs::remove_dir_all(target);
    } else if target.exists() {
        let _ = fs::remove_file(target);
    }
}

fn terminal_script(terminal: &str, shell_command: &str) -> Result<String, String> {
    let escaped_command = escape_applescript_string(shell_command);
    match terminal.trim() {
        "Terminal" | "Terminal.app" => Ok(format!(
            "tell application \"Terminal\"\n  activate\n  do script \"{}\"\nend tell",
            escaped_command
        )),
        "iTerm" | "iTerm2" | "iTerm.app" | "iTerm2.app" => Ok(format!(
            "tell application \"iTerm\"\n  activate\n  create window with default profile command \"{}\"\nend tell",
            escaped_command
        )),
        other => Err(format!("暂不支持的终端应用：{}", other)),
    }
}

fn shell_quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', "'\\''"))
}

fn escape_applescript_string(value: &str) -> String {
    value.replace('\\', "\\\\").replace('"', "\\\"")
}
