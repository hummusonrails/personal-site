//! A small, local version of the workshop's Conway simulation.
//! Build with npm run build:wasm (requires the wasm32-unknown-unknown target).
//! The host can paint the front buffer directly between synchronous ticks.

const WIDTH: usize = 40;
const HEIGHT: usize = 24;
const CELLS: usize = WIDTH * HEIGHT;

static mut BOARD: [u8; CELLS] = [0; CELLS];

#[no_mangle]
pub extern "C" fn cells() -> *mut u8 {
    core::ptr::addr_of_mut!(BOARD).cast()
}

#[no_mangle]
pub extern "C" fn tick(rule: u32) {
    let mut next = [0; CELLS];
    // Single-threaded module, with no host calls or shared memory during a tick.
    let board = unsafe { &mut *core::ptr::addr_of_mut!(BOARD) };
    for y in 0..HEIGHT {
        let top = (y + HEIGHT - 1) % HEIGHT;
        let bottom = (y + 1) % HEIGHT;
        for x in 0..WIDTH {
            let left = (x + WIDTH - 1) % WIDTH;
            let right = (x + 1) % WIDTH;
            let mut neighbors = 0;
            for row in [top, y, bottom] {
                for column in [left, x, right] {
                    if (row != y || column != x) && board[row * WIDTH + column] != 0 {
                        neighbors += 1;
                    }
                }
            }
            let i = y * WIDTH + x;
            // Bits 0–8: births. Bits 9–17: survival. The host supplies the
            // rule table, so one tick never needs to call back into JavaScript.
            let state = u32::from(board[i] != 0);
            next[i] = ((rule >> (state * 9 + neighbors)) & 1) as u8;
        }
    }
    *board = next;
}
