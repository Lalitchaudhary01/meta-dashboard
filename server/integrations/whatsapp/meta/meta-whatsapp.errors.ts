export type MetaErrorCategory =
  | "NOT_CONFIGURED"
  | "INVALID_CONFIGURATION"
  | "RATE_LIMITED"
  | "TRANSIENT"
  | "VALIDATION"
  | "AUTHENTICATION"
  | "PERMISSION"
  | "PROVIDER_ERROR";

export class MetaWhatsAppError extends Error {
  public readonly category: MetaErrorCategory;
  public readonly statusCode: number;
  public readonly metaCode?: number;
  public readonly metaSubcode?: number;
  public readonly fbTraceId?: string;
  public readonly retryable: boolean;

  constructor(params: {
    message: string;
    category: MetaErrorCategory;
    statusCode?: number;
    metaCode?: number;
    metaSubcode?: number;
    fbTraceId?: string;
    retryable?: boolean;
  }) {
    super(params.message);
    this.name = "MetaWhatsAppError";
    this.category = params.category;
    this.statusCode = params.statusCode ?? 500;
    this.metaCode = params.metaCode;
    this.metaSubcode = params.metaSubcode;
    this.fbTraceId = params.fbTraceId;
    this.retryable =
      params.retryable ??
      (params.category === "TRANSIENT" || params.category === "RATE_LIMITED");
  }

  public toSafeMetadata() {
    return {
      category: this.category,
      statusCode: this.statusCode,
      metaCode: this.metaCode,
      metaSubcode: this.metaSubcode,
      fbTraceId: this.fbTraceId,
      retryable: this.retryable,
      message: this.message,
    };
  }
}

const TRANSIENT_META_CODES = new Set([1, 2, 4, 17, 130429, 131016, 131048]);
const AUTH_META_CODES = new Set([190, 102]);
const PERMISSION_META_CODES = new Set([10, 200, 131030]);

export function classifyMetaHttpFailure(
  statusCode: number,
  body: Record<string, unknown>
): MetaWhatsAppError {
  const errObj = (body.error ?? {}) as {
    message?: string;
    code?: number;
    error_subcode?: number;
    fbtrace_id?: string;
  };
  const metaCode = typeof errObj.code === "number" ? errObj.code : undefined;
  const metaSubcode =
    typeof errObj.error_subcode === "number" ? errObj.error_subcode : undefined;
  const fbTraceId =
    typeof errObj.fbtrace_id === "string" ? errObj.fbtrace_id : undefined;
  const message =
    typeof errObj.message === "string" && errObj.message.trim()
      ? errObj.message
      : `Meta Graph API returned HTTP ${statusCode}.`;

  if (statusCode === 429 || metaCode === 4 || metaCode === 17 || metaCode === 130429) {
    return new MetaWhatsAppError({
      message,
      category: "RATE_LIMITED",
      statusCode,
      metaCode,
      metaSubcode,
      fbTraceId,
      retryable: true,
    });
  }

  if (statusCode === 401 || (metaCode !== undefined && AUTH_META_CODES.has(metaCode))) {
    return new MetaWhatsAppError({
      message,
      category: "AUTHENTICATION",
      statusCode,
      metaCode,
      metaSubcode,
      fbTraceId,
      retryable: false,
    });
  }

  if (
    statusCode === 403 ||
    (metaCode !== undefined && PERMISSION_META_CODES.has(metaCode))
  ) {
    return new MetaWhatsAppError({
      message,
      category: "PERMISSION",
      statusCode,
      metaCode,
      metaSubcode,
      fbTraceId,
      retryable: false,
    });
  }

  if (statusCode >= 500 || (metaCode !== undefined && TRANSIENT_META_CODES.has(metaCode))) {
    return new MetaWhatsAppError({
      message,
      category: "TRANSIENT",
      statusCode,
      metaCode,
      metaSubcode,
      fbTraceId,
      retryable: true,
    });
  }

  if (statusCode >= 400 && statusCode < 500) {
    return new MetaWhatsAppError({
      message,
      category: "VALIDATION",
      statusCode,
      metaCode,
      metaSubcode,
      fbTraceId,
      retryable: false,
    });
  }

  return new MetaWhatsAppError({
    message,
    category: "PROVIDER_ERROR",
    statusCode,
    metaCode,
    metaSubcode,
    fbTraceId,
    retryable: false,
  });
}
