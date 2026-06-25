mod commands;

use commands::project_actions::{
    clone_repository, create_folder, launch_claude_code, open_folder, open_path, open_project,
    run_shell_in_terminal, validate_project_folder,
};
use commands::project_analysis::run_project_analysis;
use commands::project_scan::{discover_projects, scan_project};
use commands::skill_scan::{copy_skill_to, scan_skills, translate_skill_description};
use commands::storage::{
    delete_skill_translation, load_activity, load_projects, load_settings, load_skill_translations,
    load_skills_cache, save_activity, save_projects, save_settings, save_skills_cache,
    upsert_skill_translation,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            validate_project_folder,
            open_folder,
            open_path,
            open_project,
            launch_claude_code,
            run_shell_in_terminal,
            create_folder,
            clone_repository,
            scan_project,
            discover_projects,
            run_project_analysis,
            scan_skills,
            translate_skill_description,
            copy_skill_to,
            load_projects,
            save_projects,
            load_activity,
            save_activity,
            load_skills_cache,
            save_skills_cache,
            load_skill_translations,
            upsert_skill_translation,
            delete_skill_translation,
            load_settings,
            save_settings,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
