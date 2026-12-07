import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const docker = ['--host=unix:///var/run/docker.sock'];
const dockerEnv = { ...process.env };
for (const key of ['DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_TLS', 'DOCKER_TLS_VERIFY', 'DOCKER_CERT_PATH']) {
  delete dockerEnv[key];
}
const runners = {
  python: {
    image: 'python:3.12-alpine', file: 'main.py',
    command: 'exec python -I -B /tmp/main.py < /tmp/stdin.txt',
  },
  java: {
    image: 'eclipse-temurin:21-jdk', file: 'Main.java',
    command: 'javac -J-Xmx128m -proc:none -d /tmp /tmp/Main.java && exec java -Xmx128m -cp /tmp Main < /tmp/stdin.txt',
  },
};

function runContainer(runner, input) {
  const name = 'codeyard-' + randomUUID();
  const setup = 'read -r source && read -r input && ' +
    'printf %s "$source" | base64 -d > ' + runner.file +
    ' && printf %s "$input" | base64 -d > stdin.txt && ';
  const args = [
    ...docker, 'run', '--rm', '-i', '--pull=never', '--name', name, '--network=none',
    '--cap-drop=ALL', '--security-opt=no-new-privileges', '--read-only',
    '--memory=384m', '--memory-swap=384m', '--cpus=1', '--pids-limit=64',
    '--user=65534:65534', '--tmpfs=/tmp:rw,nosuid,nodev,size=32m', '--workdir=/tmp',
    '--entrypoint=/bin/sh', runner.image, '-c', setup + runner.command,
  ];

  return new Promise((resolve) => {
    const process = spawn('docker', args, { env: dockerEnv, stdio: ['pipe', 'pipe', 'pipe'] });
    process.stdin.on('error', () => {});
    const encoded = [input.code, input.stdin ? input.stdin + '\n' : '']
      .map((value) => Buffer.from(value).toString('base64'));
    process.stdin.end(encoded.join('\n') + '\n');
    let output = '';
    let bytes = 0;
    let stopped = '';
    function stop(message) {
      if (stopped) return;
      stopped = message;
      const cleanup = spawn('docker', [...docker, 'rm', '-f', name], { env: dockerEnv, stdio: 'ignore' });
      cleanup.once('error', () => process.kill());
      cleanup.once('close', () => process.kill());
    }
    function capture(stream) {
      stream.on('data', (chunk) => {
        if (stopped) return;
        output += chunk.slice(0, Math.max(0, 24000 - bytes));
        bytes += Buffer.byteLength(chunk);
        if (bytes > 24000) stop('Output limit reached.');
      });
      stream.setEncoding('utf8');
    }
    capture(process.stdout);
    capture(process.stderr);
    const timer = setTimeout(() => stop('Time limit reached (15 seconds).'), 15000);
    process.once('error', () => {
      clearTimeout(timer);
      resolve({ output: 'The code runner is unavailable.', exitCode: 125 });
    });
    process.once('close', (code) => {
      clearTimeout(timer);
      resolve({ output: stopped ? output + '\n' + stopped : output, exitCode: stopped ? 1 : code ?? 1 });
    });
  });
}

const assets = new Map();
for (const [url, file, type] of [
  ['/', 'index.html', 'text/html'],
  ['/styles.css', 'styles.css', 'text/css'],
  ['/app.js', 'app.js', 'text/javascript'],
]) {
  assets.set(url, { type, body: await readFile(new URL('./public/' + file, import.meta.url)) });
}

let running = 0;
const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-src 'self' about:; object-src 'none'; base-uri 'none'");
  const path = req.url.split('?')[0];
  const asset = assets.get(path);
  if (req.method === 'GET' && asset) {
    res.setHeader('Content-Type', asset.type + '; charset=utf-8');
    return res.end(asset.body);
  }
  function reply(status, data) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
  }
  if (req.method !== 'POST' || path !== '/run') return reply(404, { error: 'Not found.' });
  if (req.headers['sec-fetch-site'] === 'cross-site' || req.headers['content-type'] !== 'application/json') {
    return reply(403, { error: 'Request rejected.' });
  }
  let input;
  try {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 100000) {
        reply(413, { error: 'Submission is too large.' });
        return;
      }
    }
    input = JSON.parse(body);
  } catch {
    return reply(400, { error: 'Invalid submission.' });
  }
  const runner = input && Object.hasOwn(runners, input.language) && runners[input.language];
  if (!runner || typeof input.code !== 'string' || typeof input.stdin !== 'string') {
    return reply(400, { error: 'Choose Python or Java and enter code to run.' });
  }
  if (running >= 2) return reply(429, { error: 'The runners are busy. Try again shortly.' });
  running++;
  try {
    const result = await runContainer(runner, input);
    if (result.exitCode === 125) {
      console.error(result.output);
      return reply(503, { error: 'The code runner is unavailable.' });
    }
    reply(200, result);
  } catch (error) {
    console.error(error.message);
    reply(500, { error: 'Could not start the code runner.' });
  } finally {
    running--;
  }
});

server.requestTimeout = 20000;
server.listen(3000, '0.0.0.0', () => console.log('Codeyard listening on port 3000'));
