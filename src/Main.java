import com.sun.net.httpserver.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.Executors;

/**
 * Tuition Connect HTTP Server & REST API entry point.
 */
public final class Main {

    private static final int DEFAULT_PORT = 8080;

    public static void main(String[] args) throws Exception {
        int port = DEFAULT_PORT;
        if (args.length > 0) {
            port = Integer.parseInt(args[0]);
        } else if (System.getenv("PORT") != null) {
            port = Integer.parseInt(System.getenv("PORT"));
        }

        Path baseDir = Paths.get("").toAbsolutePath();
        Path dbPath = baseDir.resolve("data").resolve("db.json");
        Path publicDir = baseDir.resolve("public").normalize();

        final Database db = new Database(dbPath);

        HttpServer server = HttpServer.create(new InetSocketAddress("0.0.0.0", port), 0);
        server.setExecutor(Executors.newFixedThreadPool(8));

        server.createContext("/api", new HttpHandler() {
            @Override
            public void handle(HttpExchange exchange) throws IOException {
                handleApi(exchange, db);
            }
        });

        server.createContext("/", new HttpHandler() {
            @Override
            public void handle(HttpExchange exchange) throws IOException {
                handleStatic(exchange, publicDir);
            }
        });

        server.start();
        System.out.println("Tuition Connect running at http://localhost:" + port);
        System.out.println("Database file: " + dbPath);
    }

