import "server-only";

import net from "node:net";
import tls from "node:tls";

export type SmtpConfig = {
  host: string;
  port: number;
  username: string | null;
  password: string | null;
  encryption: "tls" | "ssl" | "starttls" | null;
  fromAddress: string;
  fromName: string;
};

export type MailMessage = {
  to: string;
  subject: string;
  text: string;
};

function cleanEnvValue(value: string | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed || trimmed.toLowerCase() === "null") {
    return null;
  }
  return trimmed;
}

export function getSmtpConfig(): SmtpConfig | null {
  const mailer = cleanEnvValue(process.env.MAIL_MAILER)?.toLowerCase();
  if (mailer !== "smtp") {
    return null;
  }

  const host = cleanEnvValue(process.env.MAIL_HOST);
  const rawPort = cleanEnvValue(process.env.MAIL_PORT);
  const port = rawPort ? Number(rawPort) : 25;
  const fromAddress = cleanEnvValue(process.env.MAIL_FROM_ADDRESS);

  if (!host || !fromAddress || !Number.isInteger(port) || port < 1 || port > 65535) {
    return null;
  }

  const rawEncryption = cleanEnvValue(process.env.MAIL_ENCRYPTION)?.toLowerCase();
  const encryption: SmtpConfig["encryption"] =
    rawEncryption === "tls" || rawEncryption === "ssl" || rawEncryption === "starttls"
      ? rawEncryption
      : null;

  const fromName =
    cleanEnvValue(process.env.MAIL_FROM_NAME) ??
    cleanEnvValue(process.env.APP_NAME) ??
    "General Shop";

  return {
    host,
    port,
    username: cleanEnvValue(process.env.MAIL_USERNAME),
    password: cleanEnvValue(process.env.MAIL_PASSWORD),
    encryption,
    fromAddress,
    fromName,
  };
}

export function isSmtpConfigured(): boolean {
  return getSmtpConfig() !== null;
}

function formatFromHeader(fromName: string, fromAddress: string): string {
  const safeName = fromName.replace(/[\r\n"]/g, "").trim();
  return safeName ? `"${safeName}" <${fromAddress}>` : fromAddress;
}

function readSmtpResponse(socket: net.Socket | tls.TLSSocket): Promise<string> {
  return new Promise((resolve, reject) => {
    let buffer = "";

    function onData(chunk: Buffer) {
      buffer += chunk.toString("utf8");
      const lines = buffer.split(/\r?\n/).filter((line) => line.length > 0);
      if (lines.length === 0) return;
      const last = lines[lines.length - 1];
      if (/^\d{3} /.test(last)) {
        cleanup();
        resolve(buffer);
      }
    }

    function onError(err: Error) {
      cleanup();
      reject(err);
    }

    function onClose() {
      cleanup();
      reject(new Error("SMTP connection closed unexpectedly."));
    }

    function cleanup() {
      socket.off("data", onData);
      socket.off("error", onError);
      socket.off("close", onClose);
    }

    socket.on("data", onData);
    socket.on("error", onError);
    socket.on("close", onClose);
  });
}

async function sendCommand(
  socket: net.Socket | tls.TLSSocket,
  command: string,
  expectedCodes: number[],
): Promise<string> {
  socket.write(`${command}\r\n`);
  const response = await readSmtpResponse(socket);
  const code = Number(response.slice(0, 3));
  if (!expectedCodes.includes(code)) {
    throw new Error(`SMTP error (${code}) for command ${command.split(" ")[0]}: ${response.trim()}`);
  }
  return response;
}

function connectSocket(config: SmtpConfig): Promise<net.Socket | tls.TLSSocket> {
  return new Promise((resolve, reject) => {
    const onError = (err: Error) => reject(err);
    if (config.encryption === "ssl" || config.encryption === "tls") {
      const socket = tls.connect(
        { host: config.host, port: config.port, servername: config.host },
        () => {
          socket.off("error", onError);
          resolve(socket);
        },
      );
      socket.setTimeout(10_000, () => socket.destroy(new Error("SMTP connection timed out.")));
      socket.once("error", onError);
    } else {
      const socket = net.createConnection({ host: config.host, port: config.port }, () => {
        socket.off("error", onError);
        resolve(socket);
      });
      socket.setTimeout(10_000, () => socket.destroy(new Error("SMTP connection timed out.")));
      socket.once("error", onError);
    }
  });
}

export async function sendMail(message: MailMessage): Promise<void> {
  const config = getSmtpConfig();
  if (!config) {
    throw new Error("SMTP mail delivery is not configured.");
  }

  let socket = await connectSocket(config);

  try {
    const greeting = await readSmtpResponse(socket);
    if (!greeting.startsWith("220")) {
      throw new Error(`SMTP greeting rejected: ${greeting.trim()}`);
    }

    const ehloHost = "localhost";
    await sendCommand(socket, `EHLO ${ehloHost}`, [250]);

    if (config.encryption === "starttls") {
      await sendCommand(socket, "STARTTLS", [220]);
      socket = await new Promise<tls.TLSSocket>((resolve, reject) => {
        const tlsSocket = tls.connect(
          { socket, servername: config.host },
          () => resolve(tlsSocket),
        );
        tlsSocket.once("error", reject);
      });
      await sendCommand(socket, `EHLO ${ehloHost}`, [250]);
    }

    if (config.username && config.password) {
      await sendCommand(socket, "AUTH LOGIN", [334]);
      await sendCommand(socket, Buffer.from(config.username).toString("base64"), [334]);
      await sendCommand(socket, Buffer.from(config.password).toString("base64"), [235]);
    }

    const safeTo = message.to.replace(/[\r\n]/g, "").trim();
    const safeSubject = message.subject.replace(/[\r\n]/g, " ").trim();
    const escapedBody = message.text.replace(/\r?\n/g, "\r\n").replace(/^\./gm, "..");

    await sendCommand(socket, `MAIL FROM:<${config.fromAddress}>`, [250]);
    await sendCommand(socket, `RCPT TO:<${safeTo}>`, [250, 251]);
    await sendCommand(socket, "DATA", [354]);

    const payload = [
      `From: ${formatFromHeader(config.fromName, config.fromAddress)}`,
      `To: <${safeTo}>`,
      `Subject: ${safeSubject}`,
      `Date: ${new Date().toUTCString()}`,
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8",
      "",
      escapedBody,
      ".",
    ].join("\r\n");

    await sendCommand(socket, payload, [250]);
    await sendCommand(socket, "QUIT", [221]);
  } finally {
    socket.end();
  }
}
