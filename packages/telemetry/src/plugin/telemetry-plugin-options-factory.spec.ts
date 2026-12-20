import { TelemetryPlugin } from './telemetry-plugin';
import { TelemetryPluginOptionsFactory } from './telemetry-plugin-options-factory';

describe('TelemetryPluginOptionsFactory', () => {
    it('should create the options with traces and metrics enabled by default', () => {
        expect(TelemetryPluginOptionsFactory.create()).toEqual({ plugin: TelemetryPlugin, traces: true, metrics: true });
    });

    it('should keep the given options', () => {
        const ignore = () => true;

        expect(TelemetryPluginOptionsFactory.create({ serviceName: 'orders', metrics: false, ignore })).toEqual({
            plugin: TelemetryPlugin,
            serviceName: 'orders',
            traces: true,
            metrics: false,
            ignore
        });
    });
});