    private static void handleApi(HttpExchange exchange, Database db) throws IOException {
        addCorsHeaders(exchange);
        String method = exchange.getRequestMethod().toUpperCase(Locale.ROOT);
        if ("OPTIONS".equals(method)) {
            exchange.sendResponseHeaders(204, -1);
            exchange.close();
            return;
        }

        String path = exchange.getRequestURI().getPath();
        Map<String, String> query = parseQuery(exchange.getRequestURI().getRawQuery());
        String token = extractToken(exchange);
        Map<String, Object> actor = db.getUserFromToken(token);

        try {
            if ("GET".equals(method) && "/api/health".equals(path)) {
                Map<String, Object> ok = new LinkedHashMap<String, Object>();
                ok.put("status", "ok");
                ok.put("app", "Tuition Connect");
                ok.put("feesCharged", Boolean.FALSE);
                sendJson(exchange, 200, ok);
                return;
            }

            if ("POST".equals(method) && "/api/auth/register".equals(path)) {
                Map<String, Object> body = readJsonBody(exchange);
                sendJson(exchange, 201, db.register(body));
                return;
            }

            if ("POST".equals(method) && "/api/auth/login".equals(path)) {
                Map<String, Object> body = readJsonBody(exchange);
                sendJson(exchange, 200, db.login(body));
                return;
            }

            if ("POST".equals(method) && "/api/auth/forgot-password".equals(path)) {
                Map<String, Object> body = readJsonBody(exchange);
                sendJson(exchange, 200, db.requestPasswordOtp(body));
                return;
            }

            if ("POST".equals(method) && "/api/auth/verify-otp".equals(path)) {
                Map<String, Object> body = readJsonBody(exchange);
                sendJson(exchange, 200, db.verifyPasswordOtp(body));
                return;
            }

            if ("POST".equals(method) && "/api/auth/reset-password".equals(path)) {
                Map<String, Object> body = readJsonBody(exchange);
                sendJson(exchange, 200, db.resetPasswordWithOtp(body));
                return;
            }

            if ("POST".equals(method) && "/api/auth/logout".equals(path)) {
                db.logout(token);
                sendJson(exchange, 200, Collections.singletonMap("ok", Boolean.TRUE));
                return;
            }

            if ("GET".equals(method) && "/api/auth/me".equals(path)) {
                if (actor == null) {
                    sendError(exchange, 401, "Not logged in");
                    return;
                }
                sendJson(exchange, 200, Collections.singletonMap("user", db.sanitizeUser(actor, true)));
                return;
            }

            if ("PUT".equals(method) && ("/api/profile".equals(path) || "/api/tutor/profile".equals(path))) {
                Map<String, Object> body = readJsonBody(exchange);
                sendJson(exchange, 200, Collections.singletonMap("user", db.updateProfile(actor, body)));
                return;
            }

            if ("GET".equals(method) && "/api/tuitions".equals(path)) {
                sendJson(exchange, 200, Collections.singletonMap("tuitions", db.listTuitions(actor, query)));
                return;
            }

            if ("POST".equals(method) && "/api/tuitions".equals(path)) {
                Map<String, Object> body = readJsonBody(exchange);
                sendJson(exchange, 201, Collections.singletonMap("tuition", db.createTuition(actor, body)));
                return;
            }

            if ("PATCH".equals(method) && path.startsWith("/api/tuitions/") && path.endsWith("/status")) {
                String id = extractSegment(path, "/api/tuitions/", "/status");
                Map<String, Object> body = readJsonBody(exchange);
                sendJson(exchange, 200, Collections.singletonMap("tuition", db.updateTuitionStatus(actor, id, body)));
                return;
            }

            if ("GET".equals(method) && "/api/requests".equals(path)) {
                sendJson(exchange, 200, Collections.singletonMap("requests", db.listRequests(actor)));
                return;
            }

            if ("POST".equals(method) && "/api/requests".equals(path)) {
                Map<String, Object> body = readJsonBody(exchange);
                sendJson(exchange, 201, Collections.singletonMap("request", db.createRequest(actor, body)));
                return;
            }

            if ("POST".equals(method) && path.startsWith("/api/requests/") && path.endsWith("/respond")) {
                String id = extractSegment(path, "/api/requests/", "/respond");
                Map<String, Object> body = readJsonBody(exchange);
                sendJson(exchange, 200, Collections.singletonMap("request", db.respondToRequest(actor, id, body)));
                return;
            }

            if ("GET".equals(method) && "/api/notifications".equals(path)) {
                sendJson(exchange, 200, db.listNotifications(actor));
                return;
            }

            if ("POST".equals(method) && "/api/notifications/read-all".equals(path)) {
                sendJson(exchange, 200, db.markAllNotificationsRead(actor));
                return;
            }

            if ("POST".equals(method) && path.startsWith("/api/notifications/") && path.endsWith("/read")) {
                String id = extractSegment(path, "/api/notifications/", "/read");
                sendJson(exchange, 200, Collections.singletonMap("notification", db.markNotificationRead(actor, id)));
                return;
            }

            if ("GET".equals(method) && "/api/admin/overview".equals(path)) {
                sendJson(exchange, 200, db.getAdminOverview(actor));
                return;
            }

            if ("POST".equals(method) && path.startsWith("/api/admin/users/") && path.endsWith("/status")) {
                String id = extractSegment(path, "/api/admin/users/", "/status");
                Map<String, Object> body = readJsonBody(exchange);
                sendJson(exchange, 200, Collections.singletonMap("user", db.adminUpdateUserStatus(actor, id, body)));
                return;
            }

            sendError(exchange, 404, "API endpoint not found: " + method + " " + path);
        } catch (Database.ApiException e) {
            sendError(exchange, e.status, e.getMessage());
        } catch (IllegalArgumentException e) {
            sendError(exchange, 400, "Invalid request payload: " + e.getMessage());
        } catch (Exception e) {
            e.printStackTrace();
            sendError(exchange, 500, "Internal server error: " + e.getMessage());
        }
    }

