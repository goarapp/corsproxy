# Direct Raw TCP Relay Deployment

## Purpose

corsproxy supports two authenticated TCP transports. **Wisp** carries TCP over the existing secure WebSocket endpoint, while the **direct raw TCP relay** accepts a native TCP socket on a configurable external port. Both transports use the same `cpx_` API keys and write lifecycle metadata plus directional byte-stream archives to the project's database and configured MEGA S3 bucket.

## Direct TCP Handshake

Immediately after the client connects, it must send one UTF-8 JSON line terminated by `\n`:

```json
{"version":1,"apiKey":"cpx_YOUR_API_KEY","host":"example.com","port":443}
```

The relay validates the API key and destination before replying with an acknowledgement line:

```json
{"ok":true,"connectionId":"tcp_...","target":"example.com:443"}
```

After the acknowledgement, the socket becomes a raw, bidirectional TCP stream. The relay rejects invalid handshakes, inactive keys, invalid ports, and private/reserved destinations unless explicitly enabled for a controlled development environment.

## Required Runtime Configuration

| Variable | Default | Purpose |
|---|---:|---|
| `RAW_TCP_ENABLED` | `false` | Enables the direct native TCP listener. |
| `RAW_TCP_PORT` | `1080` | Listening port for the direct TCP relay. |
| `RAW_TCP_ALLOW_PRIVATE_TARGETS` | `false` | Allows private or loopback targets only for controlled development. |
| `WISP_ALLOW_PRIVATE_TARGETS` | `false` | Applies the same private-target policy to TCP-over-Wisp. |

## Hosting Boundary

The HTTPS deployment exposes the HTTP API and `/wisp/` WebSocket endpoint. A **direct** TCP listener needs an environment that can expose the configured TCP port publicly; this must be configured on a TCP-capable host before clients can connect to `tcp://your-host:1080`.

## User-Owned Archives

On connection close, corsproxy stores these objects under `transport-logs/YYYY-MM-DD/{connectionId}/` in the configured MEGA S3 bucket:

| Object | Contents |
|---|---|
| `connection.json` | Authentication, destination, timing, status, errors, byte counts, and archive references. |
| `client-to-target.bin` | Exact bytes sent from client to destination after the handshake. |
| `target-to-client.bin` | Exact bytes returned from destination to client. |

## Wisp Archive Notes

Wisp connections are multiplexed: one authenticated WebSocket can request multiple TCP or UDP destinations. corsproxy records the complete destination list in the Wisp connection metadata, including stream ID, protocol, host, port, remote address when the upstream socket connects, lifecycle timestamps, and connection errors. The first requested destination is duplicated into the indexed `transport_connections` fields for query efficiency.

Wisp directional `.bin` objects contain the **exact WebSocket wire stream**, including Wisp and WebSocket framing. They are therefore protocol-level records of what crossed the client/server socket. Direct TCP `.bin` objects, by contrast, contain the post-handshake raw application stream. This distinction is intentional and documented so consumers do not misinterpret framed Wisp captures as bare upstream payload.


## Tailscale Private Network Integration

To expose corsproxy's direct raw TCP relay securely across private machines without opening public firewall ports, you can host the stack on a node connected to your Tailscale tailnet:

1. **Install Tailscale**:
   ```bash
   curl -fsSL https://tailscale.com/install.sh | sh
   ```

2. **Authenticate the Node**:
   ```bash
   sudo tailscale up --authkey=tskey-auth-...
   ```
   *(Alternatively, run `sudo tailscale up` and authenticate via the printed login URL).*

3. **Start corsproxy with Direct TCP Enabled**:
   ```bash
   export RAW_TCP_ENABLED=true
   export RAW_TCP_PORT=1080
   pnpm start
   ```

4. **Connect from Tailnet Clients**:
   Clients on your tailnet can now reach the raw TCP relay directly at your Tailscale node IP on port `1080`, bypassing public internet exposure while retaining full API key authentication and MEGA S3 archival.
