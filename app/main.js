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
        const request = data.toString();
        const path = request.split(" ")[1];

        const lines = request.split("\r\n");
        const connectionLine = lines.find((line) =>
            line.toLowerCase().startsWith("connection:")
        );
        const connection = connectionLine
            ? connectionLine.split(":")[1].trim().toLowerCase()
            : "keep-alive";

        if (path === "/") {
            socket.write(
                connection === "close"
                    ? "HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n"
                    : "HTTP/1.1 200 OK\r\n\r\n"
            );
        } else if (path.startsWith("/echo/")) {
            const str = path.split("/echo/")[1];

            const acceptEncodingLine = lines.find((line) =>
                line.toLowerCase().startsWith("accept-encoding:")
            );

            let shouldCompress = false;
            if (acceptEncodingLine) {
                const encodings = acceptEncodingLine
                    .split(":")[1]
                    .split(",")
                    .map((e) => e.trim());
                if (encodings.includes("gzip")) {
                    shouldCompress = true;
                }
            }

            const connectionHeader =
                connection === "close" ? "Connection: close\r\n" : "";

            if (shouldCompress) {
                const compressed = zlib.gzipSync(str);
                socket.write(
                    `HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Encoding: gzip\r\n${connectionHeader}Content-Length: ${compressed.length}\r\n\r\n`
                );
                socket.write(compressed);
            } else {
                socket.write(
                    `HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\n${connectionHeader}Content-Length: ${str.length}\r\n\r\n${str}`
                );
            }
        } else if (path === "/user-agent") {
            const userAgentLine = lines.find((line) =>
                line.toLowerCase().startsWith("user-agent:")
            );
            const userAgent = userAgentLine
                ? userAgentLine.split(":")[1].trim()
                : "";

            const connectionHeader =
                connection === "close" ? "Connection: close\r\n" : "";

            socket.write(
                `HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\n${connectionHeader}Content-Length: ${userAgent.length}\r\n\r\n${userAgent}`
            );
        } else if (path.startsWith("/files/") && directory) {
            const filename = path.split("/files/")[1];
            const fullPath = pathModule.join(directory, filename);

            const connectionHeader =
                connection === "close" ? "Connection: close\r\n" : "";

            if (request.startsWith("POST")) {
                const body = request.split("\r\n\r\n")[1];
                fs.writeFileSync(fullPath, body);
                socket.write(
                    `HTTP/1.1 201 Created\r\n${connectionHeader}\r\n`
                );
            } else if (fs.existsSync(fullPath)) {
                const content = fs.readFileSync(fullPath);
                socket.write(
                    `HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\n${connectionHeader}Content-Length: ${content.length}\r\n\r\n`
                );
                socket.write(content);
            } else {
                socket.write(
                    `HTTP/1.1 404 Not Found\r\n${connectionHeader}\r\n`
                );
            }
        } else {
            const connectionHeader =
                connection === "close" ? "Connection: close\r\n" : "";
            socket.write(`HTTP/1.1 404 Not Found\r\n${connectionHeader}\r\n`);
        }

        if (connection === "close") {
            socket.end();
        }
    });

    socket.on("close", () => {
        socket.end();
    });
});

server.listen(4221, "localhost");
