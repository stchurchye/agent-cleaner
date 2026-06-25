use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

const PROJECTS_KEY: &str = "projects";
const ACTIVITY_KEY: &str = "activity";

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct StoredProject {
    id: String,
    name: String,
    path: String,
    summary_one_line: String,
    purpose: String,
    detected_type: String,
    is_git_repo: bool,
    git_origin: Option<String>,
    tech_stack: Vec<String>,
    key_directories: Vec<StoredKeyDirectory>,
    startup_guess: StoredStartupGuess,
    important_files: Vec<String>,
    analysis_status: String,
    last_scanned_at: String,
    last_analyzed_at: Option<String>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct StoredKeyDirectory {
    path: String,
    reason: String,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct StoredStartupGuess {
    command: String,
    confidence: String,
    reason: String,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct StoredActivityLine {
    time: String,
    message: String,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct StoredSkill {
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
    usage: Option<Value>,
}

#[tauri::command]
pub fn load_projects(app: AppHandle) -> Result<Option<Value>, String> {
    let connection = open_connection(&app)?;
    migrate_legacy_state(&connection)?;

    let mut statement = connection
        .prepare("select payload from projects order by created_at asc")
        .map_err(|error| format!("准备读取项目失败：{}", error))?;
    let rows = statement
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|error| format!("读取项目失败：{}", error))?;

    let mut projects = Vec::new();
    for row in rows.flatten() {
        if let Ok(value) = serde_json::from_str::<Value>(&row) {
            projects.push(value);
        }
    }

    if projects.is_empty() {
        Ok(None)
    } else {
        Ok(Some(Value::Array(projects)))
    }
}

#[tauri::command]
pub fn save_projects(app: AppHandle, projects: Value) -> Result<String, String> {
    let connection = open_connection(&app)?;
    let parsed: Vec<StoredProject> = serde_json::from_value(projects)
        .map_err(|error| format!("解析项目数据失败：{}", error))?;

    let tx = connection
        .unchecked_transaction()
        .map_err(|error| format!("开启事务失败：{}", error))?;
    tx.execute("delete from projects", [])
        .map_err(|error| format!("清空项目失败：{}", error))?;

    for project in parsed {
        let payload = serde_json::to_string(&project)
            .map_err(|error| format!("序列化项目失败：{}", error))?;
        tx.execute(
            "insert into projects (id, name, path, analysis_status, created_at, payload) values (?1, ?2, ?3, ?4, datetime('now'), ?5)",
            params![project.id, project.name, project.path, project.analysis_status, payload],
        )
        .map_err(|error| format!("写入项目失败：{}", error))?;
    }

    tx.commit().map_err(|error| format!("提交项目事务失败：{}", error))?;
    Ok("项目记录已保存到 SQLite。".to_string())
}

#[tauri::command]
pub fn load_activity(app: AppHandle) -> Result<Option<Value>, String> {
    let connection = open_connection(&app)?;

    let mut statement = connection
        .prepare("select project_id, payload from activity order by project_id, seq asc")
        .map_err(|error| format!("准备读取处理过程失败：{}", error))?;
    let rows = statement
        .query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })
        .map_err(|error| format!("读取处理过程失败：{}", error))?;

    let mut map: serde_json::Map<String, Value> = serde_json::Map::new();
    for (project_id, payload) in rows.flatten() {
        let line: Value = serde_json::from_str(&payload).unwrap_or(Value::Null);
        map.entry(project_id)
            .or_insert_with(|| Value::Array(Vec::new()))
            .as_array_mut()
            .unwrap()
            .push(line);
    }

    if map.is_empty() {
        Ok(None)
    } else {
        Ok(Some(Value::Object(map)))
    }
}

#[tauri::command]
pub fn save_activity(app: AppHandle, activity: Value) -> Result<String, String> {
    let connection = open_connection(&app)?;
    let map: serde_json::Map<String, Value> = serde_json::from_value(activity)
        .map_err(|error| format!("解析处理过程失败：{}", error))?;

    let tx = connection
        .unchecked_transaction()
        .map_err(|error| format!("开启事务失败：{}", error))?;
    tx.execute("delete from activity", [])
        .map_err(|error| format!("清空处理过程失败：{}", error))?;

    for (project_id, lines) in map {
        let Some(lines) = lines.as_array() else { continue };
        for (seq, line) in lines.iter().enumerate() {
            let parsed: StoredActivityLine = serde_json::from_value(line.clone())
                .map_err(|error| format!("解析处理过程行失败：{}", error))?;
            let payload = serde_json::to_string(&parsed)
                .map_err(|error| format!("序列化处理过程行失败：{}", error))?;
            tx.execute(
                "insert into activity (project_id, seq, time, message, payload) values (?1, ?2, ?3, ?4, ?5)",
                params![project_id, seq as i64, parsed.time, parsed.message, payload],
            )
            .map_err(|error| format!("写入处理过程失败：{}", error))?;
        }
    }

    tx.commit().map_err(|error| format!("提交处理过程事务失败：{}", error))?;
    Ok("项目处理过程已保存到 SQLite。".to_string())
}

#[tauri::command]
pub fn load_skills_cache(app: AppHandle) -> Result<Option<Value>, String> {
    let connection = open_connection(&app)?;

    let mut statement = connection
        .prepare("select payload from skills order by name asc")
        .map_err(|error| format!("准备读取技能缓存失败：{}", error))?;
    let rows = statement
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|error| format!("读取技能缓存失败：{}", error))?;

    let mut skills = Vec::new();
    for row in rows.flatten() {
        if let Ok(value) = serde_json::from_str::<Value>(&row) {
            skills.push(value);
        }
    }

    if skills.is_empty() {
        Ok(None)
    } else {
        Ok(Some(Value::Array(skills)))
    }
}

