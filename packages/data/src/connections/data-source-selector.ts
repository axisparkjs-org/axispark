import { DataSource } from 'typeorm';

/**
 * Selects one of the configured data sources by name. The name can be left out only when there is a single data source.
 */
export class DataSourceSelector {
    /**
     * Creates a selector.
     * @param connections The configured data sources, by name.
     * @param option The kind of option that names the data source, used in the error message (`transaction`, `migration`).
     */
    constructor(
        private readonly connections: ReadonlyMap<string, DataSource>,
        private readonly option: string
    ) {}

    /**
     * Returns the name and the data source.
     * @param name The name of the data source, optional when there is a single one.
     */
    select(name?: string): [string, DataSource] {
        if (name === undefined) {
            if (this.connections.size !== 1) {
                throw new Error(
                    `The 'dataSource' ${this.option} option is required when ${this.connections.size} data sources are configured. Available data sources: ${this.available()}.`
                );
            }
            return [...this.connections.entries()][0];
        }

        const dataSource = this.connections.get(name);
        if (!dataSource) throw new Error(`Data source '${name}' not found. Available data sources: ${this.available()}.`);
        return [name, dataSource];
    }

    private available(): string {
        return [...this.connections.keys()].join(', ');
    }
}
