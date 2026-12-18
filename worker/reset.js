// The public WebSocket protocol never accepts a reset. Only the Worker
// can call the board's reset method after checking the password.
export async function resetShuttles(request, env, shuttles) {
  const respond = (status) =>
    new Response(null, {
      status,
      headers: {
        "Access-Control-Allow-Origin": env.SITE_ORIGIN,
        "Cache-Control": "no-store",
      },
    });
  if (request.method !== "POST") return respond(405);
  if (!env.SHUTTLE_RESET_PASSWORD) return respond(503);
  const length = Number(request.headers.get("Content-Length"));
  if (!(length > 0 && length <= 4096)) return respond(400);

  const { success } = await env.RESET_LIMIT.limit({
    key: request.headers.get("CF-Connecting-IP") ?? "unknown",
  });
  if (!success) return respond(429);

  const expected = new TextEncoder().encode(env.SHUTTLE_RESET_PASSWORD);
  const password = await request.arrayBuffer();
  if (
    password.byteLength !== expected.byteLength ||
    !crypto.subtle.timingSafeEqual(password, expected)
  )
    return respond(401);

  const id = shuttles.idFromName("club");
  await shuttles.get(id, { locationHint: "weur" }).reset();
  return respond(204);
}
