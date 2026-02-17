# Custom HTTP Server (Built form Scratch)

This project is a robust, custom-built HTTP/1.1 server implementation using Node.js. It was developed from the ground up, utilizing the low-level `net` module to handle TCP connections directly, without relying on high-level frameworks like Express or the built-in `http` module.

This server demonstrates a deep understanding of the HTTP protocol, including request parsing, response formatting, header manipulation, and implementing various advanced features manually.

## Features

This server supports a wide range of HTTP features and custom endpoints:

*   **Core HTTP/1.1 Support**:
    *   Parses raw HTTP requests (Method, Path, Version, Headers, Body).
    *   Generates compliant HTTP responses.
    *   **Persistent Connections**: Supports `Connection: keep-alive` by default and respects `Connection: close`.
*   **File Serving**:
    *   **GET /files/{filename}**: Serves files from a configured directory.
    *   **POST /files/{filename}**: Uploads and saves files to the server.
    *   **Range Requests**: Supports partial content delivery (206 Partial Content) via the `Range` header (e.g., resuming downloads).
    *   **Caching**: Implements E-Tag caching logic (304 Not Modified).
*   **Compression**:
    *   Supports `gzip` compression for response bodies when the `Accept-Encoding` header is present.
*   **Security**:
    *   **Basic Authentication**: Protects the `/protected` endpoint using standard Basic Auth (User: `admin`, Password: `password`).
    *   **CORS**: Implements Cross-Origin Resource Sharing headers to allow access from any origin (`Access-Control-Allow-Origin: *`) and handles `OPTIONS` preflight requests.
*   **Advanced Features**:
    *   **WebSockets**: Implements the WebSocket handshake mechanism at `/ws`, calculating the correct `Sec-WebSocket-Accept` key.
    *   **Cookies**: Parses incoming cookies and allows setting custom cookies via `/set-cookie`.
    *   **Chunked Transfer Encoding**: Demonstrates streaming responses via the `/stream` endpoint.
    *   **Echo**: `/echo/{string}` request returns the string in the response body.
    *   **User-Agent**: `/user-agent` endpoint returns the client's User-Agent string.

## How It Works

### 1. Low-Level TCP Handling
The server is built using `net.createServer()`. It listens for raw binary data on a TCP socket.

### 2. Request Parsing
Incoming data is converted to a string and parsed manually:
-   **Request Line**: Extracted to determine the HTTP Method (GET, POST, etc.) and Path.
-   **Headers**: Parsed into a key-value map.
-   **Body**: Extracted by splitting the request at the double CRLF (`\r\n\r\n`).
-   **Query Parameters**: Extracted from the URL and parsed.

### 3. Routing & Logic
A custom routing logic inspects the request path and method to delegate to the appropriate handler:
-   **`/`**: Returns a 200 OK.
-   **`/echo/...`**: Echoes back the path content.
-   **`/files/...`**: Handles file I/O using the `fs` module.
-   **`/ws`**: Detects `Upgrade: websocket` headers and performs the handshake.

### 4. Response Formatting
Responses are constructed as raw HTTP strings, ensuring correct formatting of Status Lines (e.g., `HTTP/1.1 200 OK`) and Headers, followed by the Body.

## Getting Started

### Prerequisites
-   Node.js installed (v12+ recommended)

### Running the Server
You can run the server directly using Node.js:

```bash
# Start the server (default port 4221)
# Optional: Specify a directory for file operations with --directory
node app/main.js --directory /tmp/files
```

## Example Requests

Here are some `curl` commands to test the server's capabilities:

**1. Basic Echo**
```bash
curl -v http://localhost:4221/echo/hello-world
```

**2. File Upload (POST)**
```bash
curl -v -X POST -d "Hello File Content" http://localhost:4221/files/test.txt
```

**3. File Download (GET)**
```bash
curl -v http://localhost:4221/files/test.txt
```

**4. Compression (Gzip)**
```bash
curl -v -H "Accept-Encoding: gzip" http://localhost:4221/echo/compressed-data
```

**5. Basic Authentication**
```bash
curl -v -u admin:password http://localhost:4221/protected
```

**6. Range Request (Partial Content)**
```bash
curl -v -H "Range: bytes=0-4" http://localhost:4221/files/test.txt
```

**7. WebSocket Handshake**
```bash
curl -v -H "Connection: Upgrade" -H "Upgrade: websocket" -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" http://localhost:4221/ws
```
