import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { UploadsService } from './uploads.service';
import { UploadsController } from './uploads.controller';
import { CsvParser } from './parsers/csv.parser';
import { XlsxParser } from './parsers/xlsx.parser';
import { ParserRegistry } from './parsers/parser.registry';
import { QUEUES } from '../jobs/queues';

@Module({
  imports: [BullModule.registerQueue({ name: QUEUES.UPLOAD_PROCESSING })],
  controllers: [UploadsController],
  providers: [UploadsService, CsvParser, XlsxParser, ParserRegistry],
  exports: [UploadsService],
})
export class UploadsModule {}
