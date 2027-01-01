import { DataSourceSelector } from './data-source-selector';

describe('DataSourceSelector', () => {
    const primary = {} as any;
    const reporting = {} as any;

    it('selects the only data source when no name is given', () => {
        expect(new DataSourceSelector(new Map([['PRIMARY', primary]]), 'migration').select()).toEqual(['PRIMARY', primary]);
    });

    it('selects a data source by name', () => {
        const selector = new DataSourceSelector(
            new Map([
                ['PRIMARY', primary],
                ['REPORTING', reporting]
            ]),
            'migration'
        );

        expect(selector.select('REPORTING')).toEqual(['REPORTING', reporting]);
    });

    it('requires the name when there is not exactly one data source', () => {
        const selector = new DataSourceSelector(
            new Map([
                ['PRIMARY', primary],
                ['REPORTING', reporting]
            ]),
            'migration'
        );

        expect(() => selector.select()).toThrow(
            "The 'dataSource' migration option is required when 2 data sources are configured. Available data sources: PRIMARY, REPORTING."
        );
        expect(() => new DataSourceSelector(new Map(), 'transaction').select()).toThrow(
            "The 'dataSource' transaction option is required when 0 data sources are configured."
        );
    });

    it('fails when the data source does not exist', () => {
        expect(() => new DataSourceSelector(new Map([['PRIMARY', primary]]), 'migration').select('OTHER')).toThrow(
            "Data source 'OTHER' not found. Available data sources: PRIMARY."
        );
    });
});
