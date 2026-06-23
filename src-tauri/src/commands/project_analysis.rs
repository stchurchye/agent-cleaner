use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Read;
use std::path::Path;
use std::process::{Command, Stdio};
use std::thread;
use std::time::{Duration, Instant};

const ANALYSIS_TIMEOUT_SECONDS: u64 = 120;
const MAX_CONTEXT_CHARS: usize = 18_000;
const MAX_FILE_CHARS: usize = 4_000;

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StartupGuess {
    command: String,
    confidence: String,
    reason: String,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KeyDirectory {
    path: String,
    reason: String,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectAnalysisResult {
    summary_one_line: String,
    purpose: String,
    tech_stack: Vec<String>,
    key_directories: Vec<KeyDirectory>,
    startup_guess: StartupGuess,
    important_files: Vec<String>,
    unknowns: Vec<String>,
    confidence: String,
}

#[tauri::command]
pub fn run_project_analysis(
    path: String,
    claude_command: Option<String>,
) -> Result<ProjectAnalysisResult, String> {
    let root = Path::new(&path);
    if !root.exists() {
        return Err(format!("项目路径不存在：{}", path));
    }
    if !root.is_dir() {
        return Err(format!("项目路径不是文件夹：{}", path));
    }

    let context = build_project_context(root)?;
    let prompt = build_prompt(&path, &context);
    let command = claude_command
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| "claude".to_string());
    let output = run_claude(&command, root, &prompt)?;
    parse_analysis_output(&output)
}

fn build_project_context(root: &Path) -> Result<String, String> {
    let mut sections = Vec::new();
    sections.push(format!("项目根目录：{}", root.to_string_lossy()));
    sections.push(format!("一级目录/文件：\n{}", list_top_level(root)?));

    for relative in important_context_files(root) {
        let file_path = root.join(&relative);
        if !file_path.exists() || !file_path.is_file() {
            continue;
        }
        let Ok(content) = fs::read_to_string(&file_path) else {
            continue;
        };
        sections.push(format!(
            "文件：{}\n```\n{}\n```",
            relative,
            truncate_chars(&content, MAX_FILE_CHARS)
        ));
    }

    Ok(truncate_chars(&sections.join("\n\n---\n\n"), MAX_CONTEXT_CHARS))
}

fn list_top_level(root: &Path) -> Result<String, String> {
    let entries = fs::read_dir(root).map_err(|error| format!("读取项目目录失败：{}", error))?;
    let mut names = Vec::new();

    for entry in entries.flatten().take(80) {
        let path = entry.path();
        let Some(name) = path.file_name().and_then(|value| value.to_str()) else {
            continue;
        };
        if is_ignored_name(name) {
            continue;
        }
        let suffix = if path.is_dir() { "/" } else { "" };
        names.push(format!("- {}{}", name, suffix));
    }

    if names.is_empty() {
        Ok("- （空目录）".to_string())
    } else {
        Ok(names.join("\n"))
    }
}

fn important_context_files(root: &Path) -> Vec<String> {
    let candidates = [
        "README.md",
        "readme.md",
        "package.json",
        "Cargo.toml",
        "pyproject.toml",
        "requirements.txt",
        "go.mod",
        "Dockerfile",
        "docker-compose.yml",
        "src-tauri/tauri.conf.json",
        "vite.config.ts",
        "next.config.ts",
        "next.config.js",
    ];

    candidates
        .iter()
        .filter(|candidate| root.join(candidate).exists())
        .map(|candidate| (*candidate).to_string())
        .collect()
}

fn build_prompt(path: &str, context: &str) -> String {
    format!(
        r#"你是本地项目管理台的轻量分析器。请只基于我给你的有限上下文，生成中文项目卡片 JSON。

要求：
- 只输出 JSON，不要 Markdown，不要解释。
- 如果信息不足，写入 unknowns，不要编造。
- summaryOneLine 要一句话，适合显示在项目卡片上。
- keyDirectories 最多 6 个。
- techStack 最多 8 个。
- importantFiles 最多 8 个。
- startupGuess.command 必须是可复制的 shell 命令，优先使用项目真实脚本；不确定时用 cd 项目路径 && claude。
- confidence / startupGuess.confidence 只能是 low、medium、high。

输出格式：
{{
  "summaryOneLine": "string",
  "purpose": "string",
  "techStack": ["string"],
  "keyDirectories": [{{ "path": "string", "reason": "string" }}],
  "startupGuess": {{ "command": "string", "confidence": "low|medium|high", "reason": "string" }},
  "importantFiles": ["string"],
  "unknowns": ["string"],
  "confidence": "low|medium|high"
}}

项目路径：{path}

上下文：
{context}
"#,
        path = path,
        context = context
    )
}

fn run_claude(command: &str, root: &Path, prompt: &str) -> Result<String, String> {
    let mut tokens = command.split_whitespace();
    let program = tokens
        .next()
        .ok_or_else(|| "Claude Code 命令为空。".to_string())?;
    let mut builder = Command::new(program);
    for arg in tokens {
        builder.arg(arg);
    }
    builder.arg("-p").arg(prompt);

    let mut child = builder
        .current_dir(root)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|error| format!("启动 Claude Code 分析失败：{}", error))?;

    let started_at = Instant::now();
    loop {
        if let Some(status) = child
            .try_wait()
            .map_err(|error| format!("等待 Claude Code 分析失败：{}", error))?
        {
            let mut stdout = String::new();
            if let Some(mut pipe) = child.stdout.take() {
                let _ = pipe.read_to_string(&mut stdout);
            }
            let mut stderr = String::new();
            if let Some(mut pipe) = child.stderr.take() {
                let _ = pipe.read_to_string(&mut stderr);
            }

            if !status.success() {
                return Err(format!("Claude Code 分析失败：{}", first_non_empty(&stderr, &stdout)));
            }
            return Ok(stdout);
        }

        if started_at.elapsed() > Duration::from_secs(ANALYSIS_TIMEOUT_SECONDS) {
            let _ = child.kill();
            let _ = child.wait();
            return Err(format!("Claude Code 分析超时（{} 秒）", ANALYSIS_TIMEOUT_SECONDS));
        }

        thread::sleep(Duration::from_millis(200));
    }
}

