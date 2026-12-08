import type { FastifyReply, FastifyRequest } from "fastify";
import { isUniqueViolation } from "@mms/be-core/http/errors";
import { logger } from "@mms/be-core/logger";
import type { IamErrorCode } from "../shared/errors.js";
import { isIamError } from "../shared/errors.js";

const STATUS: Record<IamErrorCode, number> = {
  bad_request: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
};

/**
 * Single HTTP mapping for IAM failures. Logs unexpected errors server-side and
 * returns sanitized 409/500 responses instead of leaking raw DB error messages.
 */
export function sendIamError(
  reply: FastifyReply,
  error: unknown,
  request?: FastifyRequest,
): FastifyReply {
  if (isIamError(error)) {
    return reply.status(STATUS[error.code]).send({ type: error.code, message: error.message });
  }
  const domainErr = error as { statusCode?: number; type?: string; message?: string } | null;
  if (
    domainErr &&
    typeof domainErr.statusCode === "number" &&
    domainErr.statusCode >= 400 &&
    domainErr.statusCode < 500
  ) {
    return reply.status(domainErr.statusCode).send({
      type: domainErr.type ?? (domainErr.statusCode === 403 ? "forbidden" : "bad_request"),
      message: domainErr.message || "IAM operation failed",
    });
  }
  if (isUniqueViolation(error)) {
    return reply.status(409).send({
      type: "conflict",
      message: "A record with this unique identifier already exists",
    });
  }
  if (request?.log) {
    request.log.error({ err: error, requestId: request.id }, "Unhandled IAM error");
  } else {
    logger.error({ err: error }, "Unhandled IAM error");
  }
  return reply.status(500).send({
    type: "internal_error",
    message: "An unexpected error occurred",
  });
}
