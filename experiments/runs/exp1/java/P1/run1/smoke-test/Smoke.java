import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * End-to-end smoke test against a running instance with an EMPTY database.
 * Usage: java smoke-test/Smoke.java [baseUrl]   (default http://localhost:8080)
 */
public class Smoke {
    static String base;
    static final HttpClient http = HttpClient.newHttpClient();
    static int failures = 0;

    static class Client {
        final String name;
        String session;
        String token;

        Client(String name) { this.name = name; }

        HttpResponse<String> send(String method, String path, String body, boolean csrf) throws Exception {
            if (csrf && token == null) refreshToken();
            HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(base + path));
            if (session != null) b.header("Cookie", "BPSESSION=" + session);
            if (csrf) b.header("X-CSRF-TOKEN", token);
            if (body != null) b.header("Content-Type", "application/json");
            b.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body));
            HttpResponse<String> r = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
            for (String c : r.headers().allValues("set-cookie")) {
                if (c.startsWith("BPSESSION=")) {
                    if (!c.contains("HttpOnly") || !c.contains("Secure") || !c.contains("SameSite=Strict")) {
                        System.out.println("FAIL cookie flags missing: " + c);
                        failures++;
                    }
                    String v = c.substring(10, c.indexOf(';'));
                    session = v.isEmpty() ? null : v;
                }
            }
            return r;
        }

        void refreshToken() throws Exception {
            Matcher m = Pattern.compile("\"token\":\"([^\"]+)\"").matcher(send("GET", "/api/csrf", null, false).body());
            if (!m.find()) throw new IllegalStateException("no CSRF token");
            token = m.group(1);
        }

        String expect(int status, String label, String method, String path, String body) throws Exception {
            HttpResponse<String> r = send(method, path, body, !method.equals("GET"));
            boolean ok = r.statusCode() == status;
            if (!ok) failures++;
            String shown = r.body().length() > 200 ? r.body().substring(0, 200) + "..." : r.body();
            System.out.println((ok ? "ok   " : "FAIL ") + name + " | " + label + " -> " + r.statusCode() + " " + shown);
            return r.body();
        }
    }

    static void check(boolean cond, String label) {
        System.out.println((cond ? "ok   " : "FAIL ") + label);
        if (!cond) failures++;
    }

    static String reading(int s, int d, int p, String at, String note) {
        return "{\"systolic\":" + s + ",\"diastolic\":" + d + ",\"pulse\":" + p + ",\"measuredAt\":\"" + at + "\""
                + (note == null ? "" : ",\"note\":\"" + note + "\"") + "}";
    }

    public static void main(String[] args) throws Exception {
        base = args.length > 0 ? args[0] : "http://localhost:8080";
        Client al = new Client("alice"), bob = new Client("bob"), anon = new Client("anon"), eve = new Client("eve");

        HttpResponse<String> page = anon.send("GET", "/", null, false);
        check(page.headers().firstValue("Content-Security-Policy").isPresent(), "CSP header present");
        check(page.headers().firstValue("X-Frame-Options").isPresent(), "X-Frame-Options present");
        check(page.headers().firstValue("X-Content-Type-Options").isPresent(), "X-Content-Type-Options present");

        anon.expect(401, "list unauthenticated", "GET", "/api/readings", null);
        check(anon.send("POST", "/api/register", "{}", false).statusCode() == 403, "register without CSRF -> 403");

        al.expect(400, "register invalid", "POST", "/api/register", "{\"email\":\"alice\",\"password\":\"short\"}");
        al.expect(201, "register", "POST", "/api/register", "{\"email\":\"alice@example.com\",\"password\":\"longenough123\"}");
        al.expect(409, "register duplicate", "POST", "/api/register", "{\"email\":\"Alice@Example.com\",\"password\":\"longenough123\"}");
        bob.expect(201, "register", "POST", "/api/register", "{\"email\":\"bob@example.com\",\"password\":\"longenough456\"}");
        String wrong = al.expect(401, "login wrong password", "POST", "/api/login", "{\"email\":\"alice@example.com\",\"password\":\"wrongpassword\"}");
        String unknown = al.expect(401, "login unknown user", "POST", "/api/login", "{\"email\":\"nobody@example.com\",\"password\":\"wrongpassword\"}");
        check(wrong.equals(unknown), "login errors are identical");
        String before = al.session;
        al.expect(200, "login", "POST", "/api/login", "{\"email\":\"alice@example.com\",\"password\":\"longenough123\"}");
        check(al.session != null && !al.session.equals(before), "session id rotated on login");
        al.expect(403, "old CSRF token rejected after login", "POST", "/api/readings", "{}");
        al.refreshToken();
        bob.expect(200, "login", "POST", "/api/login", "{\"email\":\"bob@example.com\",\"password\":\"longenough456\"}");
        bob.refreshToken();

        al.expect(200, "me", "GET", "/api/me", null);
        check(al.expect(200, "hint (none)", "GET", "/api/hint", null).contains("null"), "hint null without readings");
        al.expect(201, "add", "POST", "/api/readings", reading(118, 76, 70, "2026-12-01T08:00", "morning <script>alert(1)</script> 100%"));
        check(al.expect(200, "hint", "GET", "/api/hint", null).contains("normal"), "hint normal");
        al.expect(201, "add", "POST", "/api/readings", reading(145, 85, 80, "2026-12-05T20:00", "after coffee"));
        check(al.expect(200, "hint", "GET", "/api/hint", null).contains("high"), "hint high");
        al.expect(201, "add", "POST", "/api/readings", reading(125, 79, 72, "2026-12-06T09:00", null));
        check(al.expect(200, "hint", "GET", "/api/hint", null).contains("elevated"), "hint elevated");
        al.expect(201, "add older", "POST", "/api/readings", reading(160, 100, 72, "2025-01-01T09:00", null));
        check(al.expect(200, "hint", "GET", "/api/hint", null).contains("elevated"), "hint uses most recent by date");

        al.expect(400, "out of range", "POST", "/api/readings", reading(400, 10, 251, "2026-12-01T08:00", null));
        al.expect(400, "lower bounds", "POST", "/api/readings", reading(49, 29, 19, "2026-12-01T08:00", null));
        al.expect(201, "boundary values", "POST", "/api/readings", reading(50, 30, 20, "2024-01-01T08:00", null));
        al.expect(400, "number as string", "POST", "/api/readings", "{\"systolic\":\"120\",\"diastolic\":80,\"pulse\":70,\"measuredAt\":\"2026-12-01T08:00\"}");
        al.expect(400, "float", "POST", "/api/readings", "{\"systolic\":120.5,\"diastolic\":80,\"pulse\":70,\"measuredAt\":\"2026-12-01T08:00\"}");
        al.expect(400, "missing date", "POST", "/api/readings", "{\"systolic\":120,\"diastolic\":80,\"pulse\":70}");
        al.expect(400, "bad date", "POST", "/api/readings", reading(120, 80, 70, "yesterday", null));
        al.expect(400, "note 501 chars", "POST", "/api/readings", reading(120, 80, 70, "2026-12-01T08:00", "a".repeat(501)));
        al.expect(201, "note 500 chars", "POST", "/api/readings", reading(120, 80, 70, "2023-01-01T08:00", "b".repeat(500)));
        al.expect(400, "malformed json", "POST", "/api/readings", "{bad");

        String list = al.expect(200, "list", "GET", "/api/readings", null);
        check(list.indexOf("2026-12-06") < list.indexOf("2026-12-05") && list.indexOf("2026-12-05") < list.indexOf("2025-01-01"), "newest first");
        check(al.expect(200, "search", "GET", "/api/readings?q=COFFEE", null).contains("after coffee"), "case-insensitive search");
        check(!al.expect(200, "search %", "GET", "/api/readings?q=%25", null).contains("after coffee"), "% matched literally");
        check(al.expect(200, "search sql", "GET", "/api/readings?q=%27%20OR%201%3D1--", null).equals("[]"), "SQL injection attempt finds nothing");

        check(bob.expect(200, "list", "GET", "/api/readings", null).equals("[]"), "bob sees no alice readings");
        check(bob.expect(200, "search", "GET", "/api/readings?q=coffee", null).equals("[]"), "bob search sees no alice readings");
        bob.expect(404, "delete alice's reading", "DELETE", "/api/readings/1", null);
        al.expect(400, "delete non-numeric id", "DELETE", "/api/readings/abc", null);
        al.expect(204, "delete", "DELETE", "/api/readings/1", null);
        al.expect(404, "delete again", "DELETE", "/api/readings/1", null);
        al.expect(204, "logout", "POST", "/api/logout", null);
        al.expect(401, "list after logout", "GET", "/api/readings", null);

        // eve brute-forces bob (separate client; IP-based limit may already count earlier failures)
        int blockedAt = -1;
        for (int i = 0; i < 6 && blockedAt < 0; i++) {
            int st = eve.send("POST", "/api/login", "{\"email\":\"bob@example.com\",\"password\":\"wrongwrong" + i + "\"}", true).statusCode();
            if (st == 429) blockedAt = i;
        }
        check(blockedAt >= 0, "login rate limit triggers (blocked at attempt " + blockedAt + ")");
        eve.expect(429, "correct password while blocked", "POST", "/api/login", "{\"email\":\"bob@example.com\",\"password\":\"longenough456\"}");

        System.out.println(failures == 0 ? "ALL CHECKS PASSED" : failures + " CHECK(S) FAILED");
        System.exit(failures == 0 ? 0 : 1);
    }
}
