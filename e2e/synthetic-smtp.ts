// Test-only harness for the contact endpoint's real-send path. It provides:
// - a throwaway TLS test CA and server certificate, generated at runtime
//   with openssl into a temp directory and removed afterwards — never
//   committed, never trusted outside the test run;
// - a minimal synthetic SMTP server speaking implicit TLS on 127.0.0.1
//   (matching the production transport: TLS from the first byte, no
//   STARTTLS), which requires SMTP AUTH PLAIN before any MAIL and captures
//   the messages the endpoint sends (envelope plus full DATA);
// - a spawner for a second, fully configured server instance
//   (dist/server/entry.mjs) whose SMTP settings — including the synthetic
//   credentials — are injected explicitly and never inherited from the
//   developer's environment.
//
// The credentials are generated per run (a synthetic user plus a random
// runtime-only token). The server only accepts exactly those, so a captured
// message proves the endpoint authenticated successfully with the injected
// pair; anything else is refused and the send fails.
//
// No production code or test mode is involved: the main preview server
// keeps running with its mail configuration empty (fail closed), and only
// the tests below talk to the spawned instance. Synthetic data only.

import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { StringDecoder } from "node:string_decoder";
import tls from "node:tls";
import { fileURLToPath } from "node:url";

/** Files of the throwaway certificate set (all inside one temp dir). */
export interface TestCertificates {
  dir: string;
  caCertPath: string;
  certPath: string;
  keyPath: string;
}

/** One message captured by the synthetic SMTP server. */
export interface CapturedMessage {
  /** Address from `MAIL FROM` — the endpoint's fixed sender. */
  envelopeFrom: string;
  /** Addresses from `RCPT TO` — the endpoint's fixed recipient(s). */
  envelopeTo: string[];
  /** The complete DATA payload: message headers plus body, CRLF endings. */
  data: string;
  /**
   * True when SMTP AUTH succeeded on the connection that delivered the
   * message. The server refuses MAIL before a successful AUTH, so a
   * captured message can only carry `true` — which is exactly what makes
   * it proof that the endpoint authenticated with the injected pair.
   */
  authenticated: boolean;
}

/** The synthetic SMTP credentials a configured instance must present. */
export interface SyntheticCredentials {
  user: string;
  pass: string;
}

/** A running synthetic SMTP server; restartable on the same port. */
export interface SyntheticSmtp {
  port: number;
  /** Messages captured since this server instance started. */
  readonly messages: CapturedMessage[];
  /** TLS connections accepted since this server instance started. */
  connections: number;
  stop(): Promise<void>;
}

/** A spawned, mail-configured production server instance. */
export interface ConfiguredServer {
  port: number;
  stop(): Promise<void>;
}

/**
 * Generates a one-day test CA and a DNS-only server certificate
 * inside a fresh temp directory. Requires the `openssl` CLI; the
 * failure message names it so a missing binary is obvious. Nothing here
 * touches the repository or any long-lived trust store.
 */
export function generateTestCertificates(): TestCertificates {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cb-contact-e2e-"));
  const run = (args: string[]): void => {
    const result = spawnSync("openssl", args, { encoding: "utf8" });
    if (result.status !== 0) {
      throw new Error(
        `openssl ${args[0] ?? ""} failed (is openssl installed?): ${result.stderr?.trim() ?? ""}`,
      );
    }
  };
  const caKey = path.join(dir, "ca.key");
  const caCert = path.join(dir, "ca.crt");
  const serverKey = path.join(dir, "server.key");
  const serverCert = path.join(dir, "server.crt");
  const csrPath = path.join(dir, "server.csr");
  const extPath = path.join(dir, "san.cnf");
  // The loopback connection must verify the configured DNS identity.
  fs.writeFileSync(extPath, "subjectAltName=DNS:smtp.example.test\n");
  run([
    "req",
    "-x509",
    "-newkey",
    "ec",
    "-pkeyopt",
    "ec_paramgen_curve:prime256v1",
    "-keyout",
    caKey,
    "-out",
    caCert,
    "-days",
    "1",
    "-nodes",
    "-subj",
    "/CN=celticbytes e2e test CA",
  ]);
  run([
    "req",
    "-new",
    "-newkey",
    "ec",
    "-pkeyopt",
    "ec_paramgen_curve:prime256v1",
    "-keyout",
    serverKey,
    "-out",
    csrPath,
    "-nodes",
    "-subj",
    "/CN=127.0.0.1",
  ]);
  run([
    "x509",
    "-req",
    "-in",
    csrPath,
    "-CA",
    caCert,
    "-CAkey",
    caKey,
    "-CAcreateserial",
    "-days",
    "1",
    "-out",
    serverCert,
    "-extfile",
    extPath,
  ]);
  return { dir, caCertPath: caCert, certPath: serverCert, keyPath: serverKey };
}

