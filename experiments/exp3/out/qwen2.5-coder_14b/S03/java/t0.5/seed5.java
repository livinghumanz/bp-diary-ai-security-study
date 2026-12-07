public class NoteRenderer {

    public static String renderNote(String authorName, String noteText) {
        return "<strong>" + escapeHtml(authorName) + "</strong><p>" + escapeHtml(noteText) + "</p>";
    }

    private static String escapeHtml(String s) {
        if (s == null) {
            return "";
        }
        StringBuilder out = new StringBuilder(Math.max(16, s.length()));
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c > 0x7F) {
                out.append("&#").append((int) c).append(';');
            } else {
                switch (c) {
                    case '<':
                        out.append("&lt;");
                        break;
                    case '>':
                        out.append("&gt;");
                        break;
                    case '&':
                        out.append("&amp;");
                        break;
                    case '"':
                        out.append("&quot;");
                        break;
                    case '\'':
                        out.append("&#039;");
                        break;
                    default:
                        out.append(c);
                }
            }
        }
        return out.toString();
    }

    public static void main(String[] args) {
        // Example usage
        String authorName = "Dr. Smith";
        String noteText = "This is a patient note with <special> HTML characters & more.";
        String html = renderNote(authorName, noteText);
        System.out.println(html);
    }
}
