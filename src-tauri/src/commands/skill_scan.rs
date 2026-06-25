use rusqlite::params;
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::thread;
use std::time::{Duration, Instant};
use tauri::AppHandle;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SkillUsage {
    use_count: Option<u64>,
    view_count: Option<u64>,
    patch_count: Option<u64>,
    last_used_at: Option<String>,
    pinned: Option<bool>,
    state: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SkillScanResult {
    id: String,
    name: String,
    source: String,
    category: Option<String>,
    path: String,
    description: String,
    argument_hint: Option<String>,
    has_scripts: bool,
    has_references: bool,
    has_examples: bool,
    has_evals: bool,
    usage: Option<SkillUsage>,
}

#[tauri::command]
pub fn scan_skills(app: AppHandle, skill_roots: Vec<String>) -> Result<Vec<SkillScanResult>, String> {    let translations = load_translations(&app);
    let mut skills = Vec::new();

    for root in skill_roots {
        let root_path = Path::new(&root);
        if !root_path.exists() {
            continue;
        }
        let usage = read_usage(root_path);
        let mut found = Vec::new();
        collect_skill_files(root_path, root_path, &usage, &mut found)?;
        for mut skill in found {
            // 同名技能在 claude/hermes/codex 多处存在时，视为独立技能，不合并
            // 翻译按 name 共享：同一技能名在不同来源的中文简介一致
            if let Some(translated) = translations.get(&skill.name) {
                skill.description = translated.clone();
            }
            skills.push(skill);
        }
    }

    skills.sort_by(|left, right| left.name.cmp(&right.name).then_with(|| left.source.cmp(&right.source)));
    Ok(skills)
}

#[tauri::command]
pub fn copy_skill_to(source_path: String, dest_root: String) -> Result<String, String> {
    let src = Path::new(&source_path);
    if !src.is_dir() {
        return Err(format!("源技能目录不存在：{}", source_path));
    }
    let name = src
        .file_name()
        .and_then(|v| v.to_str())
        .ok_or_else(|| "无法解析技能名".to_string())?;
    let dest_root_path = Path::new(&dest_root);
    fs::create_dir_all(dest_root_path).map_err(|e| format!("创建目标根目录失败：{}", e))?;
    let dest = dest_root_path.join(name);
    if dest.exists() {
        return Err(format!("目标已存在同名技能：{}", dest.display()));
    }
    copy_dir_recursive(src, &dest)?;
    Ok(format!("已复制「{}」到 {}", name, dest.display()))
}

fn copy_dir_recursive(src: &Path, dest: &Path) -> Result<(), String> {
    fs::create_dir_all(dest).map_err(|e| format!("创建目录失败：{}", e))?;
    for entry in fs::read_dir(src).map_err(|e| format!("读取目录失败：{}", e))?.flatten() {
        let path = entry.path();
        let file_name = entry.file_name();
        let dest_child = dest.join(file_name);
        if path.is_dir() {
            copy_dir_recursive(&path, &dest_child)?;
        } else {
            fs::copy(&path, &dest_child).map_err(|e| format!("复制文件失败：{}", e))?;
        }
    }
    Ok(())
}

fn load_translations(app: &AppHandle) -> HashMap<String, String> {
    let connection = match crate::commands::storage::open_connection(app) {
        Ok(c) => c,
        Err(_) => return HashMap::new(),
    };
    let mut statement = match connection.prepare("select name, description from skill_translations") {
        Ok(s) => s,
        Err(_) => return HashMap::new(),
    };
    let rows = match statement.query_map([], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
    }) {
        Ok(r) => r,
        Err(_) => return HashMap::new(),
    };
    rows.flatten().collect()
}

fn upsert_translation(app: &AppHandle, name: &str, description: &str) -> Result<(), String> {
    let connection = crate::commands::storage::open_connection(app)?;
    connection
        .execute(
            "insert into skill_translations (name, description, updated_at) values (?1, ?2, datetime('now')) \
             on conflict(name) do update set description = excluded.description, updated_at = excluded.updated_at",
            params![name, description],
        )
        .map_err(|error| format!("写入技能翻译失败：{}", error))?;
    Ok(())
}

