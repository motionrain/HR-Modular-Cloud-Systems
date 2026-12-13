import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * HR Modular Cloud Systems - Java Enterprise Bridge Plugin (Port 8102)
 * Keine externen Abhaengigkeiten (reines JDK 11+).
 * Direktstart: java plugins/java-enterprise-bridge/PluginServer.java
 */
public class PluginServer {

    private static final Pattern NAME_PATTERN = Pattern.compile("\"name\"\\s*:\\s*\"([^\"]*)\"");
    private static final Pattern B64_PATTERN = Pattern.compile("\"contentBase64\"\\s*:\\s*\"([^\"]*)\"");
    private static final Pattern USER_PATTERN = Pattern.compile("\"requestedBy\"\\s*:\\s*\"([^\"]*)\"");

    public static void main(String[] args) throws IOException {
        String host = System.getenv().getOrDefault("JAVA_PLUGIN_HOST", "127.0.0.1");
        int port = Integer.parseInt(System.getenv().getOrDefault("JAVA_PLUGIN_PORT", "8102"));

        HttpServer server = HttpServer.create(new InetSocketAddress(host, port), 0);
        server.createContext("/", PluginServer::handleRoot);
        server.createContext("/health", PluginServer::handleHealth);
        server.createContext("/audit", PluginServer::handleAudit);
        server.setExecutor(Executors.newFixedThreadPool(4));
        server.start();

        System.out.println("HR Java Enterprise Bridge laeuft auf http://" + host + ":" + port);
    }

