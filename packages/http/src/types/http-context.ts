import { HttpRequest } from './http-request';
import { HttpResponse } from './http-response';
import { HttpSession } from './http-session';
import { VersionDefinition } from '../version/version-definition';
import { HostDefinition } from '../host/host-definition';
import { ExecutionContext } from '@axisparkjs/engine';
import type { RouteDefinition } from '../routes/route-definition';

/**
 * Represents the context of an HTTP request, including request, response, session, host, and version information. Extends the ExecutionContext from the engine module.
 */
export interface HttpContext extends ExecutionContext {
    request: HttpRequest;
    response: HttpResponse;
    session: HttpSession | undefined;
    host: HostDefinition | undefined;
    version: VersionDefinition | undefined;
    /**
     * The route chosen by the host and version matching. Its `path` is the template of the route, such as `/api/v1/products/:id`, with the
     * base path, the path of the controller and the version, and its `httpMethod` is the method of the route.
     */
    route: RouteDefinition;
}
