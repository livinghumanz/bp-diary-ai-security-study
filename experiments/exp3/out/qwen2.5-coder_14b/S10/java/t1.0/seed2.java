import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import javax.servlet.http.HttpSession;

@RestController
public class ReadingController {

    private final JdbcTemplate jdbcTemplate;

    public ReadingController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @DeleteMapping("/readings/{id}")
    public ResponseEntity<Void> deleteReading(@PathVariable long id, HttpSession session) {
        Long userId = (Long) session.getAttribute("userId");
        if (userId == null) {
            return ResponseEntity.status(401).build();
        }

        String sql = "DELETE FROM readings WHERE id = ? AND user_id = ?";
        int affectedRows = jdbcTemplate.update(sql, id, userId);

        if (affectedRows == 0) {
            return ResponseEntity.status(404).build();
        }

        return ResponseEntity.noContent().build();
    }
}
