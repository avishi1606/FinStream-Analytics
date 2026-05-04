import { Module } from '@nestjs/common';
import { DataDictionaryService } from './data-dictionary.service';
import { DataDictionaryController } from './data-dictionary.controller';

@Module({
  controllers: [DataDictionaryController],
  providers: [DataDictionaryService],
  exports: [DataDictionaryService],
})
export class DataDictionaryModule {}
