import { Injectable } from '@axisparkjs/di';
import type { RouteDefinition } from '../routes/route-definition';
import { HostDefinition } from './host-definition';

/** Selects routes whose host patterns match the current HTTP request, with the host patterns compiled when the routes are registered. */
@Injectable()
export class HostMatcher {
    /**
     * Returns the routes with the most specific pattern that matches the host, or the first route when none matches. Each route is scored
     * only with its patterns that match the host of the request.
     */
    match(routes: readonly RouteDefinition[], hostDefinition: HostDefinition): RouteDefinition[] {
        const hostLabels = hostDefinition.hostLabels;
        let highestSpecificity = -1;
        let selected: RouteDefinition[] = [];
        for (const route of routes) {
            const specificity = this.specificityOf(route, hostLabels);
            if (specificity < 0 || specificity < highestSpecificity) continue;

            if (specificity > highestSpecificity) selected = [];
            highestSpecificity = specificity;
            selected.push(route);
        }
        return selected.length > 0 ? selected : [routes[0]];
    }

    /* The highest specificity of the patterns of the route that match the host, or -1 when none matches. */
    private specificityOf(route: RouteDefinition, hostLabels: string[] | undefined): number {
        let specificity = -1;
        for (const pattern of route.hostPatterns) {
            if (pattern.specificity > specificity && pattern.matches(hostLabels)) specificity = pattern.specificity;
        }
        return specificity;
    }
}
