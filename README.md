# Codeyard

Codeyard is a personal coding playground with starter exercises for Python, Java, HTML, and CSS. The browser saves drafts locally. Python and Java support standard input, while HTML and CSS share a visual preview.

## Run locally

Install Node.js 20 or later and Docker Engine on Linux. The server connects to the Docker socket at `/var/run/docker.sock`.

```sh
docker pull python:3.12-alpine
docker pull eclipse-temurin:21-jdk
node server.mjs
```

Open [http://localhost:3000](http://localhost:3000). Click **Run code** or press **Ctrl+Enter** to run a program. For Java, use a class named `Main` with a `main` method.

The server listens on port 3000 and assumes access is limited to you. Python and Java run in separate containers with networking disabled and execution limits.