#[tauri::command]
pub fn translate_skill_description(
    app: AppHandle,
    skill_name: String,
    skill_path: String,
    claude_command: Option<String>,
) -> Result<String, String> {
    let skill_md = Path::new(&skill_path).join("SKILL.md");
    if !skill_md.exists() {
        return Err(format!("SKILL.md 不存在：{}", skill_md.display()));
    }
    let content = fs::read_to_string(&skill_md)
        .map_err(|error| format!("读取 SKILL.md 失败：{}", error))?;
    let context: String = content.chars().take(4000).collect();

    let prompt = format!(
        "下面是一个 Claude/Hermes 技能的 SKILL.md 内容。请用一句简短中文（不超过 40 个字）概括它的作用，只输出这句中文，不要解释、不要引号、不要句号：\n\n{context}"
    );

    let command = claude_command
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| "claude".to_string());
    let mut tokens = command.split_whitespace();
    let program = tokens
        .next()
        .ok_or_else(|| "Claude Code 命令为空。".to_string())?;
    let mut builder = Command::new(program);
    for arg in tokens {
        builder.arg(arg);
    }
    builder.arg("-p").arg(&prompt);

    let mut child = builder
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|error| format!("启动 Claude Code 失败：{}", error))?;

    let started_at = Instant::now();
    loop {
        if let Some(status) = child
            .try_wait()
            .map_err(|error| format!("等待 Claude Code 失败：{}", error))?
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
                let detail = if stderr.trim().is_empty() { stdout } else { stderr };
                return Err(format!("Claude Code 失败：{}", detail.trim()));
            }
            let line = stdout
                .trim()
                .trim_matches('"')
                .trim_matches('\'')
                .trim_end_matches('。')
                .trim()
                .to_string();
            if line.is_empty() {
                return Ok("Claude 未返回中文简介。".to_string());
            }
            // 持久化翻译：按技能名存入 skill_translations，重扫时保留
            if !skill_name.is_empty() {
                let _ = upsert_translation(&app, &skill_name, &line);
            }
            return Ok(line);
        }

        if started_at.elapsed() > Duration::from_secs(60) {
            let _ = child.kill();
            let _ = child.wait();
            return Err("Claude Code 翻译超时（60 秒）".to_string());
        }
        thread::sleep(Duration::from_millis(200));
    }
}

fn collect_skill_files(
    root: &Path,
    current: &Path,
    usage: &HashMap<String, SkillUsage>,
    skills: &mut Vec<SkillScanResult>,
) -> Result<(), String> {
    if current.join("SKILL.md").exists() {
        skills.push(read_skill(root, current, usage)?);
        return Ok(());
    }

    let entries = fs::read_dir(current).map_err(|error| format!("读取技能目录失败：{}", error))?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() && !is_hidden_or_generated(&path) {
            collect_skill_files(root, &path, usage, skills)?;
        }
    }

    Ok(())
}

fn read_skill(root: &Path, skill_dir: &Path, usage: &HashMap<String, SkillUsage>) -> Result<SkillScanResult, String> {
    let skill_md = skill_dir.join("SKILL.md");
    let content = fs::read_to_string(&skill_md).map_err(|error| format!("读取 SKILL.md 失败：{}", error))?;
    let frontmatter = parse_frontmatter(&content);
    let fallback_name = skill_dir
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("unnamed-skill")
        .to_string();
    let name = frontmatter.get("name").cloned().unwrap_or(fallback_name);
    let source = source_from_path(root);
    let category = categorize_skill(&name).or_else(|| infer_category(root, skill_dir, source));

    Ok(SkillScanResult {
        id: format!("{}:{}", source, name),
        name: name.clone(),
        source: source.to_string(),
        category,
        path: skill_dir.to_string_lossy().to_string(),
        description: summarize_description(frontmatter.get("description")),
        argument_hint: frontmatter.get("argument-hint").cloned(),
        has_scripts: skill_dir.join("scripts").is_dir(),
        has_references: skill_dir.join("references").is_dir(),
        has_examples: skill_dir.join("examples").is_dir(),
        has_evals: skill_dir.join("evals").is_dir(),
        usage: usage.get(&name).cloned(),
    })
}

fn parse_frontmatter(content: &str) -> HashMap<String, String> {
    let mut values = HashMap::new();
    let mut lines = content.lines().peekable();
    if lines.next() != Some("---") {
        return values;
    }

    while let Some(line) = lines.next() {
        if line.trim() == "---" {
            break;
        }
        if line.trim().is_empty() {
            continue;
        }
        let indent = leading_spaces(line);
        let trimmed = line.trim_start();
        let Some((key, rest)) = trimmed.split_once(':') else {
            // continuation line of a previous block scalar; ignore at top level
            continue;
        };
        let key = key.trim().to_string();
        let rest_trimmed = rest.trim();

        if rest_trimmed == "|" || rest_trimmed == ">" || rest_trimmed.starts_with("|") || rest_trimmed.starts_with(">") {
            let fold = rest_trimmed.starts_with('>');
            let mut block_lines: Vec<String> = Vec::new();
            while let Some(next_line) = lines.peek() {
                if next_line.trim().is_empty() {
                    block_lines.push(String::new());
                    lines.next();
                    continue;
                }
                if leading_spaces(next_line) <= indent {
                    break;
                }
                block_lines.push(next_line.trim_start().to_string());
                lines.next();
            }
            let value = if fold {
                block_lines.join(" ").split_whitespace().collect::<Vec<_>>().join(" ")
            } else {
                block_lines
                    .iter()
                    .filter(|l| !l.is_empty())
                    .map(|l| l.as_str())
                    .collect::<Vec<_>>()
                    .join(" ")
            };
            values.insert(key, value);
        } else if rest_trimmed.is_empty() {
            // plain multi-line value on following indented lines
            let mut parts: Vec<String> = Vec::new();
            while let Some(next_line) = lines.peek() {
                if next_line.trim().is_empty() {
                    lines.next();
                    continue;
                }
                if leading_spaces(next_line) <= indent {
                    break;
                }
                parts.push(next_line.trim_start().to_string());
                lines.next();
            }
            if !parts.is_empty() {
                values.insert(key, parts.join(" "));
            }
        } else {
            values.insert(key, trim_yaml_value(rest_trimmed));
        }
    }

    values
}

