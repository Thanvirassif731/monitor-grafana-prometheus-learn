const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { URL } = require('node:url');

const port = Number(process.env.PORT) || 3000;
const startedAt = Date.now();
const requestCounts = new Map();
const responseTimes = new Map();
const durationBuckets = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5];
const userNames = ['Alex', 'Sam', 'Jordan', 'Taylor', 'Morgan', 'Riley', 'Casey', 'Jamie'];
const publicFiles = {
  '/': { file: 'index.html', contentType: 'text/html; charset=utf-8' },
  '/styles.css': { file: 'styles.css', contentType: 'text/css; charset=utf-8' },
  '/app.js': { file: 'app.js', contentType: 'text/javascript; charset=utf-8' },
};

function sendJson(response, statusCode, data) {
  response.writeHead(statusCode, { 'content-type': 'application/json; charset=utf-8' });
  response.end(`${JSON.stringify(data, null, 2)}\n`);
}

function getDummyUsers(count) {
  return Array.from({ length: count }, (_, index) => ({
    id: randomUUID(),
    name: userNames[Math.floor(Math.random() * userNames.length)],
    email: `user-${randomUUID().slice(0, 8)}@example.test`,
    createdAt: new Date().toISOString(),
    index: index + 1,
  }));
}

function observeRequest(route, statusCode, durationSeconds) {
  const key = `${route}:${statusCode}`;
  requestCounts.set(key, (requestCounts.get(key) || 0) + 1);

  const observation = responseTimes.get(route) || { count: 0, sum: 0, buckets: new Map() };
  observation.count += 1;
  observation.sum += durationSeconds;
  for (const bucket of durationBuckets) {
    if (durationSeconds <= bucket) {
      observation.buckets.set(bucket, (observation.buckets.get(bucket) || 0) + 1);
    }
  }
  responseTimes.set(route, observation);
}

function renderMetrics() {
  const lines = [
    '# HELP demo_http_requests_total Total number of HTTP requests.',
    '# TYPE demo_http_requests_total counter',
  ];

  for (const [key, count] of requestCounts) {
    const [route, status] = key.split(':');
    lines.push(`demo_http_requests_total{route="${route}",status="${status}"} ${count}`);
  }

  lines.push(
    '# HELP demo_http_request_duration_seconds HTTP request duration in seconds.',
    '# TYPE demo_http_request_duration_seconds histogram',
  );
  for (const [route, observation] of responseTimes) {
    for (const bucket of durationBuckets) {
      lines.push(
        `demo_http_request_duration_seconds_bucket{route="${route}",le="${bucket}"} ${observation.buckets.get(bucket) || 0}`,
      );
    }
    lines.push(
      `demo_http_request_duration_seconds_bucket{route="${route}",le="+Inf"} ${observation.count}`,
      `demo_http_request_duration_seconds_sum{route="${route}"} ${observation.sum}`,
      `demo_http_request_duration_seconds_count{route="${route}"} ${observation.count}`,
    );
  }

  lines.push(
    '# HELP demo_process_uptime_seconds Node.js process uptime in seconds.',
    '# TYPE demo_process_uptime_seconds gauge',
    `demo_process_uptime_seconds ${process.uptime()}`,
    '# HELP demo_process_memory_bytes Node.js process memory usage in bytes.',
    '# TYPE demo_process_memory_bytes gauge',
  );
  const memory = process.memoryUsage();
  for (const [type, bytes] of Object.entries(memory)) {
    lines.push(`demo_process_memory_bytes{type="${type}"} ${bytes}`);
  }

  return `${lines.join('\n')}\n`;
}

const server = http.createServer(async (request, response) => {
  const started = process.hrtime.bigint();
  const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
  const route = url.pathname;
  let statusCode = 200;

  try {
    if (request.method !== 'GET') {
      statusCode = 405;
      response.setHeader('allow', 'GET');
      sendJson(response, statusCode, { error: 'Only GET requests are supported.' });
    } else if (publicFiles[route]) {
      const { file, contentType } = publicFiles[route];
      response.writeHead(statusCode, { 'content-type': contentType });
      response.end(fs.readFileSync(path.join(__dirname, 'public', file)));
    } else if (route === '/health') {
      sendJson(response, statusCode, { status: 'ok', timestamp: new Date().toISOString() });
    } else if (route === '/info') {
      sendJson(response, statusCode, {
        app: 'node-api-demo',
        nodeVersion: process.version,
        platform: `${os.platform()} ${os.arch()}`,
        hostname: os.hostname(),
        pid: process.pid,
        startedAt: new Date(startedAt).toISOString(),
        currentTime: new Date().toISOString(),
      });
    } else if (route === '/fast-response') {
      sendJson(response, statusCode, { message: 'Fast response', timestamp: new Date().toISOString() });
    } else if (route === '/slow-response') {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      sendJson(response, statusCode, { message: 'Slow response', delayMs: 2000, timestamp: new Date().toISOString() });
    } else if (route === '/dummy-users') {
      const requestedCount = Number.parseInt(url.searchParams.get('count') || '5', 10);
      if (!Number.isInteger(requestedCount) || requestedCount < 1 || requestedCount > 100) {
        statusCode = 400;
        sendJson(response, statusCode, { error: 'count must be an integer between 1 and 100.' });
      } else {
        sendJson(response, statusCode, {
          generatedAt: new Date().toISOString(),
          count: requestedCount,
          users: getDummyUsers(requestedCount),
        });
      }
    } else if (route === '/metrics') {
      response.writeHead(statusCode, { 'content-type': 'text/plain; version=0.0.4; charset=utf-8' });
      response.end(renderMetrics());
    } else {
      statusCode = 404;
      sendJson(response, statusCode, { error: 'Not found' });
    }
  } catch (error) {
    statusCode = 500;
    if (!response.headersSent) {
      sendJson(response, statusCode, { error: 'Internal server error' });
    } else {
      response.destroy(error);
    }
  } finally {
    const durationSeconds = Number(process.hrtime.bigint() - started) / 1e9;
    observeRequest(route, statusCode, durationSeconds);
    console.log(JSON.stringify({
      timestamp: new Date().toISOString(),
      method: request.method,
      path: route,
      status: statusCode,
      durationMs: Number((durationSeconds * 1000).toFixed(2)),
    }));
  }
});

server.listen(port, () => {
  console.log(`Demo server listening at http://localhost:${port}`);
});