#[tauri::command]
pub fn save_skills_cache(app: AppHandle, skills: Value) -> Result<String, String> {
    let connection = open_connection(&app)?;
    let parsed: Vec<StoredSkill> = serde_json::from_value(skills)
        .map_err(|error| format!("解析技能数据失败：{}", error))?;

    let tx = connection
        .unchecked_transaction()
        .map_err(|error| format!("开启事务失败：{}", error))?;
    tx.execute("delete from skills", [])
        .map_err(|error| format!("清空技能缓存失败：{}", error))?;

    for skill in parsed {
        let payload = serde_json::to_string(&skill)
            .map_err(|error| format!("序列化技能失败：{}", error))?;
        let usage_text = skill
            .usage
            .as_ref()
            .map(|value| serde_json::to_string(value).unwrap_or_default());
        tx.execute(
            "insert into skills (id, name, source, path, payload, usage) values (?1, ?2, ?3, ?4, ?5, ?6)",
            params![skill.id, skill.name, skill.source, skill.path, payload, usage_text],
        )
        .map_err(|error| format!("写入技能缓存失败：{}", error))?;
    }

    tx.commit().map_err(|error| format!("提交技能事务失败：{}", error))?;
    Ok("技能缓存已保存到 SQLite。".to_string())
}

#[tauri::command]
pub fn load_settings(app: AppHandle) -> Result<Option<Value>, String> {
    let connection = open_connection(&app)?;
    let value: Option<String> = connection
        .query_row(
            "select value from app_state where key = 'settings'",
            [],
            |row| row.get(0),
        )
        .optional()
        .map_err(|error| format!("读取设置失败：{}", error))?;
    match value {
        Some(raw) => {
            let parsed = serde_json::from_str(&raw)
                .map_err(|error| format!("解析设置失败：{}", error))?;
            Ok(Some(parsed))
        }
        None => Ok(None),
    }
}

#[tauri::command]
pub fn save_settings(app: AppHandle, settings: Value) -> Result<String, String> {
    let connection = open_connection(&app)?;
    let value = serde_json::to_string(&settings)
        .map_err(|error| format!("序列化设置失败：{}", error))?;
    connection
        .execute(
            "insert into app_state (key, value, updated_at) values ('settings', ?1, datetime('now')) \
             on conflict(key) do update set value = excluded.value, updated_at = excluded.updated_at",
            params![value],
        )
        .map_err(|error| format!("写入设置失败：{}", error))?;
    Ok("设置已保存。".to_string())
}

#[tauri::command]
pub fn load_skill_translations(app: AppHandle) -> Result<Option<Value>, String> {
    let connection = open_connection(&app)?;
    let mut statement = connection
        .prepare("select name, description from skill_translations")
        .map_err(|error| format!("准备读取技能翻译失败：{}", error))?;
    let rows = statement
        .query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })
        .map_err(|error| format!("读取技能翻译失败：{}", error))?;

    let mut map = serde_json::Map::new();
    for (name, description) in rows.flatten() {
        map.insert(name, Value::String(description));
    }

    if map.is_empty() {
        Ok(None)
    } else {
        Ok(Some(Value::Object(map)))
    }
}

#[tauri::command]
pub fn upsert_skill_translation(app: AppHandle, name: String, description: String) -> Result<String, String> {
    let connection = open_connection(&app)?;
    connection
        .execute(
            "insert into skill_translations (name, description, updated_at) values (?1, ?2, datetime('now')) \
             on conflict(name) do update set description = excluded.description, updated_at = excluded.updated_at",
            params![name, description],
        )
        .map_err(|error| format!("写入技能翻译失败：{}", error))?;
    Ok("技能翻译已保存。".to_string())
}

#[tauri::command]
pub fn delete_skill_translation(app: AppHandle, name: String) -> Result<String, String> {
    let connection = open_connection(&app)?;
    connection
        .execute("delete from skill_translations where name = ?1", params![name])
        .map_err(|error| format!("删除技能翻译失败：{}", error))?;
    Ok("技能翻译已删除。".to_string())
}

pub fn open_connection(app: &AppHandle) -> Result<Connection, String> {
    let database_path = database_path(app)?;
    let connection = Connection::open(database_path).map_err(|error| format!("打开 SQLite 失败：{}", error))?;
    connection
        .busy_timeout(std::time::Duration::from_secs(5))
        .map_err(|error| format!("设置 busy_timeout 失败：{}", error))?;
    connection
        .execute_batch("pragma journal_mode = WAL; pragma synchronous = NORMAL;")
        .map_err(|error| format!("设置 WAL 模式失败：{}", error))?;
    ensure_schema(&connection)?;
    Ok(connection)
}