fn parse_analysis_output(output: &str) -> Result<ProjectAnalysisResult, String> {
    let json = extract_json_object(output)
        .ok_or_else(|| "Claude Code 未返回可解析的 JSON。".to_string())?;
    let result: ProjectAnalysisResult = serde_json::from_str(json)
        .map_err(|error| format!("解析 Claude Code JSON 失败：{}", error))?;
    validate_analysis(result)
}

fn validate_analysis(mut result: ProjectAnalysisResult) -> Result<ProjectAnalysisResult, String> {
    if result.summary_one_line.trim().is_empty() {
        return Err("Claude Code 返回的 summaryOneLine 为空。".to_string());
    }
    if result.purpose.trim().is_empty() {
        result.purpose = "Claude Code 未给出明确用途说明。".to_string();
    }
    result.tech_stack.truncate(8);
    result.key_directories.truncate(6);
    result.important_files.truncate(8);
    result.unknowns.truncate(8);
    result.confidence = normalize_confidence(&result.confidence);
    result.startup_guess.confidence = normalize_confidence(&result.startup_guess.confidence);
    Ok(result)
}

fn extract_json_object(output: &str) -> Option<&str> {
    let bytes = output.as_bytes();
    let mut start = None;
    let mut depth = 0i32;
    let mut in_string = false;
    let mut escape = false;

    for (index, &byte) in bytes.iter().enumerate() {
        if in_string {
            if escape {
                escape = false;
            } else if byte == b'\\' {
                escape = true;
            } else if byte == b'"' {
                in_string = false;
            }
            continue;
        }

        match byte {
            b'"' => in_string = true,
            b'{' => {
                if depth == 0 {
                    start = Some(index);
                }
                depth += 1;
            }
            b'}' => {
                depth -= 1;
                if depth == 0 {
                    if let Some(begin) = start {
                        return Some(&output[begin..=index]);
                    }
                }
            }
            _ => {}
        }
    }

    None
}

fn normalize_confidence(value: &str) -> String {
    match value.trim() {
        "high" | "medium" | "low" => value.trim().to_string(),
        _ => "low".to_string(),
    }
}

fn truncate_chars(value: &str, max_chars: usize) -> String {
    let mut output = String::new();
    for (index, character) in value.chars().enumerate() {
        if index >= max_chars {
            output.push_str("\n...（已截断）");
            break;
        }
        output.push(character);
    }
    output
}

fn is_ignored_name(name: &str) -> bool {
    matches!(name, ".git" | "node_modules" | "dist" | "build" | ".next" | "target" | ".venv" | "__pycache__")
}

fn first_non_empty(first: &str, second: &str) -> String {
    let first = first.trim();
    if !first.is_empty() {
        truncate_chars(first, 2_000)
    } else {
        truncate_chars(second.trim(), 2_000)
    }
}
