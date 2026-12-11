// macOS playback engine. mpv has no \`--wid\` embedding on macOS (only win32,
// X11 and Android), so tauri-plugin-libmpv cannot put a picture into the
// window there. This module drives libmpv through its render API instead: a
// CAOpenGLLayer subclass placed UNDER the WKWebView draws the frames, and the
// transparent webview shows them through the viewport. The commands and the
// \`mpv-event-<label>\` events mirror tauri-plugin-libmpv, so \`src/lib/mpv.ts\`
// keeps one call shape on every platform.

use serde::Deserialize;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub struct MpvConfig {
    #[serde(default)]
    pub initial_options: serde_json::Map<String, serde_json::Value>,
    #[serde(default)]
    pub observed_properties: serde_json::Map<String, serde_json::Value>,
}

#[derive(Debug, Clone, Deserialize)]
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub struct VideoMarginRatio {
    pub left: Option<f64>,
    pub right: Option<f64>,
    pub top: Option<f64>,
    pub bottom: Option<f64>,
}

#[cfg(target_os = "macos")]
async fn blocking<T: Send + 'static>(
    job: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(job)
        .await
        .map_err(|e| format!("mpv: worker failed: {e}"))?
}

#[cfg(target_os = "macos")]
#[tauri::command]
pub async fn mpv_mac_init(
    window: tauri::WebviewWindow,
    mpv_config: MpvConfig,
) -> Result<String, String> {
    blocking(move || imp::init(window, mpv_config)).await
}

#[cfg(target_os = "macos")]
#[tauri::command]
pub async fn mpv_mac_command(name: String, args: Vec<serde_json::Value>) -> Result<(), String> {
    blocking(move || imp::command(&name, &args)).await
}

#[cfg(target_os = "macos")]
#[tauri::command]
pub async fn mpv_mac_set_property(name: String, value: serde_json::Value) -> Result<(), String> {
    blocking(move || imp::set_property(&name, &value)).await
}

#[cfg(target_os = "macos")]
#[tauri::command]
pub async fn mpv_mac_get_property(name: String, format: String) -> Result<serde_json::Value, String> {
    blocking(move || imp::get_property(&name, &format)).await
}

#[cfg(target_os = "macos")]
#[tauri::command]
pub async fn mpv_mac_set_video_margin_ratio(ratio: VideoMarginRatio) -> Result<(), String> {
    blocking(move || imp::set_video_margin_ratio(&ratio)).await
}

#[cfg(target_os = "macos")]
#[tauri::command]
pub async fn mpv_mac_set_invert(inverted: bool) -> Result<(), String> {
    blocking(move || imp::set_invert(inverted)).await
}

#[cfg(target_os = "macos")]
#[tauri::command]
pub async fn mpv_mac_destroy(window: tauri::WebviewWindow) -> Result<(), String> {
    blocking(move || imp::destroy(&window)).await
}

#[cfg(not(target_os = "macos"))]
const NOT_MACOS: &str = "mpv: the mpv_mac_* commands exist only on macOS";

#[cfg(not(target_os = "macos"))]
#[tauri::command]
pub async fn mpv_mac_init(_mpv_config: MpvConfig) -> Result<String, String> {
    Err(NOT_MACOS.into())
}

#[cfg(not(target_os = "macos"))]
#[tauri::command]
pub async fn mpv_mac_command(_name: String, _args: Vec<serde_json::Value>) -> Result<(), String> {
    Err(NOT_MACOS.into())
}

#[cfg(not(target_os = "macos"))]
#[tauri::command]
pub async fn mpv_mac_set_property(_name: String, _value: serde_json::Value) -> Result<(), String> {
    Err(NOT_MACOS.into())
}

#[cfg(not(target_os = "macos"))]
#[tauri::command]
pub async fn mpv_mac_get_property(
    _name: String,
    _format: String,
) -> Result<serde_json::Value, String> {
    Err(NOT_MACOS.into())
}

#[cfg(not(target_os = "macos"))]
#[tauri::command]
pub async fn mpv_mac_set_video_margin_ratio(_ratio: VideoMarginRatio) -> Result<(), String> {
    Err(NOT_MACOS.into())
}

#[cfg(not(target_os = "macos"))]
#[tauri::command]
pub async fn mpv_mac_set_invert(_inverted: bool) -> Result<(), String> {
    Err(NOT_MACOS.into())
}

#[cfg(not(target_os = "macos"))]
#[tauri::command]
pub async fn mpv_mac_destroy() -> Result<(), String> {
    Err(NOT_MACOS.into())
}

#[cfg(target_os = "macos")]
mod imp {
    use super::{MpvConfig, VideoMarginRatio};
    use objc2::encode::{Encode, Encoding};
    use objc2::runtime::{AnyClass, AnyObject, Bool, ClassBuilder, Sel};
    use objc2::{msg_send, sel};
    use serde_json::Value;
    use std::ffi::{c_char, c_int, c_void, CStr, CString};
    use std::path::PathBuf;
    use std::ptr::null_mut;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::{Mutex, MutexGuard, OnceLock};
    use std::time::Duration;
    use tauri::{Emitter, Manager};

