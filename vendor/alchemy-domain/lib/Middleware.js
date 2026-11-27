/** Apply a list of middleware to an RPC, in order. @internal */
export const apply = (rpc, middleware) => middleware.reduce((current, service) => current.middleware(service), rpc);
//# sourceMappingURL=Middleware.js.map