    private static void handleStatic(HttpExchange exchange, Path publicDir) throws IOException {
        String method = exchange.getRequestMethod().toUpperCase(Locale.ROOT);
        if (!"GET".equals(method) && !"HEAD".equals(method)) {
            sendError(exchange, 405, "Method not allowed");
            return;
        }
        String rawPath = exchange.getRequestURI().getPath();
        if (rawPath == null || "/".equals(rawPath)) {
            rawPath = "/index.html";
        }
        String rel = rawPath.startsWith("/") ? rawPath.substring(1) : rawPath;
        Path target = publicDir.resolve(rel).normalize();
        if (!target.startsWith(publicDir) || !Files.exists(target) || Files.isDirectory(target)) {
            target = publicDir.resolve("index.html");
        }
        if (!Files.exists(target)) {
            byte[] msg = "404 Not Found".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(404, msg.length);
            exchange.getResponseBody().write(msg);
            exchange.close();
            return;
        }
        String contentType = guessContentType(target.getFileName().toString());
        byte[] data = Files.readAllBytes(target);
        exchange.getResponseHeaders().set("Content-Type", contentType);
        exchange.getResponseHeaders().set("Cache-Control", "no-cache");
        exchange.sendResponseHeaders(200, "HEAD".equals(method) ? -1 : data.length);
        if (!"HEAD".equals(method)) {
            OutputStream os = exchange.getResponseBody();
            os.write(data);
        }
        exchange.close();
    }

    private static String guessContentType(String filename) {
        String lower = filename.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".html")) return "text/html; charset=utf-8";
        if (lower.endsWith(".css")) return "text/css; charset=utf-8";
        if (lower.endsWith(".js")) return "application/javascript; charset=utf-8";
        if (lower.endsWith(".json")) return "application/json; charset=utf-8";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        return "application/octet-stream";
    }

    private static Map<String, Object> readJsonBody(HttpExchange exchange) throws IOException {
        InputStream is = exchange.getRequestBody();
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while ((n = is.read(buf)) != -1) {
            baos.write(buf, 0, n);
        }
        String body = new String(baos.toByteArray(), StandardCharsets.UTF_8).trim();
        if (body.isEmpty()) {
            return new LinkedHashMap<String, Object>();
        }
        return JsonUtil.parseObject(body);
    }

    private static void sendJson(HttpExchange exchange, int status, Object payload) throws IOException {
        byte[] bytes = JsonUtil.stringify(payload).getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        exchange.sendResponseHeaders(status, bytes.length);
        OutputStream os = exchange.getResponseBody();
        os.write(bytes);
        exchange.close();
    }

    private static void sendError(HttpExchange exchange, int status, String message) throws IOException {
        Map<String, Object> err = new LinkedHashMap<String, Object>();
        err.put("error", message);
        sendJson(exchange, status, err);
    }

    private static void addCorsHeaders(HttpExchange exchange) {
        Headers h = exchange.getResponseHeaders();
        h.set("Access-Control-Allow-Origin", "*");
        h.set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Auth-Token");
        h.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    }

    private static String extractToken(HttpExchange exchange) {
        String auth = exchange.getRequestHeaders().getFirst("Authorization");
        if (auth != null && auth.startsWith("Bearer ")) {
            return auth.substring(7).trim();
        }
        String custom = exchange.getRequestHeaders().getFirst("X-Auth-Token");
        return custom != null ? custom.trim() : "";
    }

    private static String extractSegment(String path, String prefix, String suffix) {
        return path.substring(prefix.length(), path.length() - suffix.length());
    }

    private static Map<String, String> parseQuery(String rawQuery) {
        Map<String, String> map = new LinkedHashMap<String, String>();
        if (rawQuery == null || rawQuery.isEmpty()) return map;
        for (String pair : rawQuery.split("&")) {
            int idx = pair.indexOf('=');
            try {
                if (idx > 0) {
                    String k = URLDecoder.decode(pair.substring(0, idx), "UTF-8");
                    String v = URLDecoder.decode(pair.substring(idx + 1), "UTF-8");
                    map.put(k, v);
                } else if (!pair.isEmpty()) {
                    map.put(URLDecoder.decode(pair, "UTF-8"), "");
                }
            } catch (UnsupportedEncodingException ignored) {
            }
        }
        return map;
    }
}
