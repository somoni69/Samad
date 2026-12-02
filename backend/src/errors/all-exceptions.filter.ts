import { ArgumentsHost, Catch, HttpException, HttpStatus, Logger, type ExceptionFilter } from "@nestjs/common";
import type { Request, Response } from "express";
import type { AuthUser } from "../auth/auth-user";
import { recordError } from "./error-reports";

/**
 * Refusals the code raised on purpose (400, 401, 403, 404, 409, 429) pass through unchanged: they are answers, not
 * failures. Everything else is a bug or a broken dependency: it is stored for Samad's staff, logged, and the client
 * gets a plain sentence with a reference number instead of a database or stack message.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly log = new Logger("Failure");

  async catch(exception: unknown, host: ArgumentsHost): Promise<void> {
    const http = host.switchToHttp();
    const request = http.getRequest<Request & { user?: AuthUser }>();
    const response = http.getResponse<Response>();

    if (exception instanceof HttpException && exception.getStatus() < 500) {
      const body = exception.getResponse();
      response.status(exception.getStatus()).json(typeof body === "string" ? { statusCode: exception.getStatus(), message: body } : body);
      return;
    }

    const error = exception instanceof Error ? exception : new Error(String(exception));
    // The matched route (/contracts/:id), not the address with a real id in it: one failure, one row.
    const route = (request.route as { path?: string } | undefined)?.path ?? request.path;
    const reference = await recordError({
      source: "api",
      message: `${error.name}: ${error.message}`,
      stack: error.stack,
      path: `${request.method} ${route}`,
      tenantId: request.user?.tenantId,
      userEmail: request.user?.email,
      userAgent: request.headers["user-agent"],
    });
    this.log.error(`${request.method} ${route}${reference ? ` [${reference}]` : ""}: ${error.message}`, error.stack);

    if (response.headersSent) return;
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    response.status(status).json({
      statusCode: status,
      message: `Ошибка на сервере. Мы уже знаем о ней${reference ? `, номер ${reference}` : ""}. Повторите действие позже.`,
      reference,
    });
  }
}
