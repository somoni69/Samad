import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { GoogleAuthController } from "./google-auth.controller";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { PermissionsGuard } from "./permissions.guard";

/**
 * Kept for the buyer portal, whose JWTs are signed with a derived secret. Staff no longer use JWTs:
 * their authentication is the httpOnly cookie handled by JwtAuthGuard.
 */
export function jwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") throw new Error("JWT_SECRET is required in production");
  return "wedom-demo-only-change-me";
}

@Module({
  controllers: [AuthController, GoogleAuthController],
  // Order matters: the session cookie is resolved first, then the role matrix is applied to the route.
  providers: [AuthService, { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: PermissionsGuard }],
})
export class AuthModule {}
