// No black console window behind the app.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    #[cfg(windows)]
    if tauri::webview_version().is_err() {
        explain_missing_webview();
        return;
    }
    still_got_time_lib::run()
}

/// Windows draws the app with a Microsoft part called WebView2. Without it the app can't open a window, so say so.
#[cfg(windows)]
fn explain_missing_webview() {
    use windows_sys::Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::*};
    let wide = |s: &str| s.encode_utf16().chain(Some(0)).collect::<Vec<u16>>();
    let link = "https://developer.microsoft.com/microsoft-edge/webview2/";
    let text = wide(&format!("Still Got Time needs a free Microsoft part called WebView2, and this PC doesn't have it.\n\nOpen Microsoft's download page now? Choose the Evergreen Bootstrapper, install it, then open Still Got Time again.\n\n{link}"));
    let (title, open, link) = (wide("Still Got Time"), wide("open"), wide(link));
    // SAFETY: every pointer is a zero-ended string that lives until the calls return.
    unsafe {
        if MessageBoxW(std::ptr::null_mut(), text.as_ptr(), title.as_ptr(), MB_YESNO | MB_ICONINFORMATION) == IDYES {
            ShellExecuteW(std::ptr::null_mut(), open.as_ptr(), link.as_ptr(), std::ptr::null(), std::ptr::null(), SW_SHOWNORMAL);
        }
    }
}
