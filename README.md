# Node.js API demo

A dependency-free Node.js server and browser UI for exploring a simple two-tier web application. The browser UI sends HTTP requests to the Node.js API and displays the live responses.

## Run

Requires Node.js 18 or newer.

```sh
npm start
```

The server listens on `http://localhost:3000`. Set `PORT` to use a different port.

Open `http://localhost:3000` for the endpoint explorer. It demonstrates a two-tier architecture:

- **Presentation tier:** the browser UI, built with plain HTML, CSS, and JavaScript.
- **Application tier:** the Node.js HTTP server, which handles API requests and returns JSON.

Use the endpoint buttons to send live requests and inspect each response's HTTP status, elapsed time, and JSON body. The dummy-users form lets you choose how many fresh sample users to generate.

The UI is served by the same Node.js server and calls its API on the same origin; no separate frontend server or frontend dependencies are required. The UI focuses on the application tiers and API behavior. Prometheus scraping and Grafana dashboards are separate teaching activities.

## Project files

| File | Purpose |
| --- | --- |
| `server.js` | Node.js API routes, request logging, and metrics endpoint |
| `public/index.html` | Endpoint explorer structure and two-tier overview |
| `public/styles.css` | Responsive frontend styles |
| `public/app.js` | Browser requests to the API and live response display |
| `package.json` | `npm start` script |
| `docker-compose.yml` | Prometheus and Grafana containers |
| `prometheus.yml` | Prometheus scrape configuration for the Node.js server |

## Endpoints

| Endpoint | Description |
| --- | --- |
| `GET /health` | Health check and current timestamp |
| `GET /info` | Node.js runtime and host information |
| `GET /fast-response` | Returns immediately |
| `GET /slow-response` | Waits 2 seconds before responding |
| `GET /dummy-users` | Generates fresh dummy user data on every request |
| `GET /dummy-users?count=10` | Generates between 1 and 100 dummy users |
| `GET /metrics` | Prometheus-formatted request, latency, uptime, and memory metrics |

Requests are also written to stdout as one JSON log line with the method, path, status, timestamp, and response time.

## Run Prometheus and Grafana

The Compose setup starts Prometheus and Grafana in containers. Prometheus scrapes the Node.js server on your host every five seconds. This requires Docker Engine and Docker Compose v2.

1. Start the Node.js server in a terminal:

   ```sh
   npm start
   ```

2. In a second terminal, start Prometheus and Grafana:

   ```sh
   docker compose up -d
   docker compose ps
   ```

3. Open Prometheus at [http://localhost:9090](http://localhost:9090). Check **Status → Targets** and confirm the `node-demo` target is **UP**. You can also view the raw metrics at [http://localhost:3000/metrics](http://localhost:3000/metrics).

4. Open Grafana at [http://localhost:3001](http://localhost:3001) and sign in with `admin` / `admin`; Grafana will ask you to set a new password.

5. In Grafana, add a Prometheus data source. Set its server URL to `http://prometheus:9090` (the Compose service name), then select **Save & test**. Send a few requests from the endpoint explorer to generate sample traffic, then use **Explore** to run these example queries:

   ```promql
   rate(demo_http_requests_total[1m])
   ```

   ```promql
   histogram_quantile(0.95, sum by (le) (rate(demo_http_request_duration_seconds_bucket[5m])))
   ```

The Compose file publishes Prometheus on port `9090` and Grafana on port `3001` so Grafana does not conflict with the Node.js server on port `3000`. Data is stored in named Docker volumes. Stop the containers with `docker compose down`.
