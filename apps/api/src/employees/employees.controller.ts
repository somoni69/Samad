import { Body, Controller, Get, Post } from "@nestjs/common";
import { CreateEmployeeDto } from "./create-employee.dto";
import { EmployeesService } from "./employees.service";

@Controller("employees")
export class EmployeesController {
  constructor(private readonly service: EmployeesService) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Post()
  create(@Body() body: CreateEmployeeDto) {
    return this.service.create(body);
  }
}