    private static void handleRoot(HttpExchange exchange) throws IOException {
        String path = exchange.getRequestURI().getPath();
        if (!"/".equals(path)) {
            sendJson(exchange, 404, "{\"error\":\"Endpunkt nicht gefunden\",\"available\":[\"/\",\"/health\",\"/audit\"]}");
            return;
        }

        Runtime rt = Runtime.getRuntime();
        long usedMemMb = (rt.totalMemory() - rt.freeMemory()) / (1024 * 1024);
        long maxMemMb = rt.maxMemory() / (1024 * 1024);
        String javaVersion = escapeHtml(System.getProperty("java.version"));
        String appUrl = escapeHtml(System.getenv().getOrDefault("APP_URL", "http://localhost:3000"));

        String html = "<!DOCTYPE html>"
                + "<html lang=\"de\"><head><meta charset=\"UTF-8\">"
                + "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
                + "<title>HR Java Enterprise Bridge - Status</title>"
                + "<style>"
                + "body{font-family:system-ui,-apple-system,sans-serif;background:#0f172a;color:#e2e8f0;margin:0;padding:32px;display:flex;justify-content:center;align-items:center;min-height:100vh;box-sizing:border-box}"
                + ".card{background:#1e293b;border:1px solid #334155;border-radius:16px;padding:28px;max-width:560px;width:100%;box-shadow:0 20px 40px rgba(0,0,0,.35)}"
                + ".badge{display:inline-flex;align-items:center;gap:8px;background:#064e3b;color:#6ee7b7;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:600}"
                + ".dot{width:8px;height:8px;border-radius:50%;background:#10b981}"
                + "h1{margin:14px 0 6px;font-size:22px;color:#fff}"
                + "p{margin:0 0 18px;color:#94a3b8;font-size:14px;line-height:1.5}"
                + ".grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:20px}"
                + ".box{background:#0f172a;border:1px solid #334155;border-radius:10px;padding:12px}"
                + ".lbl{font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:.05em}"
                + ".val{font-size:15px;font-weight:600;color:#f8fafc;margin-top:4px}"
                + "ul{margin:0 0 22px;padding-left:18px;font-size:13px;color:#cbd5e1;line-height:1.7}"
                + "code{background:#0f172a;padding:2px 6px;border-radius:6px;color:#38bdf8}"
                + ".actions{display:flex;gap:10px;flex-wrap:wrap}"
                + "a.btn{display:inline-block;padding:10px 16px;border-radius:10px;text-decoration:none;font-size:13px;font-weight:600}"
                + "a.primary{background:#0082c9;color:#fff}"
                + "a.secondary{background:#334155;color:#e2e8f0}"
                + "</style></head><body>"
                + "<div class=\"card\">"
                + "<span class=\"badge\"><span class=\"dot\"></span>Online &amp; Bereit</span>"
                + "<h1>HR Java Enterprise Bridge</h1>"
                + "<p>Dieser Hintergrund-Microservice verarbeitet SHA-256/SHA-512 Integritaets-Audits fuer <strong>HR Modular Cloud Systems</strong>.</p>"
                + "<div class=\"grid\">"
                + "<div class=\"box\"><div class=\"lbl\">Java Version</div><div class=\"val\">JDK " + javaVersion + "</div></div>"
                + "<div class=\"box\"><div class=\"lbl\">JVM Speicher</div><div class=\"val\">" + usedMemMb + " MB / " + maxMemMb + " MB</div></div>"
                + "</div>"
                + "<ul>"
                + "<li><code>GET /health</code> &ndash; JSON-Statusabfrage fuer den Plugin-Hub</li>"
                + "<li><code>POST /audit</code> &ndash; Datei-Integritaetspruefung (SHA-256 / SHA-512)</li>"
                + "</ul>"
                + "<div class=\"actions\">"
                + "<a class=\"btn primary\" href=\"" + appUrl + "\">Zur HR Modular Cloud (Port 3000)</a>"
                + "<a class=\"btn secondary\" href=\"/health\">JSON /health ansehen</a>"
                + "</div></div></body></html>";

        byte[] out = html.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "text/html; charset=utf-8");
        exchange.sendResponseHeaders(200, out.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(out);
        }
    }

    private static void handleHealth(HttpExchange exchange) throws IOException {
        String json = "{"
                + "\"service\":\"HR Java Enterprise Bridge\","
                + "\"status\":\"online\","
                + "\"javaVersion\":\"" + escape(System.getProperty("java.version")) + "\","
                + "\"timestamp\":\"" + Instant.now().toString() + "\""
                + "}";
        sendJson(exchange, 200, json);
    }

    private static void handleAudit(HttpExchange exchange) throws IOException {
        if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJson(exchange, 405, "{\"error\":\"Nur POST erlaubt\"}");
            return;
        }

        String body;
        try (InputStream is = exchange.getRequestBody()) {
            body = new String(is.readAllBytes(), StandardCharsets.UTF_8);
        }

        String fileName = extract(NAME_PATTERN, body, "(keine Datei gewaehlt)");
        String b64 = extract(B64_PATTERN, body, "");
        String requestedBy = extract(USER_PATTERN, body, "unbekannt");

        Runtime rt = Runtime.getRuntime();
        long usedMemMb = (rt.totalMemory() - rt.freeMemory()) / (1024 * 1024);

        if (b64.isEmpty()) {
            String json = "{"
                    + "\"status\":\"ready\","
                    + "\"engine\":\"Java " + escape(System.getProperty("java.version")) + "\","
                    + "\"jvmUsedMemoryMb\":" + usedMemMb + ","
                    + "\"message\":\"Java-Bridge aktiv. Waehle eine Datei fuer SHA-512 Integritaets-Audit.\","
                    + "\"timestamp\":\"" + Instant.now().toString() + "\""
                    + "}";
            sendJson(exchange, 200, json);
            return;
        }

        try {
            byte[] fileBytes = Base64.getDecoder().decode(b64);
            String sha256 = digestHex(fileBytes, "SHA-256");
            String sha512 = digestHex(fileBytes, "SHA-512");

            String json = "{"
                    + "\"status\":\"audited\","
                    + "\"engine\":\"Java " + escape(System.getProperty("java.version")) + "\","
                    + "\"fileName\":\"" + escape(fileName) + "\","
                    + "\"bytes\":" + fileBytes.length + ","
                    + "\"sha256\":\"" + sha256 + "\","
                    + "\"sha512\":\"" + sha512 + "\","
                    + "\"requestedBy\":\"" + escape(requestedBy) + "\","
                    + "\"jvmUsedMemoryMb\":" + usedMemMb + ","
                    + "\"auditedAt\":\"" + Instant.now().toString() + "\""
                    + "}";
            sendJson(exchange, 200, json);
        } catch (Exception ex) {
            sendJson(exchange, 500, "{\"error\":\"" + escape(ex.getMessage()) + "\"}");
        }
    }

    private static String digestHex(byte[] data, String algorithm) throws Exception {
        MessageDigest md = MessageDigest.getInstance(algorithm);
        byte[] hash = md.digest(data);
        StringBuilder sb = new StringBuilder(hash.length * 2);
        for (byte b : hash) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }

    private static String extract(Pattern pattern, String input, String fallback) {
        Matcher m = pattern.matcher(input);
        return m.find() ? m.group(1) : fallback;
    }

    private static String escape(String s) {
        if (s == null) return "";
        return s.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    private static String escapeHtml(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }

    private static void sendJson(HttpExchange exchange, int status, String json) throws IOException {
        byte[] out = json.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        exchange.sendResponseHeaders(status, out.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(out);
        }
    }
}
