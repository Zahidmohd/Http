const net = require("net");
const fs = require("fs");
const pathModule = require("path");
const zlib = require("zlib");

// You can use print statements as follows for debugging, they'll be visible when running tests.
console.log("Logs from your program will appear here!");

const args = process.argv.slice(2);
let directory = null;
if (args[0] === "--directory") {
    directory = args[1];
}

const server = net.createServer((socket) => {
    socket.on("data", (data) => {
        const request = parseRequest(data);
        const { method, path, headers, body, query } = request;

        const connection = headers["connection"]?.toLowerCase() || "keep-alive";
        const responseHeaders = {
            "Connection": connection,
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type, Authorization",
        };

        if (method === "OPTIONS") {
            sendResponse(socket, 204, "No Content", responseHeaders);
            if (connection === "close") socket.end();
            return;
        }

        if (path === "/") {
            sendResponse(socket, 200, "OK", responseHeaders);
        } else if (path.startsWith("/echo/")) {
            const str = path.split("/echo/")[1];
            const acceptEncoding = headers["accept-encoding"] || "";

            if (acceptEncoding.includes("gzip")) {
                const compressed = zlib.gzipSync(str);
                responseHeaders["Content-Encoding"] = "gzip";
                responseHeaders["Content-Type"] = "text/plain";
                sendResponse(socket, 200, "OK", responseHeaders, compressed);
            } else {
                responseHeaders["Content-Type"] = "text/plain";
                sendResponse(socket, 200, "OK", responseHeaders, str);
            }
        } else if (path === "/user-agent") {
            const userAgent = headers["user-agent"] || "";
            responseHeaders["Content-Type"] = "text/plain";
            sendResponse(socket, 200, "OK", responseHeaders, userAgent);
        } else if (path === "/protected") {
            const authHeader = headers["authorization"];
            if (authHeader && authHeader === "Basic YWRtaW46cGFzc3dvcmQ=") { // admin:password
                responseHeaders["Content-Type"] = "text/plain";
                sendResponse(socket, 200, "OK", responseHeaders, "Welcome admin!");
            } else {
                responseHeaders["WWW-Authenticate"] = 'Basic realm="Access to the staging site"';
                sendResponse(socket, 401, "Unauthorized", responseHeaders, "Unauthorized");
            }
        } else if (path === "/set-cookie") {
            responseHeaders["Set-Cookie"] = "mycookie=test; HttpOnly; Path=/";
            sendResponse(socket, 200, "OK", responseHeaders, "Cookie set");
        } else if (path === "/get-cookie") {
            const cookieValue = request.cookies["mycookie"] || "not set";
            responseHeaders["Content-Type"] = "text/plain";
            sendResponse(socket, 200, "OK", responseHeaders, `Cookie value: ${cookieValue}`);
        } else if (path === "/stream") {
            responseHeaders["Transfer-Encoding"] = "chunked";
            responseHeaders["Content-Type"] = "text/plain";

            socket.write("HTTP/1.1 200 OK\r\n");
            for (const [key, value] of Object.entries(responseHeaders)) {
                socket.write(`${key}: ${value}\r\n`);
            }
            socket.write("\r\n");

            const chunks = ["This", " is", " a", " chunked", " response."];
            chunks.forEach((chunk) => {
                socket.write(`${chunk.length.toString(16)}\r\n${chunk}\r\n`);
            });
            socket.write("0\r\n\r\n");
        } else if (path === "/ws") {
            if (headers["upgrade"] && headers["upgrade"].toLowerCase() === "websocket") {
                const key = headers["sec-websocket-key"];
                const acceptKey = require("crypto")
                    .createHash("sha1")
                    .update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
                    .digest("base64");

                const wsHeaders = {
                    "Upgrade": "websocket",
                    "Connection": "Upgrade",
                    "Sec-WebSocket-Accept": acceptKey
                };
                sendResponse(socket, 101, "Switching Protocols", wsHeaders);
            } else {
                sendResponse(socket, 400, "Bad Request", responseHeaders);
            }
        } else if (path.startsWith("/files/") && directory) {
            const filename = path.split("/files/")[1];
            const fullPath = pathModule.join(directory, filename);

            if (method === "POST") {
                fs.writeFileSync(fullPath, body);
                sendResponse(socket, 201, "Created", responseHeaders);
            } else if (fs.existsSync(fullPath)) {
                let content = fs.readFileSync(fullPath);

                // E-Tag
                const etag = `"${content.length.toString(16)}-${pathModule.basename(fullPath)}"`;
                responseHeaders["ETag"] = etag;

                if (headers["if-none-match"] === etag) {
                    sendResponse(socket, 304, "Not Modified", responseHeaders);
                    return;
                }

                // Range
                const rangeHeader = headers["range"];
                if (rangeHeader && rangeHeader.startsWith("bytes=")) {
                    const parts = rangeHeader.replace("bytes=", "").split("-");
                    const start = parseInt(parts[0], 10);
                    const end = parts[1] ? parseInt(parts[1], 10) : content.length - 1;

                    if (start >= 0 && start < content.length && end >= start) {
                        content = content.slice(start, end + 1);
                        responseHeaders["Content-Range"] = `bytes ${start}-${end}/${fs.statSync(fullPath).size}`;
                        responseHeaders["Content-Type"] = "application/octet-stream";
                        sendResponse(socket, 206, "Partial Content", responseHeaders, content);
                        return;
                    }
                }

                responseHeaders["Content-Type"] = "application/octet-stream";
                sendResponse(socket, 200, "OK", responseHeaders, content);
            } else {
                sendResponse(socket, 404, "Not Found", responseHeaders);
            }
        } else {
            sendResponse(socket, 404, "Not Found", responseHeaders);
        }

        if (connection === "close") {
            socket.end();
        }
    });

    socket.on("error", (err) => {
        console.error("Socket error:", err);
    });

    socket.on("close", () => {
        socket.end();
    });
});

function parseRequest(data) {
    const requestString = data.toString();
    const [headerSection, body] = requestString.split("\r\n\r\n");
    const lines = headerSection.split("\r\n");
    const [method, fullPath, version] = lines[0].split(" ");

    const [path, queryString] = fullPath.split("?");
    const query = {};
    if (queryString) {
        queryString.split("&").forEach(param => {
            const [key, value] = param.split("=");
            query[key] = decodeURIComponent(value || "");
        });
    }

    const headers = {};
    for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        if (!line) continue;
        const [key, value] = line.split(": ");
        if (key) {
            headers[key.toLowerCase()] = value;
        }
    }

    const cookies = {};
    if (headers["cookie"]) {
        headers["cookie"].split(";").forEach(cookie => {
            const [key, value] = cookie.split("=");
            if (key) cookies[key.trim()] = (value || "").trim();
        });
    }

    return { method, path, headers, body, query, cookies };
}

function sendResponse(socket, statusCode, statusText, headers, body = "") {
    let response = `HTTP/1.1 ${statusCode} ${statusText}\r\n`;

    if (body) {
        headers["Content-Length"] = body.length;
    }

    for (const [key, value] of Object.entries(headers)) {
        response += `${key}: ${value}\r\n`;
    }

    response += "\r\n";

    socket.write(response);
    if (body) {
        socket.write(body);
    }
}

server.listen(4221, "localhost");
