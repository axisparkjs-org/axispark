/**
 * The peer of a gRPC call, as returned by `call.getPeer()`: `ipv4:1.2.3.4:5678`, `ipv6:[::1]:5678` or `unix:/path`.
 */
export class GrpcPeer {
    /**
     * @param value The peer of the call.
     */
    constructor(public readonly value: string) {}

    /**
     * The IP address of the peer, without its port.
     * @returns The address, or undefined when the peer has no IP address.
     */
    get address(): string | undefined {
        const separator = this.value.indexOf(':');
        if (separator < 0) return undefined;

        const scheme = this.value.slice(0, separator);
        const rest = this.value.slice(separator + 1);
        if (scheme === 'ipv4') {
            const port = rest.lastIndexOf(':');
            return port < 0 ? rest : rest.slice(0, port);
        }
        if (scheme === 'ipv6') {
            if (!rest.startsWith('[')) return rest;
            const end = rest.indexOf(']');
            return end < 0 ? undefined : rest.slice(1, end);
        }
        return undefined;
    }
}
