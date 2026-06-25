use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};

const DISCOVERY_MAX_DEPTH: usize = 4;
const DISCOVERY_MAX_RESULTS: usize = 300;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredProject {
    name: String,
    path: String,
    is_git_repo: bool,
    git_origin: Option<String>,
}

#[tauri::command]
pub fn discover_projects(scan_roots: Vec<String>, exclude_roots: Vec<String>) -> Result<Vec<DiscoveredProject>, String> {
    let mut found: Vec<DiscoveredProject> = Vec::new();
    let mut seen: std::collections::HashSet<PathBuf> = std::collections::HashSet::new();
    let excludes: Vec<PathBuf> = exclude_roots.iter().map(PathBuf::from).collect();

    for root in scan_roots {
        let root_path = PathBuf::from(&root);
        if !root_path.is_dir() {
            continue;
        }
        walk_for_projects(&root_path, &root_path, 0, &mut found, &mut seen, &excludes);
        if found.len() >= DISCOVERY_MAX_RESULTS {
            break;
        }
    }

    found.sort_by(|left, right| left.name.cmp(&right.name));
    Ok(found)
}

fn is_under_any(path: &Path, excludes: &[PathBuf]) -> bool {
    excludes.iter().any(|ex| path.starts_with(ex))
}

fn walk_for_projects(
    root: &Path,
    current: &Path,
    depth: usize,
    found: &mut Vec<DiscoveredProject>,
    seen: &mut std::collections::HashSet<PathBuf>,
    excludes: &[PathBuf],
) {
    if found.len() >= DISCOVERY_MAX_RESULTS || depth > DISCOVERY_MAX_DEPTH {
        return;
    }

    let entries = match fs::read_dir(current) {
        Ok(entries) => entries,
        Err(_) => return,
    };

    for entry in entries.flatten() {
        if found.len() >= DISCOVERY_MAX_RESULTS {
            return;
        }
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|value| value.to_str()) else {
            continue;
        };
        if is_ignored_for_discovery(name) {
            continue;
        }
        // 排除技能目录（在 skillRoots 下，或自身含 SKILL.md）
        if is_under_any(&path, excludes) || path.join("SKILL.md").exists() {
            continue;
        }

        // 该目录本身是项目？
        if is_project_dir(&path) && seen.insert(path.clone()) {
            let project_name = path
                .file_name()
                .and_then(|value| value.to_str())
                .unwrap_or("未命名项目")
                .to_string();
            let is_git_repo = path.join(".git").exists();
            let git_origin = if is_git_repo { read_git_origin(&path) } else { None };
            found.push(DiscoveredProject {
                name: project_name,
                path: path.to_string_lossy().to_string(),
                is_git_repo,
                git_origin,
            });
            // 项目目录内部不再下钻（避免扫 node_modules 等）
            continue;
        }

        if depth < DISCOVERY_MAX_DEPTH {
            walk_for_projects(root, &path, depth + 1, found, seen, excludes);
        }
    }
}

fn is_project_dir(path: &Path) -> bool {
    if path.join(".git").exists() {
        return true;
    }
    const MARKERS: &[&str] = &[
        "package.json",
        "Cargo.toml",
        "pyproject.toml",
        "requirements.txt",
        "go.mod",
        "pom.xml",
        "build.gradle",
        "build.gradle.kts",
        "src-tauri/tauri.conf.json",
        "vite.config.ts",
        "vite.config.js",
        "next.config.ts",
        "next.config.js",
    ];
    MARKERS.iter().any(|marker| path.join(marker).exists())
}

fn is_ignored_for_discovery(name: &str) -> bool {
    matches!(
        name,
        ".git"
            | "node_modules"
            | "dist"
            | "build"
            | ".next"
            | "target"
            | ".venv"
            | "__pycache__"
            | "Library"
            | "Applications"
            | "Music"
            | "Movies"
            | "Pictures"
            | "Downloads"
            | "Desktop"
            | "Documents"
            | ".Trash"
            | ".cache"
            | ".npm"
            | ".cargo"
            | ".rustup"
            | "Calibre Library"
    ) || name.starts_with('.')
}