    type Handle = *mut c_void;

    const FORMAT_NONE: c_int = 0;
    const FORMAT_STRING: c_int = 1;
    const FORMAT_FLAG: c_int = 3;
    const FORMAT_INT64: c_int = 4;
    const FORMAT_DOUBLE: c_int = 5;

    const EVENT_NONE: c_int = 0;
    const EVENT_SHUTDOWN: c_int = 1;
    const EVENT_START_FILE: c_int = 6;
    const EVENT_END_FILE: c_int = 7;
    const EVENT_FILE_LOADED: c_int = 8;
    const EVENT_PROPERTY_CHANGE: c_int = 22;

    const RENDER_PARAM_INVALID: c_int = 0;
    const RENDER_PARAM_API_TYPE: c_int = 1;
    const RENDER_PARAM_OPENGL_INIT_PARAMS: c_int = 2;
    const RENDER_PARAM_OPENGL_FBO: c_int = 3;
    const RENDER_PARAM_FLIP_Y: c_int = 4;
    const RENDER_UPDATE_FRAME: u64 = 1;

    const GL_VIEWPORT: u32 = 0x0BA2;
    const GL_FRAMEBUFFER_BINDING: u32 = 0x8CA6;

    const CGL_PFA_DOUBLE_BUFFER: c_int = 5;
    const CGL_PFA_ACCELERATED: c_int = 73;
    const CGL_PFA_ALLOW_OFFLINE_RENDERERS: c_int = 96;
    const CGL_PFA_OPENGL_PROFILE: c_int = 99;
    const CGL_PFA_SUPPORTS_AUTOMATIC_GRAPHICS_SWITCHING: c_int = 101;
    const CGL_OGLP_VERSION_3_2_CORE: c_int = 0x3200;

    const RTLD_LAZY: c_int = 0x1;
    // NSViewWidthSizable | NSViewHeightSizable
    const AUTORESIZE_FILL: usize = 2 | 16;
    const NS_WINDOW_BELOW: isize = -1;

    const OPENGL_FRAMEWORK: &CStr = c"/System/Library/Frameworks/OpenGL.framework/OpenGL";

    // vo_gpu user shader: the build has no libavfilter \`negate\`, so inverting
    // the picture is a fragment pass over the final output instead.
    const INVERT_SHADER: &str = "//!HOOK OUTPUT\n//!BIND HOOKED\n//!DESC pureplayer invert colors\nvec4 hook() {\n    vec4 color = HOOKED_texOff(0);\n    return vec4(vec3(1.0) - color.rgb, color.a);\n}\n";

    #[link(name = "OpenGL", kind = "framework")]
    extern "C" {
        fn CGLChoosePixelFormat(attribs: *const c_int, pix: *mut *mut c_void, npix: *mut c_int) -> c_int;
        fn CGLCreateContext(pix: *mut c_void, share: *mut c_void, ctx: *mut *mut c_void) -> c_int;
        fn CGLSetCurrentContext(ctx: *mut c_void) -> c_int;
        fn CGLRetainContext(ctx: *mut c_void) -> *mut c_void;
        fn CGLReleaseContext(ctx: *mut c_void);
        fn CGLRetainPixelFormat(pix: *mut c_void) -> *mut c_void;
        fn CGLReleasePixelFormat(pix: *mut c_void);
        fn CGLLockContext(ctx: *mut c_void) -> c_int;
        fn CGLUnlockContext(ctx: *mut c_void) -> c_int;
        fn glGetIntegerv(pname: u32, data: *mut c_int);
        fn glFlush();
    }

    extern "C" {
        fn dlopen(path: *const c_char, mode: c_int) -> *mut c_void;
        fn dlsym(handle: *mut c_void, symbol: *const c_char) -> *mut c_void;
    }

    #[repr(C)]
    struct MpvEvent {
        event_id: c_int,
        error: c_int,
        reply_userdata: u64,
        data: *mut c_void,
    }

    #[repr(C)]
    struct MpvEventProperty {
        name: *const c_char,
        format: c_int,
        data: *mut c_void,
    }

    #[repr(C)]
    struct MpvEventEndFile {
        reason: c_int,
        error: c_int,
    }

    #[repr(C)]
    struct RenderParam {
        kind: c_int,
        data: *mut c_void,
    }

    #[repr(C)]
    struct OpenGlInitParams {
        get_proc_address: Option<unsafe extern "C" fn(*mut c_void, *const c_char) -> *mut c_void>,
        get_proc_address_ctx: *mut c_void,
    }

    #[repr(C)]
    struct OpenGlFbo {
        fbo: c_int,
        w: c_int,
        h: c_int,
        internal_format: c_int,
    }

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct CGPoint {
        x: f64,
        y: f64,
    }

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct CGSize {
        width: f64,
        height: f64,
    }

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct CGRect {
        origin: CGPoint,
        size: CGSize,
    }

    unsafe impl Encode for CGPoint {
        const ENCODING: Encoding = Encoding::Struct("CGPoint", &[f64::ENCODING, f64::ENCODING]);
    }

