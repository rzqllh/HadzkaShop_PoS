// Staff management stays behind owner-only application procedures.
export function allowsAuthRoute(method: string, segments: string[]) {
  const path = segments.join("/");
  if (method === "GET") {
    return path === "get-session" ||
      (segments.length === 2 && segments[0] === "reset-password" && /^[A-Za-z0-9_-]{1,256}$/.test(segments[1]));
  }
  return method === "POST" && ["sign-in/email", "sign-out", "request-password-reset", "reset-password"].includes(path);
}
