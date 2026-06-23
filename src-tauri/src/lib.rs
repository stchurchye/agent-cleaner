mod commands;

use commands::project_actions::{
    clone_repository, create_folder, launch_claude_code, open_folder, open_path, open_project,
    validate_project_folder,
};
use commands::project_analysis::run_project_analysis;
use commands::project_scan::{discover_projects, scan_project};
use commands::skill_scan::{scan_skills, translate_skill_description};
use commands::storage::{
    delete_skill_translation, load_activity, load_projects, load_skill_translations,
    load_skills_cache, save_activity, save_projects, save_skills_cache, upsert_skill_translation,
};
use commands::terminal::{close_terminal, open_terminal, resize_terminal, write_terminal};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            validate_project_folder,
            open_folder,
            open_path,
            open_project,
            launch_claude_code,
            create_folder,
            clone_repository,
            scan_project,
            discover_projects,
            run_project_analysis,
            scan_skills,
            translate_skill_description,
            load_projects,
            save_projects,
            load_activity,
            save_activity,
            load_skills_cache,
            save_skills_cache,
            load_skill_translations,
            upsert_skill_translation,
            delete_skill_translation,
            open_terminal,
            write_terminal,
            resize_terminal,
            close_terminal,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
