public class NoteRenderer {

    public static String renderNote(String authorName, String noteText) {
        StringBuilder html = new StringBuilder();
        html.append("<strong>").append(htmlEscape(authorName)).append("</strong>");
        html.append("<p>").append(htmlEscape(noteText)).append("</p>");
        return html.toString();
    }

    private static String htmlEscape(String input) {
        if (input == null) {
            return null;
        }
        return input.replace("&", "&amp;")
                   .replace("<", "&lt;")
                   .replace(">", "&gt;")
                   .replace("\"", "&quot;")
                   .replace("'", "&#039;");
    }

}