    unsafe impl Encode for CGSize {
        const ENCODING: Encoding = Encoding::Struct("CGSize", &[f64::ENCODING, f64::ENCODING]);
    }

    unsafe impl Encode for CGRect {
        const ENCODING: Encoding =
            Encoding::Struct("CGRect", &[CGPoint::ENCODING, CGSize::ENCODING]);
    }

    struct Api {
        create: unsafe extern "C" fn() -> Handle,
        create_client: unsafe extern "C" fn(Handle, *const c_char) -> Handle,
        initialize: unsafe extern "C" fn(Handle) -> c_int,
        set_option_string: unsafe extern "C" fn(Handle, *const c_char, *const c_char) -> c_int,
        set_property_string: unsafe extern "C" fn(Handle, *const c_char, *const c_char) -> c_int,
        get_property: unsafe extern "C" fn(Handle, *const c_char, c_int, *mut c_void) -> c_int,
        command: unsafe extern "C" fn(Handle, *mut *const c_char) -> c_int,
        observe_property: unsafe extern "C" fn(Handle, u64, *const c_char, c_int) -> c_int,
        wait_event: unsafe extern "C" fn(Handle, f64) -> *mut MpvEvent,
        destroy: unsafe extern "C" fn(Handle),
        terminate_destroy: unsafe extern "C" fn(Handle),
        free: unsafe extern "C" fn(*mut c_void),
        error_string: unsafe extern "C" fn(c_int) -> *const c_char,
        render_create: unsafe extern "C" fn(*mut *mut c_void, Handle, *mut RenderParam) -> c_int,
        render_set_update_callback:
            unsafe extern "C" fn(*mut c_void, Option<unsafe extern "C" fn(*mut c_void)>, *mut c_void),
        render_update: unsafe extern "C" fn(*mut c_void) -> u64,
        render_render: unsafe extern "C" fn(*mut c_void, *mut RenderParam) -> c_int,
        render_report_swap: unsafe extern "C" fn(*mut c_void),
        render_free: unsafe extern "C" fn(*mut c_void),
        _lib: libloading::Library,
    }

    unsafe fn sym<T: Copy>(lib: &libloading::Library, name: &[u8]) -> Result<T, String> {
        unsafe { lib.get::<T>(name) }.map(|s| *s).map_err(|e| {
            format!(
                "mpv: libmpv has no symbol {}: {e}",
                String::from_utf8_lossy(&name[..name.len() - 1])
            )
        })
    }

    // \`tauri:fast\` and the bundle both get the dylibs from \`bundle.macOS.frameworks\`
    // (tauri.macos.conf.json): tauri-build copies them to \`target/Frameworks\`,
    // the bundler to \`Contents/Frameworks\` - both are \`<exe dir>/../Frameworks\`.
    fn library_candidates() -> Vec<PathBuf> {
        let mut paths = Vec::new();
        if let Some(dir) = std::env::current_exe().ok().and_then(|exe| exe.parent().map(PathBuf::from)) {
            paths.push(dir.join("../Frameworks/libmpv.dylib"));
            paths.push(dir.join("lib/libmpv.dylib"));
        }
        paths
    }

    fn load_api() -> Result<Api, String> {
        let candidates = library_candidates();
        let path = candidates.iter().find(|p| p.exists()).ok_or_else(|| {
            format!(
                "mpv: libmpv.dylib not found (looked in {candidates:?}); run scripts/fetch-libmpv.sh"
            )
        })?;
        log::info!("mpv: loading libmpv from {}", path.display());
        let lib = unsafe { libloading::Library::new(path) }
            .map_err(|e| format!("mpv: failed to load {}: {e}", path.display()))?;
        let api = unsafe {
            Api {
                create: sym(&lib, b"mpv_create\0")?,
                create_client: sym(&lib, b"mpv_create_client\0")?,
                initialize: sym(&lib, b"mpv_initialize\0")?,
                set_option_string: sym(&lib, b"mpv_set_option_string\0")?,
                set_property_string: sym(&lib, b"mpv_set_property_string\0")?,
                get_property: sym(&lib, b"mpv_get_property\0")?,
                command: sym(&lib, b"mpv_command\0")?,
                observe_property: sym(&lib, b"mpv_observe_property\0")?,
                wait_event: sym(&lib, b"mpv_wait_event\0")?,
                destroy: sym(&lib, b"mpv_destroy\0")?,
                terminate_destroy: sym(&lib, b"mpv_terminate_destroy\0")?,
                free: sym(&lib, b"mpv_free\0")?,
                error_string: sym(&lib, b"mpv_error_string\0")?,
                render_create: sym(&lib, b"mpv_render_context_create\0")?,
                render_set_update_callback: sym(&lib, b"mpv_render_context_set_update_callback\0")?,
                render_update: sym(&lib, b"mpv_render_context_update\0")?,
                render_render: sym(&lib, b"mpv_render_context_render\0")?,
                render_report_swap: sym(&lib, b"mpv_render_context_report_swap\0")?,
                render_free: sym(&lib, b"mpv_render_context_free\0")?,
                _lib: lib,
            }
        };
        log::info!("mpv: libmpv loaded");
        Ok(api)
    }

