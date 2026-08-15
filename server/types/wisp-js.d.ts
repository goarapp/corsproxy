declare module "@mercuryworkshop/wisp-js" {
  export const server: {
    options: {
      port_whitelist?: Array<number | [number, number]>;
      allow_private_ips?: boolean;
      allow_loopback_ips?: boolean;
      [key: string]: any;
    };
    routeRequest(req: any, socket: any, head: any): void;
  };
}
