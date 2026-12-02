const { ZodError } = require("zod");

class AppError extends Error {
  constructor(
    message,
    code,
    safeMessage = "Something went wrong while handling that request.",
    cause,
  ) {
    super(message, { cause });
    this.name = new.target.name;
    this.code = code;
    this.safeMessage = safeMessage;
  }
}

class UserFacingError extends AppError {
  constructor(message, code = "USER_ERROR") {
    super(message, code, message);
  }
}

class PermissionError extends UserFacingError {
  constructor(message = "You do not have permission to use this action.") {
    super(message, "PERMISSION_DENIED");
  }
}

class ValidationError extends AppError {
  constructor(message, cause) {
    super(message, "VALIDATION_FAILED", message, cause);
  }
}

class NotFoundError extends UserFacingError {
  constructor(message) {
    super(message, "NOT_FOUND");
  }
}

class DomainRuleError extends UserFacingError {
  constructor(message) {
    super(message, "DOMAIN_RULE");
  }
}

class InfrastructureError extends AppError {
  constructor(message, cause) {
    super(
      message,
      "INFRASTRUCTURE_FAILURE",
      "A required service is temporarily unavailable.",
      cause,
    );
  }
}

function toSafeError(error) {
  if (error instanceof AppError) return { code: error.code, message: error.safeMessage };
  if (error instanceof ZodError) {
    return { code: "VALIDATION_FAILED", message: "The provided input is invalid." };
  }
  const detail = error?.message ? `: ${error.message}` : "";
  return { code: "UNEXPECTED_ERROR", message: `❌ حدث خطأ غير متوقع${detail}` };
}

module.exports = {
  AppError,
  UserFacingError,
  PermissionError,
  ValidationError,
  NotFoundError,
  DomainRuleError,
  InfrastructureError,
  toSafeError,
};
