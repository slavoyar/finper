import { Controller, Get, Query } from '@nestjs/common';

import { BondService } from './bond.service';

@Controller('bonds')
export class BondController {
  constructor(private bondService: BondService) {}

  @Get()
  public listBonds(@Query() query: Record<string, unknown>) {
    return this.bondService.listBonds(query);
  }
}
