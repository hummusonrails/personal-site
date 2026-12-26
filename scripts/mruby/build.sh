#!/bin/sh
# Supply absolute paths to the extracted mruby and WASI SDK release directories.
set -eu
: "${MRUBY_ROOT:?Set MRUBY_ROOT to the source of mruby 4.1.1}"
: "${WASI_SDK_PATH:?Set WASI_SDK_PATH to WASI SDK 35}"
cd "$(dirname "$0")/../.."
export MRUBY_CONFIG="$PWD/scripts/mruby/config.rb"
(cd "$MRUBY_ROOT" && rake -j2)
target="$MRUBY_ROOT/build/microphone"
out=public/wasm/microphone.wasm
"$WASI_SDK_PATH/bin/clang" --target=wasm32-wasip1 -Oz -DMRB_NO_STDIO \
  -mllvm -wasm-enable-sjlj -mllvm -wasm-use-legacy-eh=false -mexec-model=reactor \
  -I"$MRUBY_ROOT/include" -I"$target/include" scripts/mruby/runner.c \
  "$target/lib/libmruby.a" -lsetjmp -Wl,--strip-all,--max-memory=16777216,-z,stack-size=1048576 \
  -Wl,--wrap=__wasi_fd_close,--wrap=__wasi_fd_fdstat_get,--wrap=__wasi_fd_prestat_get \
  -Wl,--wrap=__wasi_fd_prestat_dir_name,--wrap=__wasi_fd_seek,--wrap=__wasi_fd_write,--wrap=__wasi_proc_exit \
  -Wl,--export=run,--export=input,--export=result -o "$out"
chmod 644 "$out"
cp "$MRUBY_ROOT/LICENSE" public/licenses/mruby.txt
cp "$MRUBY_ROOT/mrbgems/mruby-compiler/lib/prism/LICENSE.md" public/licenses/prism.txt
