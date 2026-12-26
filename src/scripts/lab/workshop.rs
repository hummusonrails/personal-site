//! Local, single-threaded browser adaptations of Ben's workshops.
//! npm run build:wasm, with rustc and the wasm32-unknown-unknown target.

#![no_std]

mod life;

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

// Each pair of adjacent entries is a term's query weight and article weight.
// The host reuses this space for each comparison, with no allocation per call.
const TERMS: usize = 4096;
static mut WEIGHTS: [f32; TERMS * 2] = [0.; TERMS * 2];

#[no_mangle]
pub extern "C" fn weights() -> *mut f32 {
    core::ptr::addr_of_mut!(WEIGHTS).cast()
}

#[no_mangle]
pub extern "C" fn cosine_squared(count: usize) -> f64 {
    let mut dot = 0.;
    let mut a = 0.;
    let mut b = 0.;
    // No imports, shared memory, growth or concurrent writes during this call.
    let pairs = unsafe { &*core::ptr::addr_of!(WEIGHTS) };
    for pair in pairs.chunks_exact(2).take(count.min(TERMS)) {
        let x = pair[0] as f64;
        let y = pair[1] as f64;
        dot += x * y;
        a += x * x;
        b += y * y;
    }
    if a * b == 0. { 0. } else { dot * dot / (a * b) }
}

// Award points in half units, using the workshop's 1, 0.5 and 1.5 multipliers.
#[no_mangle]
pub extern "C" fn payoff(defect: u32, other_defects: u32) -> u32 {
    if other_defects != 0 { 1 } else { 2 + u32::from(defect != 0) }
}

#[no_mangle]
pub extern "C" fn posterior(prior: f64, likelihood: f64, false_alarm: f64) -> f64 {
    let true_alarms = prior * likelihood;
    let all_alarms = true_alarms + (1. - prior) * false_alarm;
    true_alarms / all_alarms
}

#[no_mangle]
pub extern "C" fn reading_ease(words_per_sentence: f64, syllables_per_word: f64) -> f64 {
    206.835 - 1.015 * words_per_sentence - 84.6 * syllables_per_word
}

#[no_mangle]
pub extern "C" fn grade_level(words_per_sentence: f64, syllables_per_word: f64) -> f64 {
    0.39 * words_per_sentence + 11.8 * syllables_per_word - 15.59
}

// Two short strings of up to 64 Unicode scalar values each.
static mut PHRASES: [u32; 128] = [0; 128];

#[no_mangle]
pub extern "C" fn phrases() -> *mut u32 {
    core::ptr::addr_of_mut!(PHRASES).cast()
}

// Levenshtein distance. A single row holds all the costs needed for the
// next character, including the empty prefix at column zero.
#[no_mangle]
pub extern "C" fn edits(left: usize, right: usize) -> usize {
    let (a, b) = unsafe { &*core::ptr::addr_of!(PHRASES) }.split_at(64);
    let mut row: [usize; 65] = core::array::from_fn(|j| j);
    for (i, x) in a.iter().take(left).enumerate() {
        let mut diagonal = i;
        row[0] = i + 1;
        for (j, y) in b.iter().take(right).enumerate() {
            let insert = row[j] + 1;
            let delete = row[j + 1] + 1;
            let replace = diagonal + usize::from(x != y);
            diagonal = row[j + 1];
            row[j + 1] = insert.min(delete).min(replace);
        }
    }
    row[right.min(64)]
}

// Browser adaptation of AirRewards.check_in, with one local traveler.
// The caller owns the balance and publishes each change to the event log.
#[no_mangle]
pub extern "C" fn check_in(current: u64, miles: u64) -> u64 {
    current.saturating_add(miles)
}
