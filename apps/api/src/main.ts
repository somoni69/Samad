import "reflect-metadata";
import { Logger, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { NextFunction, Request, Response } from "express";
import { prisma } from "@wedom/db";
import { AppModule } from "./app.module";
import { TextLimitPipe } from "./common/body-limits";

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * `TRUST_PROXY` says how many reverse proxies stand in front of the API (`1` for one nginx / Caddy), or lists their
 * addresses. Without it behind a proxy every visitor has the proxy's address, so the per-address limits on sign-in
 * and registration count the whole world as one client. Never set it when the API is reachable directly:
 * a client could then forge its address through X-Forwarded-For.
 */
function trustProxySetting(): number | string | undefined {
  const raw = process.env.TRUST_PROXY?.trim();
  if (!raw) return undefined;
  return /^\d+$/.test(raw) ? Number(raw) : raw;
}

/**
 * Settings that are fine on a developer's machine and dangerous on a public server. Said aloud at start-up; in
 * production a short secret stops the start: it signs the admin cookie, buyer tokens and one-time codes, and a
 * server that started anyway would stay that way for years.
 */
function warnAboutSetup(log: Logger): void {
  const secret = process.env.JWT_SECRET ?? "";
  if (process.env.NODE_ENV === "production" && secret.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 random characters in production. Make one with: openssl rand -base64 48");
  }
  if (process.env.NODE_ENV !== "production") {
    log.warn("NODE_ENV is not \"production\": the session cookie is sent without Secure, HSTS is off and one-time codes may be echoed. Set NODE_ENV=production on a public server.");
  }
  if (secret.length < 32) {
    log.warn("JWT_SECRET is shorter than 32 characters. It signs buyer-cabinet tokens and one-time codes: use a long random value.");
  }
  if (process.env.NODE_ENV === "production" && !trustProxySetting()) {
    log.warn("TRUST_PROXY is not set. Behind a reverse proxy the sign-in limits will see one address for everybody.");
  }
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // The browser resizes facades before upload; the data URL is capped at 3 MB, so the default 100 kb limit is too small.
  app.useBodyParser("json", { limit: "5mb" });
  app.setGlobalPrefix("api");
  // The framework name helps nobody but a scanner.
  app.disable("x-powered-by");
  const trustProxy = trustProxySetting();
  if (trustProxy !== undefined) app.set("trust proxy", trustProxy);
  warnAboutSetup(new Logger("Setup"));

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
    // The API answers with JSON and files, never with a page: nothing it returns may run scripts or be framed.
    // Stored files are left out: a scan opens in the browser's own PDF viewer, which a strict policy can break.
    if (!request.path.startsWith("/api/files/")) {
      response.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    }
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

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }), new TextLimitPipe());
  await warnAboutDemo(new Logger("Setup"));
  await app.listen(process.env.API_PORT ?? 4000);
}

/** The seeded demo company has a published password: on a public server it is an open door into its data. */
async function warnAboutDemo(log: Logger): Promise<void> {
  if (process.env.NODE_ENV !== "production") return;
  try {
    const demo = await prisma.user.count({ where: { OR: [{ tenantId: "ten-demo" }, { email: { endsWith: "@samad.demo" } }] } });
    if (demo > 0) {
      log.error(`The demo company is in this database (${demo} accounts). Its password is public: sign-in with it is refused here, but remove the company from a production server.`);
    }
  } catch {
    // The health endpoint reports a database that is down; this check must not stop the start.
  }
}

void bootstrap();