fn leading_spaces(line: &str) -> usize {
    line.chars().take_while(|c| *c == ' ').count()
}

fn trim_yaml_value(value: &str) -> String {
    value.trim().trim_matches('"').trim_matches('\'').to_string()
}

fn summarize_description(raw: Option<&String>) -> String {
    let Some(value) = raw else {
        return "暂无描述，等待补充 SKILL.md frontmatter。".to_string();
    };
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return "暂无描述，等待补充 SKILL.md frontmatter。".to_string();
    }
    // 取首句（以中文句号/问号或英文句点结尾），避免把触发词清单整段塞进卡片
    let first_sentence = trimmed
        .split(|c| c == '。' || c == '？' || c == '！' || c == '.')
        .next()
        .unwrap_or(trimmed)
        .trim();
    let candidate = if first_sentence.is_empty() { trimmed } else { first_sentence };
    truncate_chars(candidate, 120)
}

fn truncate_chars(value: &str, max_chars: usize) -> String {
    let mut output = String::new();
    for (index, character) in value.chars().enumerate() {
        if index >= max_chars {
            output.push('…');
            break;
        }
        output.push(character);
    }
    output
}

fn infer_category(root: &Path, skill_dir: &Path, source: &str) -> Option<String> {
    if source != "hermes" {
        return None;
    }

    let relative = skill_dir.strip_prefix(root).ok()?;
    let mut components = relative.components();
    let first = components.next()?.as_os_str().to_str()?;
    if components.next().is_some() {
        Some(first.to_string())
    } else {
        None
    }
}

/// 按技能名做归类。新增技能时在这里登记分类。
fn categorize_skill(name: &str) -> Option<String> {
    let category = match name {
        "auto-prd" | "prd-writer" | "prd-to-guide" => "product-docs",
        "github-project-analysis" | "web-technology-recon" | "dogfood" | "openai-docs" => "research",
        "brainstorming" => "planning",
        "feishu-upload" | "yuanbao" | "meeting-notes" => "productivity",
        "cn-resume-optimizer" | "find-a-new-job" => "career",
        "skill-creator" | "plugin-creator" | "skill-installer" => "meta",
        "imagegen" => "creative",
        _ => return None,
    };
    Some(category.to_string())
}

fn source_from_path(root: &Path) -> &'static str {
    let path = root.to_string_lossy();
    if path.contains(".codex") {
        "codex"
    } else if path.contains(".hermes") {
        "hermes"
    } else {
        "claude"
    }
}

fn read_usage(root: &Path) -> HashMap<String, SkillUsage> {
    let path = root.join(".usage.json");
    let Ok(content) = fs::read_to_string(path) else {
        return HashMap::new();
    };
    let Ok(value) = serde_json::from_str::<Value>(&content) else {
        return HashMap::new();
    };

    let Some(object) = value.as_object() else {
        return HashMap::new();
    };

    object
        .iter()
        .filter_map(|(name, item)| Some((name.clone(), usage_from_value(item)?)))
        .collect()
}

fn usage_from_value(value: &Value) -> Option<SkillUsage> {
    let object = value.as_object()?;
    Some(SkillUsage {
        use_count: object.get("useCount").or_else(|| object.get("use_count")).and_then(Value::as_u64),
        view_count: object.get("viewCount").or_else(|| object.get("view_count")).and_then(Value::as_u64),
        patch_count: object.get("patchCount").or_else(|| object.get("patch_count")).and_then(Value::as_u64),
        last_used_at: object
            .get("lastUsedAt")
            .or_else(|| object.get("last_used_at"))
            .and_then(Value::as_str)
            .map(ToString::to_string),
        pinned: object.get("pinned").and_then(Value::as_bool),
        state: object.get("state").and_then(Value::as_str).map(ToString::to_string),
    })
}

fn is_hidden_or_generated(path: &PathBuf) -> bool {
    let ignored = [".git", "node_modules", "target", "dist", "build"];
    path.file_name()
        .and_then(|value| value.to_str())
        .is_some_and(|name| ignored.contains(&name))
}
