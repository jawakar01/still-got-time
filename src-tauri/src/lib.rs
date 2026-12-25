#[cfg(windows)]
mod saves;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default().plugin(tauri_plugin_opener::init());
    // The phone app has no save folder to look in. People pick a file there themselves.
    #[cfg(windows)]
    let app = app.invoke_handler(tauri::generate_handler![saves::list_saves, saves::read_save]);
    app.run(tauri::generate_context!()).expect("Still Got Time could not start");
}
