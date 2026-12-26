// One disposable interpreter per run. The only data crossing the Wasm
// boundary are the input source and a short string of moves or an error.
#include <mruby.h>
#include <mruby/compile.h>
#include <mruby/string.h>
#include <string.h>
#include <wasi/api.h>

// Keep libc's descriptor checks entirely inside Wasm. There is no host
// environment, including stdout, and a forced process exit stops the VM.
__wasi_errno_t __wrap___wasi_fd_close(__wasi_fd_t fd) { return __WASI_ERRNO_BADF; }
__wasi_errno_t __wrap___wasi_fd_fdstat_get(__wasi_fd_t fd, __wasi_fdstat_t *out) { return __WASI_ERRNO_BADF; }
__wasi_errno_t __wrap___wasi_fd_prestat_get(__wasi_fd_t fd, __wasi_prestat_t *out) { return __WASI_ERRNO_BADF; }
__wasi_errno_t __wrap___wasi_fd_prestat_dir_name(__wasi_fd_t fd, uint8_t *path, __wasi_size_t len) {
  return __WASI_ERRNO_BADF;
}
__wasi_errno_t __wrap___wasi_fd_seek(__wasi_fd_t fd, __wasi_filedelta_t pos, __wasi_whence_t mode, __wasi_filesize_t *out) {
  return __WASI_ERRNO_BADF;
}
__wasi_errno_t __wrap___wasi_fd_write(__wasi_fd_t fd, const __wasi_ciovec_t *iov, size_t len, __wasi_size_t *out) {
  return __WASI_ERRNO_BADF;
}
_Noreturn void __wrap___wasi_proc_exit(__wasi_exitcode_t code) { __builtin_trap(); }

static char source[8192];
static char output[512];

char *input(void) { return source; }
char *result(void) { return output; }

int run(unsigned size) {
  if (size > sizeof source) return -1;
  mrb_state *mrb = mrb_open();
  if (!mrb) return -1;
  mrb_ccontext *context = mrb_ccontext_new(mrb);
  context->capture_errors = TRUE;
  mrb_value value = mrb_load_nstring_cxt(mrb, source, size, context);
  int error = mrb->exc != NULL;
  if (error) {
    mrb_value exception = mrb_obj_value(mrb->exc);
    mrb->exc = NULL;
    value = mrb_inspect(mrb, exception);
  }
  if (!mrb_string_p(value)) return -1;
  size_t n = RSTRING_LEN(value);
  if (n >= sizeof output) n = sizeof output - 1;
  memcpy(output, RSTRING_PTR(value), n);
  output[n] = 0;
  mrb_ccontext_free(mrb, context);
  mrb_close(mrb);
  return error;
}
