export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "RATE_LIMITED"
  | "BUDGET_EXCEEDED"
  | "UPLOAD_REJECTED"
  | "AI_UNAVAILABLE"
  | "INTERNAL";

export interface ErrorEnvelope {
  error: {
    code: ErrorCode;
    message: string;
    details?: unknown[];
    requestId: string;
  };
}

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly status: number;
  public readonly details?: unknown[];

  constructor(code: ErrorCode, message: string, status: number = 400, details?: unknown[]) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }

  static validation(message: string, details?: unknown[]): AppError {
    return new AppError("VALIDATION_ERROR", message, 400, details);
  }

  static unauthenticated(message: string = "Authentication required"): AppError {
    return new AppError("UNAUTHENTICATED", message, 401);
  }

  static forbidden(message: string = "Access denied"): AppError {
    return new AppError("FORBIDDEN", message, 403);
  }

  static notFound(message: string = "Resource not found"): AppError {
    return new AppError("NOT_FOUND", message, 404);
  }

  static rateLimited(message: string = "Too many requests"): AppError {
    return new AppError("RATE_LIMITED", message, 429);
  }

  static budgetExceeded(message: string = "Daily AI token budget exceeded"): AppError {
    return new AppError("BUDGET_EXCEEDED", message, 429);
  }

  static uploadRejected(message: string): AppError {
    return new AppError("UPLOAD_REJECTED", message, 400);
  }

  static aiUnavailable(message: string = "AI assistant service is currently unavailable"): AppError {
    return new AppError("AI_UNAVAILABLE", message, 503);
  }

  static internal(message: string = "An internal server error occurred"): AppError {
    return new AppError("INTERNAL", message, 500);
  }
}
