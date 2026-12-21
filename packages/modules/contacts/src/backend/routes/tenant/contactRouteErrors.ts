import type { FastifyReply } from "fastify";
import type { Contact } from "@mms/contracts";
import { ConflictError, sendDatabaseError, sendForbidden } from "@mms/be-core/http/errors";
import { replyValidationError } from "@mms/be-core/http/routes";
import { ContactPermissionError, ContactUniqueFieldError } from "../../services/index.js";
import {
  describeContactUniqueViolation,
  type ParsedUniqueConstraintError,
} from "../../use-cases/contactDbErrors.js";

export type { ParsedUniqueConstraintError };

/**
 * Extracts fieldId, tabId, and message from a Postgres 23505 unique violation,
 * including one wrapped by Drizzle (`DrizzleQueryError.cause`).
 */
export function parsePostgresUniqueError(
  error: unknown,
  input?: Partial<Contact>,
): ParsedUniqueConstraintError | null {
  return describeContactUniqueViolation(error, input);
}

export function handleContactWriteError(
  reply: FastifyReply,
  error: unknown,
  fallbackMessage = "Failed to save contact record",
): ReturnType<FastifyReply["status"]> {
  if (error instanceof ContactPermissionError) {
    return sendForbidden(reply, error.message);
  }
  if (error instanceof ContactUniqueFieldError) {
    return replyValidationError(reply, error.message, { errors: error.errors });
  }
  const uniqueError = parsePostgresUniqueError(error);
  if (uniqueError) {
    return replyValidationError(reply, uniqueError.message, {
      errors: [uniqueError],
    });
  }
  // `ContactUniqueFieldError` extends ConflictError, so this must run after the
  // field-level branches or a unique conflict would lose its per-field errors.
  if (error instanceof ConflictError) {
    return reply.status(409).send({ type: "conflict", message: error.message });
  }

  return sendDatabaseError(reply, fallbackMessage, error);
}

export function formatContactWriteError(
  error: unknown,
  fallbackMessage: string,
  input?: Partial<Contact>,
) {
  if (error instanceof ContactPermissionError) {
    return {
      status: 403 as const,
      body: { type: "forbidden" as const, message: error.message },
    };
  }

  if (
    error instanceof ContactUniqueFieldError ||
    (error &&
      typeof error === "object" &&
      "errors" in error &&
      Array.isArray((error as { errors?: unknown[] }).errors))
  ) {
    const errWithErrors = error as { message: string; errors?: Record<string, unknown>[] };
    return {
      status: 400 as const,
      body: {
        type: "validation_error" as const,
        message: errWithErrors.message,
        errors: errWithErrors.errors,
      },
    };
  }

  const uniqueError = parsePostgresUniqueError(error, input);
  if (uniqueError) {
    return {
      status: 400 as const,
      body: {
        type: "validation_error" as const,
        message: uniqueError.message,
        errors: [uniqueError],
      },
    };
  }

  // `ContactUniqueFieldError` extends ConflictError, so this must run after the
  // field-level branches or a unique conflict would lose its per-field errors.
  if (error instanceof ConflictError) {
    return {
      status: 409 as const,
      body: { type: "conflict" as const, message: error.message },
    };
  }

  const errObj = error as {
    message?: string;
    statusCode?: number;
    errors?: Record<string, unknown>[];
  };
  const msg = errObj?.message || fallbackMessage;
  const isValidation =
    errObj?.statusCode === 400 || /unique|conflict|already exists|validation/i.test(msg);
  if (isValidation) {
    return {
      status: 400 as const,
      body: {
        type: "validation_error" as const,
        message: msg,
        ...(Array.isArray(errObj?.errors) ? { errors: errObj.errors } : {}),
      },
    };
  }

  return {
    status: 500 as const,
    body: { type: "database_error" as const, message: fallbackMessage },
  };
}
