const LOGGING: pure_logging::LogConfig =
    pure_logging::LogConfig::new("pureplayer", module_path!()).with_debug_targets(&["webview"]);

pub fn init<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    pure_logging::init(app, &LOGGING);
}

#[tauri::command]
pub async fn read_launch_log() -> Result<Vec<pure_logging::LogRecord>, String> {
    pure_logging::read_launch_log(&LOGGING)
}

#[cfg(test)]
mod shared_config_tests {
    use super::LOGGING;

    // behavior: R2 AC-010 - same file name, target and debug levels as before the crate
    #[test]
    fn should_keep_the_pureplayer_name_target_and_webview_debug_level_if_using_the_shared_config() {
        assert_eq!(LOGGING.app_name, "pureplayer");
        assert_eq!(LOGGING.target, "pureplayer_lib::logging");
        assert_eq!(
            pure_logging::debug_filters(&LOGGING),
            vec!["pureplayer_lib", "webview"]
        );
        assert!(LOGGING.format.is_none());
    }
}
