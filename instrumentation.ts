import type { Instrumentation } from 'next';
import { errorKind, log } from './lib/log';

/** Errors outside the API wrapper: pages rendered on the server. */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  log('error', { event: 'page', method: request.method, route: context.routePath, type: context.routeType, kind: errorKind(error), digest: (error as { digest?: string }).digest });
};