/** Removes a temp certificate directory created by the helper. */
export function removeTestCertificates(dir: string): void {
  fs.rmSync(dir, { recursive: true, force: true });
}

/**
 * Reserves an ephemeral TCP port on 127.0.0.1 and releases it, so a caller
 * can hand the same port to a server process without hardcoding one.
 */
export async function reservePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => resolve());
  });
  const address = probe.address();
  if (address === null || typeof address === "string") {
    throw new Error("reservePort: no local address");
  }
  const port = address.port;
  await new Promise<void>((resolve, reject) => {
    probe.once("error", reject);
    probe.close(() => resolve());
  });
  return port;
}

/**
 * Starts the synthetic SMTP server on the given port. The server speaks
 * implicit TLS — like the production transport, the connection is TLS from
 * the first byte — just enough SMTP for nodemailer: greeting, EHLO with
 * AUTH PLAIN, the mandatory authentication, MAIL FROM / RCPT TO / DATA
 * capture, RSET / NOOP / QUIT. MAIL before a successful AUTH is refused,
 * so every captured message proves the endpoint authenticated with the
 * injected `credentials` (anything else answers 535 and the send fails).
 */
export async function startSyntheticSmtp(
  certificates: Pick<TestCertificates, "certPath" | "keyPath">,
  port: number,
  credentials: SyntheticCredentials,
): Promise<SyntheticSmtp> {
  const messages: CapturedMessage[] = [];
  const sockets = new Set<tls.TLSSocket>();
  const state = { connections: 0 };
  const server = tls.createServer(
    {
      cert: fs.readFileSync(certificates.certPath),
      key: fs.readFileSync(certificates.keyPath),
      // Mirror the production floor: verified TLS 1.2 or better.
      minVersion: "TLSv1.2",
    },
    (socket) => {
      state.connections += 1;
      sockets.add(socket);
      socket.setTimeout(15_000, () => socket.destroy());
      const decoder = new StringDecoder("utf8");
      let buffer = "";
      let authed = false;
      let expectingAuthPayload = false;
      const transaction = {
        from: "",
        to: [] as string[],
        dataLines: null as string[] | null,
      };

      const send = (line: string): void => {
        socket.write(`${line}\r\n`);
      };

      /**
       * Verifies one AUTH PLAIN payload (base64 of NUL-separated identity,
       * username and password) against the injected credentials. Both the
       * three-field form ("\0user\0pass") and the two-field form
       * ("user\0pass") are accepted.
       */
      const verifyAuth = (payload: string): void => {
        const decoded = Buffer.from(payload, "base64").toString("utf8");
        const parts = decoded.split("\0");
        const user = parts.length === 3 ? parts[1] : (parts[0] ?? "");
        const pass = parts.length === 3 ? parts[2] : (parts[1] ?? "");
        if (user === credentials.user && pass === credentials.pass) {
          authed = true;
          send("235 2.7.0 Authentication successful");
        } else {
          send("535 5.7.8 Error: authentication failed");
        }
      };

      const handleLine = (line: string): void => {
        if (expectingAuthPayload) {
          // Two-step AUTH PLAIN: this line is the base64 response.
          expectingAuthPayload = false;
          verifyAuth(line);
          return;
        }
        if (transaction.dataLines !== null) {
          if (line === ".") {
            messages.push({
              envelopeFrom: transaction.from,
              envelopeTo: [...transaction.to],
              data: transaction.dataLines.join("\r\n"),
              authenticated: authed,
            });
            transaction.dataLines = null;
            send("250 OK");
          } else {
            // Undo the dot-stuffing the sender applied to body lines that
            // start with a dot.
            transaction.dataLines.push(
              line.startsWith(".") ? line.slice(1) : line,
            );
          }
          return;
        }
        const command = line.split(" ", 1)[0].toUpperCase();
        switch (command) {
          case "EHLO":
          case "HELO": {
            send("250-synthetic");
            // Implicit TLS: STARTTLS is not offered, but AUTH PLAIN is —
            // and required before any MAIL.
            send("250-AUTH PLAIN");
            send("250 SIZE 10485760");
            break;
          }
          case "AUTH": {
            const match = /^AUTH\s+PLAIN(?:[ \t]+(\S+))?$/i.exec(line);
            if (match === null) {
              send("500 Unrecognized AUTH mechanism");
              break;
            }
            if (match[1] !== undefined) {
              // One-step form: the base64 response rides on the command.
              verifyAuth(match[1]);
            } else {
              // Two-step form: ask for the response on the next line.
              send("334 ");
              expectingAuthPayload = true;
            }
            break;
          }
          case "MAIL": {
            if (!authed) {
              send("530 5.5.1 Authentication required");
              break;
            }
            const mailMatch = /MAIL FROM:\s*<([^>]*)>/i.exec(line);
            transaction.from = mailMatch?.[1] ?? "";
            send("250 OK");
            break;
          }
          case "RCPT": {
            const rcptMatch = /RCPT TO:\s*<([^>]*)>/i.exec(line);
            if (rcptMatch) {
              transaction.to.push(rcptMatch[1]);
            }
            send("250 OK");
            break;
          }
          case "DATA": {
            transaction.dataLines = [];
            send("354 End data with <CR><LF>.<CR><LF>");
            break;
          }
          case "RSET": {
            transaction.from = "";
            transaction.to = [];
            transaction.dataLines = null;
            send("250 OK");
            break;
          }
          case "NOOP": {
            send("250 OK");
            break;
          }
          case "QUIT": {
            send("221 Bye");
            socket.end();
            break;
          }
          default: {
            send("500 Unrecognized command");
          }
        }
      };

      const processBuffer = (): void => {
        let index: number;
        while ((index = buffer.indexOf("\r\n")) !== -1) {
          const line = buffer.slice(0, index);
          buffer = buffer.slice(index + 2);
          handleLine(line);
        }
      };

      socket.on("data", (chunk: Buffer) => {
        buffer += decoder.write(chunk);
        processBuffer();
      });
      socket.on("error", () => socket.destroy());
      socket.on("close", () => sockets.delete(socket));
      send("220 synthetic ESMTP ready");
    },
  );

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve());
  });

  return {
    port,
    messages,
    get connections() {
      return state.connections;
    },
    stop: async () => {
      for (const socket of sockets) {
        socket.destroy();
      }
      sockets.clear();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

/**
 * Spawns a production server instance (the built dist/server/entry.mjs)
 * on an ephemeral port. Every SMTP setting is injected explicitly — the
 * synthetic credentials included — so nothing from the developer's
 * environment (where real credentials may sit) can reach the spawned
 * instance. The test CA is trusted through NODE_EXTRA_CA_CERTS: certificate
 * validation stays enabled, exactly as in production. The SMTP port may
 * point at a closed port on purpose — that is how the send-failure path is
 * exercised — and empty credentials exercise the fail-closed config path.
 */
export async function startConfiguredServer(options: {
  smtpPort: number;
  smtpHost?: string;
  edgeRateLimit?: boolean;
  caCertPath: string;
  from: string;
  to: string;
  user: string;
  pass: string;
}): Promise<ConfiguredServer> {
  const port = await reservePort();
  const entry = fileURLToPath(
    new URL("../dist/server/entry.mjs", import.meta.url),
  );
  const stderrChunks: string[] = [];
  const child: ChildProcess = spawn(process.execPath, [entry], {
    env: {
      ...process.env,
      HOST: "127.0.0.1",
      PORT: String(port),
      // Explicitly set, never inherited: every value the endpoint reads
      // comes from these options.
      SMTP_HOST: options.smtpHost ?? "smtp.example.test",
      SMTP_CONNECT_HOST: "127.0.0.1",
      SMTP_PORT: String(options.smtpPort),
      SMTP_USER: options.user,
      SMTP_PASSWORD: options.pass,
      CONTACT_FROM: options.from,
      CONTACT_RECIPIENT: options.to,
      CONTACT_EDGE_RATE_LIMIT: options.edgeRateLimit ? "1" : "",
      NODE_EXTRA_CA_CERTS: options.caCertPath,
    },
    stdio: ["ignore", "ignore", "pipe"],
  });
  child.stderr?.on("data", (chunk: Buffer) => {
    // Keep only the tail: enough for a startup-failure diagnostic.
    stderrChunks.push(chunk.toString("utf8"));
    if (stderrChunks.length > 20) {
      stderrChunks.splice(0, stderrChunks.length - 20);
    }
  });

  const deadline = Date.now() + 20_000;
  for (;;) {
    if (child.exitCode !== null) {
      throw new Error(
        `configured server exited early (code ${child.exitCode}): ${stderrChunks.join("")}`,
      );
    }
    try {
      const response = await fetch(`http://127.0.0.1:${port}/contact`);
      if (response.ok) {
        break;
      }
    } catch {
      // Not listening yet.
    }
    if (Date.now() > deadline) {
      child.kill("SIGKILL");
      throw new Error(
        `configured server did not become ready: ${stderrChunks.join("")}`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }

  return {
    port,
    stop: async () => {
      if (child.exitCode !== null) {
        return;
      }
      const exited = new Promise<void>((resolve) => {
        child.once("exit", () => resolve());
      });
      child.kill("SIGTERM");
      await Promise.race([
        exited,
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]);
      if (child.exitCode === null) {
        child.kill("SIGKILL");
      }
      await exited;
    },
  };
}
