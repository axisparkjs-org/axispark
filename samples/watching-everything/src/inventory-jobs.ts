import { Logger } from '@axisparkjs/logger';
import { Interval, Scheduler } from '@axisparkjs/schedule';

@Scheduler()
export class InventoryJobs {
    constructor(private readonly logger: Logger) {}

    /**
     * Each occurrence starts a new trace, named `job syncInventory`. It is exclusive, so with several instances only one runs each
     * occurrence, and the others count it with `outcome="skipped"` and `axispark.job.skip_reason="locked"`.
     */
    @Interval({ value: 1_000, name: 'syncInventory', exclusive: true })
    async syncInventory() {
        await this.logger.info('Inventory synchronized');
    }
}
