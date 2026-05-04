import { Module } from '@nestjs/common';
import { AnalysisLabService } from './analysis-lab.service';
import { AnalysisLabController } from './analysis-lab.controller';

@Module({
  controllers: [AnalysisLabController],
  providers: [AnalysisLabService],
  exports: [AnalysisLabService],
})
export class AnalysisLabModule {}
