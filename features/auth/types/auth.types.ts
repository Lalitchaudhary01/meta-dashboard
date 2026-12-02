export interface RequestClientMeta {
  ipAddress: string;
  userAgent: string;
}

export interface AuthSessionResponse {
  organizationId: string;
  redirectTo?: string;
}

export interface ForgotPasswordResponse {
  submitted: boolean;
  message: string;
}

