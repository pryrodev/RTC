export function createDatabaseUrl({
  provider,
  host,
  port,
  name,
  user,
  password,
}: {
  provider: "postgresql" | "mysql";
  host: string;
  port: number;
  name: string;
  user: string;
  password: string;
}) {
  if (!host || !name || !user || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("DB_HOST, DB_NAME, DB_USER, and a valid DB_PORT are required.");
  }

  const safeHost = host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
  const credentials = `${encodeURIComponent(user)}:${encodeURIComponent(password)}`;
  const protocol = provider === "mysql" ? "mysql" : "postgresql";
  const query = new URLSearchParams();
  if (provider === "postgresql") {
    query.set("schema", "public");
    if (!new Set(["localhost", "127.0.0.1", "::1"]).has(host.replace(/^\[|\]$/g, "").toLowerCase())) {
      query.set("sslmode", "verify-full");
    }
  }
  const suffix = query.size ? `?${query.toString()}` : "";
  return `${protocol}://${credentials}@${safeHost}:${port}/${encodeURIComponent(name)}${suffix}`;
}