/// 读取项目的 git remote origin URL，作为不依赖路径的稳定身份。
/// 直接读 .git/config，不spawn git 子进程。
fn read_git_origin(project_path: &Path) -> Option<String> {
    let git = project_path.join(".git");
    let config_path = if git.is_dir() {
        git.join("config")
    } else {
        // .git 是文件（worktree/submodule），内容形如 "gitdir: /path"
        let content = fs::read_to_string(&git).ok()?;
        let gitdir = content.trim().strip_prefix("gitdir:")?.trim();
        PathBuf::from(gitdir).join("config")
    };
    let content = fs::read_to_string(&config_path).ok()?;
    let mut in_origin = false;
    for line in content.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with('[') {
            in_origin = trimmed == "[remote \"origin\"]";
            continue;
        }
        if in_origin {
            if let Some((key, value)) = trimmed.split_once('=') {
                if key.trim() == "url" {
                    return Some(value.trim().to_string());
                }
            }
        }
    }
    None
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StartupGuess {
    command: String,
    confidence: String,
    reason: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KeyDirectory {
    path: String,
    reason: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectScanResult {
    name: String,
    path: String,
    summary_one_line: String,
    purpose: String,
    detected_type: String,
    is_git_repo: bool,
    git_origin: Option<String>,
    tech_stack: Vec<String>,
    key_directories: Vec<KeyDirectory>,
    startup_guess: StartupGuess,
    important_files: Vec<String>,
}

#[tauri::command]
pub fn scan_project(path: String) -> Result<ProjectScanResult, String> {
    let root = Path::new(&path);
    if !root.exists() {
        return Err(format!("项目路径不存在：{}", path));
    }
    if !root.is_dir() {
        return Err(format!("项目路径不是文件夹：{}", path));
    }

    let name = root
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("未命名项目")
        .to_string();
    let is_git_repo = root.join(".git").exists();
    let git_origin = if is_git_repo { read_git_origin(root) } else { None };
    let important_files = detect_important_files(root);
    let tech_stack = detect_tech_stack(root, &important_files);
    let detected_type = detect_project_type(&tech_stack, &important_files, is_git_repo);
    let key_directories = detect_key_directories(root);
    let startup_guess = guess_startup_command(root, &important_files, &tech_stack);
    let summary_one_line = format!(
        "{}：{}，识别到 {}。",
        name,
        detected_type,
        if tech_stack.is_empty() { "待补充技术栈".to_string() } else { tech_stack.join(" / ") }
    );
    let purpose = if important_files.iter().any(|file| file.eq_ignore_ascii_case("README.md")) {
        "已发现 README，可作为后续 Claude Code 轻量分析的主要入口。".to_string()
    } else {
        "暂未发现 README，已根据配置文件和目录结构生成基础项目卡片。".to_string()
    };

    Ok(ProjectScanResult {
        name,
        path,
        summary_one_line,
        purpose,
        detected_type,
        is_git_repo,
        git_origin,
        tech_stack,
        key_directories,
        startup_guess,
        important_files,
    })
}

fn detect_important_files(root: &Path) -> Vec<String> {
    let candidates = [
        "README.md",
        "readme.md",
        "package.json",
        "pnpm-lock.yaml",
        "yarn.lock",
        "package-lock.json",
        "Cargo.toml",
        "pyproject.toml",
        "requirements.txt",
        "go.mod",
        "Dockerfile",
        "docker-compose.yml",
        "src-tauri/tauri.conf.json",
        "vite.config.ts",
        "next.config.js",
        "next.config.ts",
    ];

    candidates
        .iter()
        .filter(|candidate| root.join(candidate).exists())
        .map(|candidate| (*candidate).to_string())
        .collect()
}

fn detect_tech_stack(root: &Path, important_files: &[String]) -> Vec<String> {
    let mut stack = Vec::new();

    if has_file(important_files, "package.json") {
        push_unique(&mut stack, "Node.js");
        if root.join("vite.config.ts").exists() || root.join("vite.config.js").exists() {
            push_unique(&mut stack, "Vite");
        }
        if root.join("src").join("main.tsx").exists() || root.join("src").join("App.tsx").exists() {
            push_unique(&mut stack, "React");
            push_unique(&mut stack, "TypeScript");
        }
        if root.join("next.config.js").exists() || root.join("next.config.ts").exists() {
            push_unique(&mut stack, "Next.js");
        }
    }
    if has_file(important_files, "Cargo.toml") || root.join("src-tauri").join("Cargo.toml").exists() {
        push_unique(&mut stack, "Rust");
    }
    if root.join("src-tauri").exists() || has_file(important_files, "src-tauri/tauri.conf.json") {
        push_unique(&mut stack, "Tauri");
    }
    if has_file(important_files, "pyproject.toml") || has_file(important_files, "requirements.txt") {
        push_unique(&mut stack, "Python");
    }
    if has_file(important_files, "go.mod") {
        push_unique(&mut stack, "Go");
    }
    if has_file(important_files, "Dockerfile") || has_file(important_files, "docker-compose.yml") {
        push_unique(&mut stack, "Docker");
    }

    if stack.is_empty() {
        push_unique(&mut stack, "待识别");
    }

    stack
}

fn detect_project_type(tech_stack: &[String], important_files: &[String], is_git_repo: bool) -> String {
    if tech_stack.iter().any(|item| item == "Tauri") {
        "桌面应用 · Tauri".to_string()
    } else if tech_stack.iter().any(|item| item == "React" || item == "Next.js") {
        "前端应用".to_string()
    } else if tech_stack.iter().any(|item| item == "Rust") {
        "Rust 项目".to_string()
    } else if tech_stack.iter().any(|item| item == "Python") {
        "Python 项目".to_string()
    } else if tech_stack.iter().any(|item| item == "Go") {
        "Go 项目".to_string()
    } else if important_files.is_empty() && !is_git_repo {
        "空目录 / 新项目".to_string()
    } else {
        "本地项目 · 待细分".to_string()
    }
}

fn detect_key_directories(root: &Path) -> Vec<KeyDirectory> {
    let mut dirs = Vec::new();
    let entries = match fs::read_dir(root) {
        Ok(entries) => entries,
        Err(_) => return vec![KeyDirectory { path: "./".to_string(), reason: "项目根目录。".to_string() }],
    };

    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() || is_ignored_dir(&path) {
            continue;
        }
        let Some(name) = path.file_name().and_then(|value| value.to_str()) else {
            continue;
        };
        dirs.push(KeyDirectory {
            path: format!("{}/", name),
            reason: directory_reason(name),
        });
        if dirs.len() >= 6 {
            break;
        }
    }

    if dirs.is_empty() {
        dirs.push(KeyDirectory { path: "./".to_string(), reason: "项目根目录，暂未发现常见源码目录。".to_string() });
    }

    dirs
}

fn guess_startup_command(root: &Path, important_files: &[String], tech_stack: &[String]) -> StartupGuess {
    let command = if tech_stack.iter().any(|item| item == "Tauri") {
        "npm run tauri dev"
    } else if has_file(important_files, "package.json") {
        "npm run dev"
    } else if has_file(important_files, "Cargo.toml") {
        "cargo run"
    } else if has_file(important_files, "go.mod") {
        "go run ."
    } else if has_file(important_files, "pyproject.toml") || has_file(important_files, "requirements.txt") {
        "python -m main"
    } else {
        "claude"
    };

    StartupGuess {
        command: format!("cd {} && {}", shell_quote(&root.to_string_lossy()), command),
        confidence: if command == "claude" { "low" } else { "medium" }.to_string(),
        reason: "根据根目录配置文件自动推断，后续可由 Claude Code 分析进一步校正。".to_string(),
    }
}

fn has_file(files: &[String], name: &str) -> bool {
    files.iter().any(|file| file == name)
}

fn push_unique(stack: &mut Vec<String>, value: &str) {
    if !stack.iter().any(|item| item == value) {
        stack.push(value.to_string());
    }
}

fn is_ignored_dir(path: &PathBuf) -> bool {
    let ignored = [".git", "node_modules", "dist", "build", ".next", "target", ".venv", "__pycache__"];
    path.file_name()
        .and_then(|value| value.to_str())
        .is_some_and(|name| ignored.contains(&name))
}

fn directory_reason(name: &str) -> String {
    match name {
        "src" => "主要源码目录。".to_string(),
        "app" => "应用入口或路由目录。".to_string(),
        "components" => "组件目录。".to_string(),
        "packages" => "多包 / monorepo 子项目目录。".to_string(),
        "docs" => "文档目录。".to_string(),
        "tests" | "test" => "测试目录。".to_string(),
        "scripts" => "脚本自动化目录。".to_string(),
        "src-tauri" => "Tauri 桌面后端目录。".to_string(),
        _ => "项目一级目录，后续分析可判断职责。".to_string(),
    }
}

fn shell_quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', "'\\''"))
}