    fn api() -> Result<&'static Api, String> {
        static API: OnceLock<Result<Api, String>> = OnceLock::new();
        API.get_or_init(load_api).as_ref().map_err(Clone::clone)
    }

    #[derive(Clone, Copy)]
    struct SendPtr(*mut c_void);
    unsafe impl Send for SendPtr {}

    struct Core {
        handle: SendPtr,
    }

    // Everything the layer callbacks touch. They run on Core Animation's
    // threads, so it lives behind its own lock, separate from the core handle.
    struct Render {
        ctx: *mut c_void,
        cgl: *mut c_void,
        pixel_format: *mut c_void,
        drawn: (i32, i32),
        view: *mut AnyObject,
        layer: *mut AnyObject,
    }
    unsafe impl Send for Render {}

    static CORE: Mutex<Option<Core>> = Mutex::new(None);
    static RENDER: Mutex<Option<Render>> = Mutex::new(None);
    static FRAME_PENDING: AtomicBool = AtomicBool::new(false);

    fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
        mutex.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn error_text(api: &Api, code: c_int) -> String {
        let text = unsafe { (api.error_string)(code) };
        if text.is_null() {
            format!("mpv error {code}")
        } else {
            unsafe { CStr::from_ptr(text) }.to_string_lossy().into_owned()
        }
    }

    fn check(api: &Api, code: c_int, what: &str) -> Result<(), String> {
        if code < 0 {
            Err(format!("mpv: {what} failed: {}", error_text(api, code)))
        } else {
            Ok(())
        }
    }

    fn cstring(value: &str) -> Result<CString, String> {
        CString::new(value).map_err(|e| format!("mpv: string has a NUL byte: {e}"))
    }

    fn value_text(value: &Value) -> String {
        match value {
            Value::Bool(true) => "yes".into(),
            Value::Bool(false) => "no".into(),
            Value::String(s) => s.clone(),
            Value::Null => String::new(),
            other => other.to_string(),
        }
    }

    fn format_code(format: &str) -> c_int {
        match format {
            "flag" => FORMAT_FLAG,
            "int64" => FORMAT_INT64,
            "double" => FORMAT_DOUBLE,
            "none" => FORMAT_NONE,
            _ => FORMAT_STRING,
        }
    }

    fn core_handle() -> Result<Handle, String> {
        lock(&CORE)
            .as_ref()
            .map(|core| core.handle.0)
            .ok_or_else(|| "mpv: not initialized".to_string())
    }

    pub fn init(window: tauri::WebviewWindow, config: MpvConfig) -> Result<String, String> {
        let label = window.label().to_string();
        if lock(&CORE).is_some() {
            log::info!("mpv: already initialized for window {label}");
            return Ok(label);
        }
        let api = api()?;
        log::info!("mpv: init window={label}");

        let handle = unsafe { (api.create)() };
        if handle.is_null() {
            return Err("mpv: mpv_create returned null".into());
        }
        match start(api, handle, &window, &config) {
            Ok(()) => {
                *lock(&CORE) = Some(Core { handle: SendPtr(handle) });
                if let Some(force) = config.initial_options.get("force-window") {
                    // Only now: a VO created before the render context exists
                    // would open mpv's own window instead of drawing in ours.
                    let _ = set_property("force-window", force);
                }
                log::info!("mpv: ready (render API, CAOpenGLLayer under the webview)");
                Ok(label)
            }
            Err(error) => {
                log::error!("{error}");
                teardown_render(&window);
                unsafe { (api.terminate_destroy)(handle) };
                Err(error)
            }
        }
    }

    fn start(
        api: &'static Api,
        handle: Handle,
        window: &tauri::WebviewWindow,
        config: &MpvConfig,
    ) -> Result<(), String> {
        for (name, value) in &config.initial_options {
            if matches!(name.as_str(), "vo" | "wid" | "force-window") {
                continue;
            }
            let (c_name, c_value) = (cstring(name)?, cstring(&value_text(value))?);
            let code = unsafe { (api.set_option_string)(handle, c_name.as_ptr(), c_value.as_ptr()) };
            // Options shared with the Windows plugin path may not exist in this
            // build (`osc` needs Lua, which media-kit leaves out): skip, don't fail.
            if let Err(e) = check(api, code, &format!("option {name}")) {
                log::warn!("{e} - skipped");
            }
        }
        let code = unsafe { (api.set_option_string)(handle, c"vo".as_ptr(), c"libmpv".as_ptr()) };
        check(api, code, "option vo=libmpv")?;
        check(api, unsafe { (api.initialize)(handle) }, "initialize")?;
        log::info!("mpv: core initialized");

        start_events(api, handle, window, config)?;
        create_render(api, handle)?;
        attach_layer(window)
    }

    fn start_events(
        api: &'static Api,
        handle: Handle,
        window: &tauri::WebviewWindow,
        config: &MpvConfig,
    ) -> Result<(), String> {
        let events = unsafe { (api.create_client)(handle, c"pureplayer-events".as_ptr()) };
        if events.is_null() {
            return Err("mpv: mpv_create_client returned null".into());
        }
        for (index, (name, format)) in config.observed_properties.iter().enumerate() {
            let c_name = cstring(name)?;
            let format = format_code(format.as_str().unwrap_or("string"));
            let code = unsafe { (api.observe_property)(events, index as u64 + 1, c_name.as_ptr(), format) };
            check(api, code, &format!("observe {name}"))?;
        }
        let app = window.app_handle().clone();
        let label = window.label().to_string();
        let events = SendPtr(events);
        std::thread::Builder::new()
            .name("mpv-events".into())
            .spawn(move || event_loop(api, events, app, label))
            .map_err(|e| format!("mpv: event thread failed to start: {e}"))?;
        Ok(())
    }

    fn event_loop(api: &'static Api, events: SendPtr, app: tauri::AppHandle, label: String) {
        let events = events;
        let name = format!("mpv-event-{label}");
        log::info!("mpv: event loop started");
        loop {
            let event = unsafe { &*(api.wait_event)(events.0, -1.0) };
            let payload = match event.event_id {
                EVENT_NONE => continue,
                EVENT_SHUTDOWN => {
                    let _ = app.emit_to(label.as_str(), &name, serde_json::json!({ "event": "shutdown" }));
                    break;
                }
                EVENT_PROPERTY_CHANGE if !event.data.is_null() => {
                    let property = unsafe { &*(event.data as *const MpvEventProperty) };
                    serde_json::json!({
                        "event": "property-change",
                        "name": unsafe { CStr::from_ptr(property.name) }.to_string_lossy(),
                        "data": unsafe { property_value(property) },
                        "id": event.reply_userdata,
                    })
                }
                EVENT_START_FILE => serde_json::json!({ "event": "start-file" }),
                EVENT_FILE_LOADED => serde_json::json!({ "event": "file-loaded" }),
                EVENT_END_FILE if !event.data.is_null() => {
                    let end = unsafe { &*(event.data as *const MpvEventEndFile) };
                    log::info!("mpv: end-file reason={} error={}", end.reason, end.error);
                    serde_json::json!({ "event": "end-file", "reason": end.reason, "error": end.error })
                }
                _ => continue,
            };
            if let Err(e) = app.emit_to(label.as_str(), &name, payload) {
                log::warn!("mpv: emit failed: {e}");
            }
        }
        unsafe { (api.destroy)(events.0) };
        log::info!("mpv: event loop stopped");
    }

    unsafe fn property_value(property: &MpvEventProperty) -> Value {
        if property.data.is_null() {
            return Value::Null;
        }
        unsafe {
            match property.format {
                FORMAT_FLAG => Value::Bool(*(property.data as *const c_int) != 0),
                FORMAT_INT64 => Value::from(*(property.data as *const i64)),
                FORMAT_DOUBLE => serde_json::Number::from_f64(*(property.data as *const f64))
                    .map(Value::Number)
                    .unwrap_or(Value::Null),
                FORMAT_STRING => {
                    let text = *(property.data as *const *const c_char);
                    if text.is_null() {
                        Value::Null
                    } else {
                        Value::String(CStr::from_ptr(text).to_string_lossy().into_owned())
                    }
                }
                _ => Value::Null,
            }
        }
    }

    fn choose_pixel_format() -> Result<*mut c_void, String> {
        let attempts: [&[c_int]; 2] = [
            &[
                CGL_PFA_OPENGL_PROFILE,
                CGL_OGLP_VERSION_3_2_CORE,
                CGL_PFA_ACCELERATED,
                CGL_PFA_DOUBLE_BUFFER,
                CGL_PFA_ALLOW_OFFLINE_RENDERERS,
                CGL_PFA_SUPPORTS_AUTOMATIC_GRAPHICS_SWITCHING,
                0,
            ],
            &[CGL_PFA_ACCELERATED, CGL_PFA_DOUBLE_BUFFER, 0],
        ];
        for attributes in attempts {
            let mut pixel_format = null_mut();
            let mut count: c_int = 0;
            let code = unsafe { CGLChoosePixelFormat(attributes.as_ptr(), &mut pixel_format, &mut count) };
            if code == 0 && !pixel_format.is_null() {
                return Ok(pixel_format);
            }
            log::warn!("mpv: CGLChoosePixelFormat failed code={code}, trying the next attribute set");
        }
        Err("mpv: no usable OpenGL pixel format".into())
    }

    unsafe extern "C" fn get_proc_address(ctx: *mut c_void, name: *const c_char) -> *mut c_void {
        unsafe { dlsym(ctx, name) }
    }

    unsafe extern "C" fn on_render_update(_ctx: *mut c_void) {
        FRAME_PENDING.store(true, Ordering::Release);
    }

    fn create_render(api: &'static Api, handle: Handle) -> Result<(), String> {
        let pixel_format = choose_pixel_format()?;
        let mut cgl = null_mut();
        let code = unsafe { CGLCreateContext(pixel_format, null_mut(), &mut cgl) };
        if code != 0 || cgl.is_null() {
            unsafe { CGLReleasePixelFormat(pixel_format) };
            return Err(format!("mpv: CGLCreateContext failed code={code}"));
        }
        let gl_library = unsafe { dlopen(OPENGL_FRAMEWORK.as_ptr(), RTLD_LAZY) };
        if gl_library.is_null() {
            unsafe {
                CGLReleaseContext(cgl);
                CGLReleasePixelFormat(pixel_format);
            }
            return Err("mpv: could not dlopen OpenGL.framework".into());
        }
        let mut init_params = OpenGlInitParams {
            get_proc_address: Some(get_proc_address),
            get_proc_address_ctx: gl_library,
        };
        let mut params = [
            RenderParam { kind: RENDER_PARAM_API_TYPE, data: c"opengl".as_ptr() as *mut c_void },
            RenderParam {
                kind: RENDER_PARAM_OPENGL_INIT_PARAMS,
                data: &mut init_params as *mut OpenGlInitParams as *mut c_void,
            },
            RenderParam { kind: RENDER_PARAM_INVALID, data: null_mut() },
        ];
        let mut ctx = null_mut();
        let code = unsafe {
            CGLLockContext(cgl);
            CGLSetCurrentContext(cgl);
            let code = (api.render_create)(&mut ctx, handle, params.as_mut_ptr());
            CGLSetCurrentContext(null_mut());
            CGLUnlockContext(cgl);
            code
        };
        if code < 0 || ctx.is_null() {
            unsafe {
                CGLReleaseContext(cgl);
                CGLReleasePixelFormat(pixel_format);
            }
            return Err(format!("mpv: render context create failed: {}", error_text(api, code)));
        }
        unsafe { (api.render_set_update_callback)(ctx, Some(on_render_update), null_mut()) };
        *lock(&RENDER) = Some(Render {
            ctx,
            cgl,
            pixel_format,
            drawn: (0, 0),
            view: null_mut(),
            layer: null_mut(),
        });
        log::info!("mpv: OpenGL render context created");
        Ok(())
    }

    fn layer_class() -> &'static AnyClass {
        static CLASS: OnceLock<&'static AnyClass> = OnceLock::new();
        CLASS.get_or_init(|| {
            let superclass = AnyClass::get(c"CAOpenGLLayer").expect("QuartzCore has CAOpenGLLayer");
            let mut builder = ClassBuilder::new(c"PurePlayerMpvLayer", superclass)
                .expect("PurePlayerMpvLayer is registered once");
            unsafe {
                builder.add_method(
                    sel!(copyCGLPixelFormatForDisplayMask:),
                    layer_pixel_format as unsafe extern "C-unwind" fn(*mut AnyObject, Sel, u32) -> *mut c_void,
                );
                builder.add_method(
                    sel!(copyCGLContextForPixelFormat:),
                    layer_context
                        as unsafe extern "C-unwind" fn(*mut AnyObject, Sel, *mut c_void) -> *mut c_void,
                );
                builder.add_method(
                    sel!(canDrawInCGLContext:pixelFormat:forLayerTime:displayTime:),
                    layer_can_draw
                        as unsafe extern "C-unwind" fn(
                            *mut AnyObject,
                            Sel,
                            *mut c_void,
                            *mut c_void,
                            f64,
                            *const c_void,
                        ) -> Bool,
                );
                builder.add_method(
                    sel!(drawInCGLContext:pixelFormat:forLayerTime:displayTime:),
                    layer_draw
                        as unsafe extern "C-unwind" fn(
                            *mut AnyObject,
                            Sel,
                            *mut c_void,
                            *mut c_void,
                            f64,
                            *const c_void,
                        ),
                );
            }
            builder.register()
        })
    }

    unsafe extern "C-unwind" fn layer_pixel_format(_this: *mut AnyObject, _sel: Sel, _mask: u32) -> *mut c_void {
        match lock(&RENDER).as_ref() {
            Some(render) => unsafe { CGLRetainPixelFormat(render.pixel_format) },
            None => choose_pixel_format().unwrap_or(null_mut()),
        }
    }

    unsafe extern "C-unwind" fn layer_context(_this: *mut AnyObject, _sel: Sel, pixel_format: *mut c_void) -> *mut c_void {
        if let Some(render) = lock(&RENDER).as_ref() {
            return unsafe { CGLRetainContext(render.cgl) };
        }
        let mut cgl = null_mut();
        unsafe { CGLCreateContext(pixel_format, null_mut(), &mut cgl) };
        cgl
    }

    // Core Animation asks before every frame (the layer is asynchronous): draw
    // only when mpv has a new frame or the layer changed size, so a paused
    // video costs nothing.
    unsafe extern "C-unwind" fn layer_can_draw(
        this: *mut AnyObject,
        _sel: Sel,
        _cgl: *mut c_void,
        _pixel_format: *mut c_void,
        _time: f64,
        _timestamp: *const c_void,
    ) -> Bool {
        let Ok(api) = api() else { return Bool::NO };
        let mut guard = lock(&RENDER);
        let Some(render) = guard.as_mut() else { return Bool::NO };
        let bounds: CGRect = unsafe { msg_send![this, bounds] };
        let scale: f64 = unsafe { msg_send![this, contentsScale] };
        let size = (
            (bounds.size.width * scale).round() as i32,
            (bounds.size.height * scale).round() as i32,
        );
        let resized = size != render.drawn;
        let frame = FRAME_PENDING.swap(false, Ordering::AcqRel)
            && unsafe { (api.render_update)(render.ctx) } & RENDER_UPDATE_FRAME != 0;
        if resized {
            render.drawn = size;
        }
        Bool::new(frame || resized)
    }

    unsafe extern "C-unwind" fn layer_draw(
        _this: *mut AnyObject,
        _sel: Sel,
        _cgl: *mut c_void,
        _pixel_format: *mut c_void,
        _time: f64,
        _timestamp: *const c_void,
    ) {
        if let (Ok(api), Some(render)) = (api(), lock(&RENDER).as_ref()) {
            let mut fbo: c_int = 0;
            let mut viewport: [c_int; 4] = [0; 4];
            unsafe {
                glGetIntegerv(GL_FRAMEBUFFER_BINDING, &mut fbo);
                glGetIntegerv(GL_VIEWPORT, viewport.as_mut_ptr());
            }
            let mut target = OpenGlFbo { fbo, w: viewport[2], h: viewport[3], internal_format: 0 };
            let mut flip_y: c_int = 1;
            let mut params = [
                RenderParam {
                    kind: RENDER_PARAM_OPENGL_FBO,
                    data: &mut target as *mut OpenGlFbo as *mut c_void,
                },
                RenderParam { kind: RENDER_PARAM_FLIP_Y, data: &mut flip_y as *mut c_int as *mut c_void },
                RenderParam { kind: RENDER_PARAM_INVALID, data: null_mut() },
            ];
            unsafe { (api.render_render)(render.ctx, params.as_mut_ptr()) };
            unsafe { glFlush() };
            unsafe { (api.render_report_swap)(render.ctx) };
        } else {
            unsafe { glFlush() };
        }
    }

    fn on_main<T: Send + 'static>(
        window: &tauri::WebviewWindow,
        job: impl FnOnce(*mut AnyObject, *mut AnyObject) -> T + Send + 'static,
    ) -> Result<T, String> {
        let (tx, rx) = std::sync::mpsc::channel();
        window
            .with_webview(move |webview| {
                let result = job(webview.inner() as *mut AnyObject, webview.ns_window() as *mut AnyObject);
                let _ = tx.send(result);
            })
            .map_err(|e| format!("mpv: with_webview failed: {e}"))?;
        rx.recv_timeout(Duration::from_secs(5))
            .map_err(|e| format!("mpv: main-thread job did not finish: {e}"))
    }

    // Puts a layer-hosting NSView with the mpv layer directly under the
    // WKWebView, in the same parent, sized to it and following its resizes.
    // The webview stops painting its own background, so every transparent
    // pixel of the page (the viewport) shows the video.
    fn attach_layer(window: &tauri::WebviewWindow) -> Result<(), String> {
        let attached = on_main(window, move |webview, ns_window| -> Result<(SendPtr, SendPtr), String> {
            let class = layer_class();
            if webview.is_null() || ns_window.is_null() {
                return Err("mpv: webview or window handle is null".into());
            }
            unsafe {
                let parent: *mut AnyObject = msg_send![webview, superview];
                if parent.is_null() {
                    return Err("mpv: the webview has no parent view".into());
                }
                let bounds: CGRect = msg_send![parent, bounds];
                let scale: f64 = msg_send![ns_window, backingScaleFactor];

                let layer: *mut AnyObject = msg_send![class, new];
                let _: () = msg_send![layer, setAsynchronous: true];
                let _: () = msg_send![layer, setOpaque: true];
                let _: () = msg_send![layer, setNeedsDisplayOnBoundsChange: true];
                let _: () = msg_send![layer, setContentsScale: scale];

                let view_class = AnyClass::get(c"NSView").ok_or("mpv: NSView class missing")?;
                let view: *mut AnyObject = msg_send![view_class, new];
                let _: () = msg_send![view, setFrame: bounds];
                let _: () = msg_send![view, setLayer: layer];
                let _: () = msg_send![view, setWantsLayer: true];
                let _: () = msg_send![view, setAutoresizingMask: AUTORESIZE_FILL];
                let _: () = msg_send![parent, addSubview: view, positioned: NS_WINDOW_BELOW, relativeTo: webview];

                let number_class = AnyClass::get(c"NSNumber").ok_or("mpv: NSNumber class missing")?;
                let string_class = AnyClass::get(c"NSString").ok_or("mpv: NSString class missing")?;
                let no: *mut AnyObject = msg_send![number_class, numberWithBool: false];
                let key: *mut AnyObject = msg_send![string_class, stringWithUTF8String: c"drawsBackground".as_ptr()];
                let _: () = msg_send![webview, setValue: no, forKey: key];

                Ok((SendPtr(view.cast()), SendPtr(layer.cast())))
            }
        })??;
        let mut guard = lock(&RENDER);
        let render = guard.as_mut().ok_or("mpv: render state vanished during attach")?;
        render.view = attached.0 .0.cast();
        render.layer = attached.1 .0.cast();
        log::info!("mpv: video layer attached under the webview");
        Ok(())
    }

    // Order matters: the render context goes first (mpv deadlocks if the core
    // dies while it is alive), with its GL context current, as the API demands.
    fn teardown_render(window: &tauri::WebviewWindow) {
        let Some(render) = lock(&RENDER).take() else { return };
        if let Ok(api) = api() {
            unsafe {
                CGLLockContext(render.cgl);
                CGLSetCurrentContext(render.cgl);
                (api.render_free)(render.ctx);
                CGLSetCurrentContext(null_mut());
                CGLUnlockContext(render.cgl);
            }
        }
        let (view, layer) = (SendPtr(render.view.cast()), SendPtr(render.layer.cast()));
        let removed = on_main(window, move |_, _| unsafe {
            let (view, layer) = (view, layer);
            let view: *mut AnyObject = view.0.cast();
            let layer: *mut AnyObject = layer.0.cast();
            if !view.is_null() {
                let _: () = msg_send![view, removeFromSuperview];
                objc2::ffi::objc_release(view);
            }
            if !layer.is_null() {
                objc2::ffi::objc_release(layer);
            }
        });
        if let Err(e) = removed {
            log::warn!("{e}");
        }
        unsafe {
            CGLReleaseContext(render.cgl);
            CGLReleasePixelFormat(render.pixel_format);
        }
        log::info!("mpv: video layer removed");
    }

    pub fn destroy(window: &tauri::WebviewWindow) -> Result<(), String> {
        let Some(core) = lock(&CORE).take() else {
            log::info!("mpv: destroy with no instance");
            return Ok(());
        };
        teardown_render(window);
        let api = api()?;
        unsafe { (api.terminate_destroy)(core.handle.0) };
        log::info!("mpv: instance destroyed");
        Ok(())
    }

    pub fn command(name: &str, args: &[Value]) -> Result<(), String> {
        let api = api()?;
        let handle = core_handle()?;
        let mut owned = vec![cstring(name)?];
        for arg in args {
            owned.push(cstring(&value_text(arg))?);
        }
        let mut pointers: Vec<*const c_char> = owned.iter().map(|s| s.as_ptr()).collect();
        pointers.push(std::ptr::null());
        let code = unsafe { (api.command)(handle, pointers.as_mut_ptr()) };
        check(api, code, &format!("command {name}"))
    }

    pub fn set_property(name: &str, value: &Value) -> Result<(), String> {
        let api = api()?;
        let handle = core_handle()?;
        let (c_name, c_value) = (cstring(name)?, cstring(&value_text(value))?);
        let code = unsafe { (api.set_property_string)(handle, c_name.as_ptr(), c_value.as_ptr()) };
        check(api, code, &format!("set {name}"))
    }

    pub fn get_property(name: &str, format: &str) -> Result<Value, String> {
        let api = api()?;
        let handle = core_handle()?;
        let c_name = cstring(name)?;
        let what = format!("get {name}");
        unsafe {
            match format {
                "double" => {
                    let mut value: f64 = 0.0;
                    check(api, (api.get_property)(handle, c_name.as_ptr(), FORMAT_DOUBLE, &mut value as *mut f64 as *mut c_void), &what)?;
                    Ok(serde_json::Number::from_f64(value).map(Value::Number).unwrap_or(Value::Null))
                }
                "int64" => {
                    let mut value: i64 = 0;
                    check(api, (api.get_property)(handle, c_name.as_ptr(), FORMAT_INT64, &mut value as *mut i64 as *mut c_void), &what)?;
                    Ok(Value::from(value))
                }
                "flag" => {
                    let mut value: c_int = 0;
                    check(api, (api.get_property)(handle, c_name.as_ptr(), FORMAT_FLAG, &mut value as *mut c_int as *mut c_void), &what)?;
                    Ok(Value::Bool(value != 0))
                }
                _ => {
                    let mut text: *mut c_char = null_mut();
                    check(api, (api.get_property)(handle, c_name.as_ptr(), FORMAT_STRING, &mut text as *mut *mut c_char as *mut c_void), &what)?;
                    if text.is_null() {
                        return Ok(Value::Null);
                    }
                    let value = CStr::from_ptr(text).to_string_lossy().into_owned();
                    (api.free)(text.cast());
                    Ok(Value::String(value))
                }
            }
        }
    }

    pub fn set_video_margin_ratio(ratio: &VideoMarginRatio) -> Result<(), String> {
        for (name, value) in [
            ("video-margin-ratio-left", ratio.left),
            ("video-margin-ratio-right", ratio.right),
            ("video-margin-ratio-top", ratio.top),
            ("video-margin-ratio-bottom", ratio.bottom),
        ] {
            if let Some(value) = value {
                set_property(name, &Value::from(value))?;
            }
        }
        Ok(())
    }

    pub fn set_invert(inverted: bool) -> Result<(), String> {
        if !inverted {
            return set_property("glsl-shaders", &Value::String(String::new()));
        }
        let path = std::env::temp_dir().join("pureplayer-invert.glsl");
        std::fs::write(&path, INVERT_SHADER)
            .map_err(|e| format!("mpv: writing {} failed: {e}", path.display()))?;
        set_property("glsl-shaders", &Value::String(path.to_string_lossy().into_owned()))
    }
}
