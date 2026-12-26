// A tiny, per-tab version of the Go database in the Wasm I/O workshop.
// The Rust guest sends a key one Unicode scalar at a time.
package main

type key [24]uint32

var current key
var visits = make(map[key]uint32)

//go:wasmexport letter
func letter(position, value uint32) {
	if position == 0 {
		current = key{}
	}
	if position < uint32(len(current)) {
		current[position] = value
	}
}

//go:wasmexport get
func get() uint32 {
	return visits[current]
}

//go:wasmexport put
func put(value uint32) uint32 {
	if visits[current] == 0 && len(visits) == 128 {
		return 0
	}
	visits[current] = value
	return value
}

//go:wasmexport clear
func reset() {
	current = key{}
	clear(visits)
}

func main() {}
