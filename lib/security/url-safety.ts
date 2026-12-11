const DANGEROUS_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata",
  "metadata.google.internal",
  "metadata.aws.internal",
]);

function stripIpv6Brackets(hostname: string): string {
  if (hostname.startsWith("[") && hostname.endsWith("]")) {
    return hostname.slice(1, -1);
  }
  return hostname;
}

function parseDottedIpv4(host: string): [number, number, number, number] | null {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return null;
  }
  const parts = host.split(".").map(Number);
  if (parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return null;
  }
  return [parts[0], parts[1], parts[2], parts[3]];
}

function isPrivateOrReservedIpv4Octets(
  octets: [number, number, number, number]
): boolean {
  const [a, b] = octets;
  if (a === 0) return true; // 0.0.0.0/8 ("this network")
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (Loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (Link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 0 && octets[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmark testing
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

/**
 * Checks whether a URL hostname targets loopback, link-local, cloud metadata,
 * RFC1918 private networks, internal suffixes, or obfuscated numeric IPs.
 */
export function isPrivateOrReservedHost(rawHostname: string): boolean {
  const host = stripIpv6Brackets(rawHostname.trim().toLowerCase()).replace(/\.$/, "");
  if (!host) return true;

  if (
    DANGEROUS_HOSTNAMES.has(host) ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localdomain")
  ) {
    return true;
  }

  // Reject single-label hostnames (e.g., internal Docker/K8s service names like "redis")
  if (!host.includes(".") && !host.includes(":")) {
    return true;
  }

  // Reject pure integer, hex, or octal IP obfuscation forms (e.g., 2130706433 or 0x7f000001)
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host) || /^0[0-7]+\./.test(host)) {
    return true;
  }

  const ipv4 = parseDottedIpv4(host);
  if (ipv4) {
    return isPrivateOrReservedIpv4Octets(ipv4);
  }

  // IPv6 private/loopback/link-local/unspecified/mapped-IPv4 checks
  if (host.includes(":")) {
    if (host === "::" || host === "::1" || /^0+(:0+)*:0*1?$/.test(host)) {
      return true;
    }
    const lower = host.toLowerCase();
    // IPv4-mapped IPv6 addresses e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1
    if (lower.startsWith("::ffff:")) {
      const mapped = lower.slice("::ffff:".length);
      const mappedV4 = parseDottedIpv4(mapped);
      if (mappedV4) {
        return isPrivateOrReservedIpv4Octets(mappedV4);
      }
      return true;
    }
    // Unique local (fc00::/7), link-local (fe80::/10)
    if (
      lower.startsWith("fc") ||
      lower.startsWith("fd") ||
      lower.startsWith("fe8") ||
      lower.startsWith("fe9") ||
      lower.startsWith("fea") ||
      lower.startsWith("feb")
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Validates that an outbound URL uses strictly public HTTPS and does not contain
 * embedded credentials or private/loopback/metadata targets (SSRF protection).
 */
export function isSafePublicHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    if (isPrivateOrReservedHost(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

export function assertSafePublicHttpsUrl(
  rawUrl: string,
  label = "URL"
): string {
  const trimmed = rawUrl.trim();
  if (!isSafePublicHttpsUrl(trimmed)) {
    throw new Error(
      `${label} must be a public HTTPS URL and cannot point to localhost, private IP ranges, or cloud metadata endpoints.`
    );
  }
  return trimmed;
}

/**
 * Prevents Open Redirect vulnerabilities on checkout/post-auth redirects by allowing
 * only app-relative paths or URLs matching the configured public application origin.
 */
export function resolveSafeSameOriginRedirectUrl(
  candidateUrl: string | undefined,
  appUrl: string,
  fallbackPath: string
): string {
  const base = appUrl.trim().replace(/\/+$/, "");
  const fallback = `${base}${fallbackPath.startsWith("/") ? fallbackPath : `/${fallbackPath}`}`;

  if (!candidateUrl || !candidateUrl.trim()) {
    return fallback;
  }

  const trimmed = candidateUrl.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.startsWith("/\\")) {
    return `${base}${trimmed}`;
  }

  try {
    const parsedCandidate = new URL(trimmed);
    const parsedApp = new URL(base);
    if (
      (parsedCandidate.protocol === "https:" ||
        parsedCandidate.protocol === "http:") &&
      parsedCandidate.origin === parsedApp.origin
    ) {
      return parsedCandidate.toString();
    }
  } catch {
    // Fall through to explicit rejection
  }

  throw new Error(
    "Redirect URL must match the application origin (external open redirects are not allowed)."
  );
}

const SAFE_RASTER_DATA_URL_REGEX =
  /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/i;
const MAX_LOGO_DATA_URL_CHARS = 700_000; // ~512 KB decoded binary

/**
 * Validates organization branding logo URLs / uploaded data URIs,
 * rejecting XSS vectors (data:image/svg+xml, javascript:, html) and oversized blobs.
 */
export function isSafeLogoDataUrlOrHttps(
  value: string | null | undefined
): boolean {
  if (!value || !value.trim()) return true;
  const trimmed = value.trim();
  if (trimmed.startsWith("data:")) {
    return (
      trimmed.length <= MAX_LOGO_DATA_URL_CHARS &&
      SAFE_RASTER_DATA_URL_REGEX.test(trimmed)
    );
  }
  return isSafePublicHttpsUrl(trimmed);
}

const BLOCKED_MEDIA_EXTENSIONS = new Set([
  ".html",
  ".htm",
  ".svg",
  ".svgz",
  ".js",
  ".mjs",
  ".cjs",
  ".jsx",
  ".ts",
  ".tsx",
  ".php",
  ".sh",
  ".bash",
  ".zsh",
  ".bat",
  ".cmd",
  ".ps1",
  ".vbs",
  ".exe",
  ".dll",
  ".msi",
  ".app",
  ".dmg",
  ".jar",
]);

const ALLOWED_MEDIA_MIME_PREFIXES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/3gpp",
  "audio/aac",
  "audio/mp4",
  "audio/mpeg",
  "audio/amr",
  "audio/ogg",
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.ms-",
  "application/vnd.openxmlformats-officedocument.",
] as const;

export function validateWhatsAppMediaAttachment(params: {
  fileName: string;
  mimeType: string;
  mediaUrl?: string;
}): { valid: boolean; reason?: string } {
  const fileLower = params.fileName.trim().toLowerCase();
  const dotIdx = fileLower.lastIndexOf(".");
  if (dotIdx !== -1) {
    const ext = fileLower.slice(dotIdx);
    if (BLOCKED_MEDIA_EXTENSIONS.has(ext)) {
      return {
        valid: false,
        reason: `File extension "${ext}" is blocked for security reasons.`,
      };
    }
  }

  const mimeLower = params.mimeType.trim().toLowerCase().split(";")[0]?.trim() ?? "";
  if (
    mimeLower.includes("svg") ||
    mimeLower.includes("html") ||
    mimeLower.includes("javascript") ||
    mimeLower.includes("ecmascript")
  ) {
    return {
      valid: false,
      reason: `MIME type "${mimeLower}" is blocked for security reasons.`,
    };
  }

  const mimeAllowed = ALLOWED_MEDIA_MIME_PREFIXES.some((prefix) =>
    prefix.endsWith(".") || prefix.endsWith("-")
      ? mimeLower.startsWith(prefix)
      : mimeLower === prefix
  );
  if (!mimeAllowed) {
    return {
      valid: false,
      reason: `Unsupported media MIME type "${mimeLower}" for WhatsApp Cloud API.`,
    };
  }

  if (params.mediaUrl && !isSafePublicHttpsUrl(params.mediaUrl)) {
    return {
      valid: false,
      reason:
        "Media URL must be a valid public HTTPS URL and cannot target local or private network addresses.",
    };
  }

  return { valid: true };
}
