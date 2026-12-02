import { Controller, Get, Query } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { SearchService } from "./search.service";

/** Needs a live staff session only: the service hides every group the role may not view. */
@Controller("search")
export class SearchController {
  constructor(private readonly service: SearchService) {}

  @Get()
  search(@CurrentUser() user: AuthUser, @Query("q") q?: string) {
    return this.service.search(user, q ?? "");
  }
}
