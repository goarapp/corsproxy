# Deployment Verification Notes

On 2026-08-15, both published domains were checked after checkpoint d43d58f1:

| Domain | Observed state |
| --- | --- |
| https://corsproxy-hqtpqkwn.manus.space/ | Page title and visible navigation still read `CORS Proxy`; documentation showed only path URL, url, apikey, method, and render parameters. |
| https://cors.manus.space/ | Same older page state: title `CORS Proxy`, visible navigation `CORS Proxy`, and no extraction/conversion/TTL documentation. |

The local dev preview and saved checkpoint contained the updated NULL Proxys branding and feature documentation, so the live-domain result indicates the current production domains have not refreshed to d43d58f1 yet or are serving an older deployment artifact. This must be resolved or transparently reported before final delivery.
