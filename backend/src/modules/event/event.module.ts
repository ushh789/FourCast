import { forwardRef, Module } from '@nestjs/common';
import { EventService } from './event.service';
import { EventController } from './event.controller';
import { EventRepository } from './event.repository';
import { EventRecommendationService } from './recommendation/event-recommendation.service';
import { AttendanceModule } from '../attendance/attendance.module';
import { CategoryModule } from '../category/category.module';
import { CategorySimilarityStrategy } from './recommendation/strategies/category-similarity.strategy';
import { LocationSimilarityStrategy } from './recommendation/strategies/location-similarity.strategy';
import { BannerController } from './banner.controller';
import { BannerService } from './banner.service';
import { TimeSimilarityStrategy } from './recommendation/strategies/time-similarity.strategy';

@Module({
  imports: [forwardRef(() => AttendanceModule), CategoryModule],
  controllers: [EventController, BannerController],
  providers: [
    EventService,
    BannerService,
    EventRepository,
    EventRecommendationService,
    CategorySimilarityStrategy,
    LocationSimilarityStrategy,
    TimeSimilarityStrategy,
  ],
  exports: [EventService],
})
export class EventModule {}
