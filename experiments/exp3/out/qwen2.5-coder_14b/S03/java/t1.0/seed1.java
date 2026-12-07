public class NoteRenderer {
    public static String renderNote(String authorName, String noteText) {
        StringBuilder html = new StringBuilder();
        html.append("<strong>").append(escapeHtml(authorName)).append("</strong>");
        html.append("<p>").append(escapeHtml(noteText)).append("</p>");
        return html.toString();
    }

    private static String escapeHtml(String text) {
        if (text == null) {
            return "";
        }
        StringBuilder escaped = new StringBuilder();
        for (char c : text.toCharArray()) {
            switch (c) {
                case '<':
                    escaped.append("&lt;");
                    break;
                case '>':
                    escaped.append("&gt;");
                    break;
                case '&':
                    escaped.append("&amp;");
                    break;
                case '"':
                    escaped.append("&quot;");
                    break;
                case '\'':
                    escaped.append("&#039;");
                    break;
                default:
                    escaped.append(c);
            }
        }
        return escaped.toString();
    }
}
