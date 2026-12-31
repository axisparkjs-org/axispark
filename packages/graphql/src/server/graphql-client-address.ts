import type { TrustProxyOption } from '@axisparkjs/http';
import proxyaddr from 'proxy-addr';

type TrustFunction = (address: string, index: number) => boolean;

/**
 * Resolves the address of the clients of the GraphQL plugin from the address of their socket and the `X-Forwarded-For` header, with the
 * same rules as the `trustProxy` option of the HTTP plugin.
 */
export class GraphQLClientAddress {
    private readonly trust?: TrustFunction;

    /**
     * @param option The trusted proxies. `false` or `undefined` trusts no proxy.
     */
    constructor(option: TrustProxyOption | undefined) {
        if (option === undefined || option === false) return;
        if (option === true) this.trust = () => true;
        else if (typeof option === 'number') this.trust = (_address, index) => index < option;
        else this.trust = proxyaddr.compile(typeof option === 'string' ? option.split(',').map((value) => value.trim()) : option);
    }

    /**
     * Resolves the address of a client.
     * @param address The address of the socket.
     * @param headers The headers of the request.
     * @returns The address of the client.
     */
    public resolve(address: string | undefined, headers: Readonly<Record<string, string | string[] | undefined>>): string | undefined {
        if (!address || !this.trust) return address;
        return proxyaddr({ headers, socket: { remoteAddress: address } } as unknown as Parameters<typeof proxyaddr>[0], this.trust);
    }
}
