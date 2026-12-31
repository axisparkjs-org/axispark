import { Metadata } from '@grpc/grpc-js';
import { EventEmitter } from 'node:events';

/** A fake call of `@grpc/grpc-js` for the unit tests. */
export class FakeCall extends EventEmitter {
    public cancelled = false;
    public metadata = new Metadata();
    public request: unknown = { id: '1' };
    public written: unknown[] = [];
    public writeResults: boolean[] = [];
    public sendMetadata = jest.fn();
    public end = jest.fn();

    constructor(public peer = 'ipv4:10.0.0.1:5000') {
        super();
    }

    getPeer() {
        return this.peer;
    }

    write(value: unknown): boolean {
        this.written.push(value);
        return this.writeResults.shift() ?? true;
    }

    cancel() {
        this.cancelled = true;
        this.emit('cancelled', 'cancelled');
    }
}