fn database_path(app: &AppHandle) -> Result<PathBuf, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("获取应用数据目录失败：{}", error))?;
    fs::create_dir_all(&data_dir).map_err(|error| format!("创建应用数据目录失败：{}", error))?;
    Ok(data_dir.join("local-console.sqlite3"))
}

fn ensure_schema(connection: &Connection) -> Result<(), String> {
    connection
        .execute_batch(
            "create table if not exists app_state (
                key text primary key not null,
                value text not null,
                updated_at text not null default (datetime('now'))
            );
            create table if not exists projects (
                id text primary key not null,
                name text not null,
                path text not null,
                analysis_status text not null,
                created_at text not null default (datetime('now')),
                payload text not null
            );
            create table if not exists activity (
                project_id text not null,
                seq integer not null,
                time text not null,
                message text not null,
                payload text not null,
                primary key (project_id, seq)
            );
            create table if not exists skills (
                id text primary key not null,
                name text not null,
                source text not null,
                path text not null,
                payload text not null,
                usage text
            );
            create table if not exists skill_translations (
                name text primary key not null,
                description text not null,
                updated_at text not null default (datetime('now'))
            );",
        )
        .map_err(|error| format!("初始化 SQLite 表失败：{}", error))?;
    // 兼容历史：旧表可能用的是 skill_id 列，尝试重命名为 name（列已存在则忽略）
    let _ = connection.execute("alter table skill_translations rename column skill_id to name;", []);
    Ok(())
}

fn migrate_legacy_state(connection: &Connection) -> Result<(), String> {
    let already_migrated: Option<String> = connection
        .query_row(
            "select value from app_state where key = 'projects_migrated_v2'",
            [],
            |row| row.get(0),
        )
        .optional()
        .map_err(|error| format!("检查迁移状态失败：{}", error))?;

    if already_migrated.is_some() {
        return Ok(());
    }

    let project_count: i64 = connection
        .query_row("select count(*) from projects", [], |row| row.get(0))
        .map_err(|error| format!("统计项目失败：{}", error))?;
    if project_count > 0 {
        return Ok(());
    }

    let tx = connection
        .unchecked_transaction()
        .map_err(|error| format!("开启迁移事务失败：{}", error))?;

    let legacy: Option<String> = tx
        .query_row(
            "select value from app_state where key = ?1",
            params![PROJECTS_KEY],
            |row| row.get(0),
        )
        .optional()
        .map_err(|error| format!("读取旧项目状态失败：{}", error))?;

    if let Some(value) = legacy {
        if let Ok(arr) = serde_json::from_str::<Vec<Value>>(&value) {
            for project in arr {
                if let Some(id) = project.get("id").and_then(Value::as_str) {
                    let payload = serde_json::to_string(&project).unwrap_or_default();
                    let name = project.get("name").and_then(Value::as_str).unwrap_or("");
                    let path = project.get("path").and_then(Value::as_str).unwrap_or("");
                    let status = project
                        .get("analysisStatus")
                        .and_then(Value::as_str)
                        .unwrap_or("ready");
                    tx.execute(
                        "insert or ignore into projects (id, name, path, analysis_status, created_at, payload) values (?1, ?2, ?3, ?4, datetime('now'), ?5)",
                        params![id, name, path, status, payload],
                    )
                    .map_err(|error| format!("迁移项目失败：{}", error))?;
                }
            }
        }
    }

    let legacy_activity: Option<String> = tx
        .query_row(
            "select value from app_state where key = ?1",
            params![ACTIVITY_KEY],
            |row| row.get(0),
        )
        .optional()
        .map_err(|error| format!("读取旧处理过程失败：{}", error))?;

    if let Some(value) = legacy_activity {
        if let Ok(map) = serde_json::from_str::<serde_json::Map<String, Value>>(&value) {
            for (project_id, lines) in map {
                if let Some(lines) = lines.as_array() {
                    for (seq, line) in lines.iter().enumerate() {
                        let payload = serde_json::to_string(line).unwrap_or_default();
                        let time = line.get("time").and_then(Value::as_str).unwrap_or("");
                        let message = line.get("message").and_then(Value::as_str).unwrap_or("");
                        tx.execute(
                            "insert or ignore into activity (project_id, seq, time, message, payload) values (?1, ?2, ?3, ?4, ?5)",
                            params![project_id, seq as i64, time, message, payload],
                        )
                        .map_err(|error| format!("迁移处理过程失败：{}", error))?;
                    }
                }
            }
        }
    }

    tx.execute(
        "insert or replace into app_state (key, value, updated_at) values ('projects_migrated_v2', '1', datetime('now'))",
        [],
    )
    .map_err(|error| format!("标记迁移完成失败：{}", error))?;

    tx.commit()
        .map_err(|error| format!("提交迁移事务失败：{}", error))?;

    Ok(())
}
