import { Controller, Get, Query } from '@nestjs/common'
import { z } from 'zod'
import { parseInput } from '../common/parse-input.js'
import { HolidayService, type Holiday } from './holiday.service.js'

export const yearSchema = z.object({ year: z.coerce.number().int().min(2000).max(2300) })

@Controller('holidays')
export class HolidayController {
  constructor(private readonly holidayService: HolidayService) {}

  @Get()
  listYear(@Query() query: unknown): Promise<Holiday[]> {
    return this.holidayService.listYear(parseInput(yearSchema, query).year)
  }
}
