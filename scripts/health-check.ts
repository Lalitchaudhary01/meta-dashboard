async function main() {
  const baseUrl = (
    process.env.HEALTH_CHECK_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    "http://localhost:3000"
  ).replace(/\/+$/, "");

  const token = process.env.HEALTH_CHECK_TOKEN?.trim();
  const res = await fetch(`${baseUrl}/api/health`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  const body = await res.json();
  console.log(JSON.stringify({ httpStatus: res.status, ...body }, null, 2));
  if (!res.ok) {
    process.exit(1);
  }
}

void main().catch((err) => {
  console.error("health-check failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
