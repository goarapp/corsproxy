declare module "@mercuryworkshop/wisp-js" {
  export const server: {
    options: {
      hostname_blacklist?: RegExp[] | null;
      hostname_whitelist?: RegExp[] | null;
      port_blacklist?: Array<number | [number, number]> | null;
      port_whitelist?: Array<number | [number, number]> | null;
      allow_direct_ip?: boolean;
      allow_private_ips?: boolean;
      allow_loopback_ips?: boolean;
      allow_tcp_streams?: boolean;
      allow_udp_streams?: boolean;
      stream_limit_per_host?: number;
      stream_limit_total?: number;
      dns_ttl?: number;
      dns_method?: "lookup" | "resolve" | ((hostname: string) => Promise<string[]>);
      dns_servers?: string[] | null;
      dns_result_order?: "ipv4first" | "ipv6first" | "verbatim";
      parse_real_ip?: boolean;
      parse_real_ip_from?: string[];
      wisp_version?: 1 | 2;
      wisp_motd?: string | null;
      [key: string]: any;
    };
    routeRequest(req: any, socket: any, head: any, connOptions?: Record<string, unknown>): void;
    ServerConnection: new (...args: any[]) => any;
    ServerStream: new (...args: any[]) => any;
    parse_real_ip(headers: Record<string, string | undefined>, clientIp: string): string;
  };
}
