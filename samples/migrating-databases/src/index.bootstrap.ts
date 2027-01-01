import { createApp } from './app';

// In production, 'verify' makes the startup fail when the pipeline did not run the migrations.
const app = createApp({ onStart: 'run' });

const bootstrap = async () => {
    try {
        await app.init();
        await app.run();
    } finally {
        await app.destroy();
    }
};

bootstrap().catch(() => {
    process.exit(1);
});
