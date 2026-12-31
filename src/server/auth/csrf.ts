import "server-only";

export function hasSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) {
    return false;
  }

  try {
    const originUrl = new URL(origin);
    const requestUrl = new URL(request.url);
    const requestHost = request.headers.get("host");

    return (
      requestHost !== null &&
      originUrl.host === requestHost.toLowerCase() &&
      originUrl.protocol === requestUrl.protocol
    );
  } catch {
    return false;
  }
}
