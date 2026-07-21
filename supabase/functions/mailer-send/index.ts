// deno-lint-ignore-file no-explicit-any
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { SmtpClient } from "https://deno.land/x/smtp@v0.7.0/mod.ts";

const SMTP_HOST = Deno.env.get("SMTP_HOST")!;
const SMTP_PORT = Number(Deno.env.get("SMTP_PORT") || "587");
const SMTP_USER = Deno.env.get("SMTP_USER")!;
const SMTP_PASS = Deno.env.get("SMTP_PASS")!;
const FROM_EMAIL = Deno.env.get("FROM_EMAIL") || SMTP_USER;
const FROM_NAME = Deno.env.get("FROM_NAME") || "Paypilot Admin";

serve(async (req: Request) => {
  try {
    if (req.method !== "POST") {
      return new Response("Method not allowed", { status: 405 });
    }

    const body = await req.json();
    const { to, subject, html, text } = body;

    if (!to || !subject) {
      return new Response(
        JSON.stringify({ error: "Fields 'to' and 'subject' are required." }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const client = new SmtpClient();

    // Port 587 with TLS (STARTTLS)
    await client.connectTLS({
      hostname: SMTP_HOST,
      port: SMTP_PORT,
      username: SMTP_USER,
      password: SMTP_PASS,
    });

    const message = {
      from: `${FROM_NAME} <${FROM_EMAIL}>`,
      to,
      subject,
      content: text || (html ? html.replace(/<\/?[^>]+(>|$)/g, "") : ""),
      html: html,
    };

    await client.send(message);
    await client.close();

    return new Response(JSON.stringify({ ok: true }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err: any) {
    console.error("send error:", err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});

