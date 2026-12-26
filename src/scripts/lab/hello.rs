//! A Rust greeting service. All three imports are exports of registry.go.
//! Each module owns its own memory, so we pass letters rather than pointers.
#![no_std]

#[link(wasm_import_module = "registry")]
extern "C" {
    fn letter(position: u32, scalar: u32);
    fn get() -> u32;
    fn put(visits: u32) -> u32;
}

static mut NAME: [u8; 96] = [0; 96];

#[no_mangle]
pub extern "C" fn name() -> *mut u8 {
    core::ptr::addr_of_mut!(NAME).cast()
}

#[no_mangle]
pub extern "C" fn greet(length: usize) -> u32 {
    if length == 0 || length > 96 { return 0; }
    // The host completes the write before calling this function.
    let bytes = unsafe { core::slice::from_raw_parts(name(), length) };
    let Ok(text) = core::str::from_utf8(bytes) else { return 0 };
    if text.chars().count() > 24 || text.chars().any(char::is_control) { return 0; }

    for (i, ch) in text.chars().enumerate() {
        unsafe { letter(i as u32, ch as u32) };
    }
    unsafe { put(get().saturating_add(1)) }
}

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}
