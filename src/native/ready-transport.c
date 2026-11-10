#define _GNU_SOURCE
#include <node_api.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <unistd.h>
#include <errno.h>
#include <stddef.h>
#include <string.h>

/* A mechanism, not a service-action permit. No environment lookup, fork, retry,
 * configurable payload, credentials impersonation or manager operations. */
static napi_value refuse(napi_env env, const char *code) {
  napi_throw_error(env, code, code);
  return NULL;
}
static napi_value send_ready(napi_env env, napi_callback_info info) {
  size_t argc = 2, length = 0;
  napi_value args[2];
  napi_valuetype type;
  if (napi_get_cb_info(env, info, &argc, args, NULL, NULL) != napi_ok || argc != 1 ||
      napi_typeof(env, args[0], &type) != napi_ok || type != napi_string ||
      napi_get_value_string_utf8(env, args[0], NULL, 0, &length) != napi_ok)
    return refuse(env, "READY_TARGET_INVALID");
  struct sockaddr_un target;
  memset(&target, 0, sizeof(target));
  char text[sizeof(target.sun_path) + 1];
  size_t copied = 0;
  if (length < 2 || length > sizeof(target.sun_path) ||
      napi_get_value_string_utf8(env, args[0], text, sizeof(text), &copied) != napi_ok ||
      copied != length || memchr(text, '\0', length) != NULL ||
      (text[0] != '/' && text[0] != '@') ||
      (text[0] == '/' && length >= sizeof(target.sun_path)))
    return refuse(env, "READY_TARGET_INVALID");
  for (size_t i = 0; i < length; i++)
    if ((unsigned char)text[i] < 32 || (unsigned char)text[i] == 127)
      return refuse(env, "READY_TARGET_INVALID");
  target.sun_family = AF_UNIX;
  memcpy(target.sun_path, text, length);
  if (text[0] == '@') target.sun_path[0] = '\0';
  const socklen_t size = (socklen_t)(offsetof(struct sockaddr_un, sun_path) + length + (text[0] == '/' ? 1 : 0));
  const int fd = socket(AF_UNIX, SOCK_DGRAM | SOCK_CLOEXEC | SOCK_NONBLOCK, 0);
  if (fd < 0) return refuse(env, "READY_SOCKET_UNAVAILABLE");
  const char payload[] = "READY=1";
  const ssize_t sent = sendto(fd, payload, sizeof(payload) - 1, MSG_NOSIGNAL,
                              (const struct sockaddr *)&target, size);
  const int saved = errno;
  /* close is attempted exactly once, including every failed send. */
  const int closed = close(fd);
  if (sent != (ssize_t)(sizeof(payload) - 1))
    return refuse(env, (saved == EAGAIN || saved == EWOULDBLOCK) ? "READY_WOULD_BLOCK" : "READY_SEND_UNVERIFIED");
  if (closed != 0) return refuse(env, "READY_CLOSE_UNVERIFIED");
  napi_value result;
  if (napi_get_boolean(env, true, &result) != napi_ok) return refuse(env, "READY_RESULT_UNVERIFIED");
  return result;
}
static napi_value initialize(napi_env env, napi_value exports) {
  napi_value fn;
  if (napi_create_function(env, "sendReady", NAPI_AUTO_LENGTH, send_ready, NULL, &fn) != napi_ok ||
      napi_set_named_property(env, exports, "sendReady", fn) != napi_ok)
    return refuse(env, "READY_LOAD_UNVERIFIED");
  return exports;
}
NAPI_MODULE(ready_transport, initialize)
