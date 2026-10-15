import "reflect-metadata";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // setFacadeImage sends a data URL of up to 1.5 MB (demo limit), the default 100 kb JSON limit is too small for it
  app.useBodyParser("json", { limit: "2mb" });
  app.setGlobalPrefix("api");
  app.enableCors({ origin: (process.env.WEB_ORIGIN ?? "http://localhost:3000").split(",").map((o) => o.trim()), maxAge: 7200 });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(process.env.API_PORT ?? 4000);
}

void bootstrap();
