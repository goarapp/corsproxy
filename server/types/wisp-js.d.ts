declare module "wisp-js" {
  export const options: {
    port_whitelist?: number[][];
    allow_private_ips?: boolean;
    allow_loopback_ips?: boolean;
    [key: string]: any;
  };
  export function routeRequest(req: any, socket: any, head: any): void;
}
