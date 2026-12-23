//! DOCX ZIP checksum, processed in fixed-size chunks without allocating per file.
#![no_std]

use core::ptr::addr_of_mut;

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

const fn tables() -> [[u32; 256]; 8] {
    let mut table = [[0; 256]; 8];
    let mut index = 0;
    while index < 256 {
        let mut value = index as u32;
        let mut row = 0;
        while row < 8 {
            let mut bit = 0;
            while bit < 8 {
                value = (value >> 1) ^ (0xedb88320 & (0u32.wrapping_sub(value & 1)));
                bit += 1;
            }
            table[row][index] = value;
            row += 1;
        }
        index += 1;
    }
    table
}

static TABLE: [[u32; 256]; 8] = tables();
static mut BUFFER: [u8; 65536] = [0; 65536];

#[no_mangle]
pub extern "C" fn buffer() -> *mut u8 {
    addr_of_mut!(BUFFER).cast()
}

#[no_mangle]
pub extern "C" fn update(mut crc: u32, length: usize) -> u32 {
    // The single-threaded caller finishes writing before calling update.
    assert!(length <= 65536);
    let bytes = unsafe { core::slice::from_raw_parts(buffer(), length) };
    let mut blocks = bytes.chunks_exact(8);
    for block in &mut blocks {
        let value = crc ^ u32::from_le_bytes([block[0], block[1], block[2], block[3]]);
        let [a, b, c, d] = value.to_le_bytes();
        crc = TABLE[7][a as usize] ^ TABLE[6][b as usize]
            ^ TABLE[5][c as usize] ^ TABLE[4][d as usize]
            ^ TABLE[3][block[4] as usize] ^ TABLE[2][block[5] as usize]
            ^ TABLE[1][block[6] as usize] ^ TABLE[0][block[7] as usize];
    }
    for &byte in blocks.remainder() {
        crc = (crc >> 8) ^ TABLE[0][(crc as u8 ^ byte) as usize];
    }
    crc
}
