import "reflect-metadata";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { NextFunction, Request, Response } from "express";
import { AppModule } from "./app.module";

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // The browser resizes facades before upload; the data URL is capped at 3 MB, so the default 100 kb limit is too small.
  app.useBodyParser("json", { limit: "5mb" });
  app.setGlobalPrefix("api");

  const webOrigins = (process.env.WEB_ORIGIN ?? "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  // Security headers and the CSRF gate run before CORS so even preflight replies carry the headers.
  app.use((request: Request, response: Response, next: NextFunction) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("X-Frame-Options", "DENY");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    if (process.env.NODE_ENV === "production") {
      response.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
    }

    // Cheap CSRF gate: safe methods and non-browser clients (no Origin) pass; foreign browser origins do not.
    const origin = request.headers.origin;
    if (UNSAFE_METHODS.has(request.method.toUpperCase()) && origin && !webOrigins.includes(origin)) {
      response.status(403).json({
        statusCode: 403,
        error: "Forbidden",
        message: "Запрос с чужого сайта отклонён",
      });
      return;
    }
    next();
  });

  // The staff session is a cookie, so cross-origin browser requests must be allowed to send credentials.
  app.enableCors({ origin: webOrigins, credentials: true, maxAge: 7200 });

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(process.env.API_PORT ?? 4000);
}

void bootstrap();
