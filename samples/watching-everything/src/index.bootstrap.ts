// The SDK is started before the application is imported, so the TelemetryPlugin finds the tracer and the meter providers.
import { sdk } from './instrumentation.bootstrap';
import { app } from './app';

const bootstrap = async () => {
    try {
        await app.init();
        await app.run();
    } finally {
        await app.destroy();
        await sdk.shutdown();
    }
};

bootstrap().catch(() => {
    process.exit(1);
});
