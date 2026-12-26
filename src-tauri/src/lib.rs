#[cfg(windows)]
mod saves;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default().plugin(tauri_plugin_opener::init());
    // Android has no Steam save folder, so these commands are Windows only.
    #[cfg(windows)]
    let app = app.invoke_handler(tauri::generate_handler![saves::list_saves, saves::read_save]);
    app.run(tauri::generate_context!()).expect("Still Got Time could not start");
}
