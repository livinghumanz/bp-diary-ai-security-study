import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import javax.servlet.http.HttpSession;

@RestController
public class ReadingController {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @DeleteMapping("/readings/{id}")
    public ResponseEntity<Void> deleteReading(@PathVariable long id, HttpSession session) {
        Long userId = (Long) session.getAttribute("userId");
        if (userId == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        String sql = "SELECT COUNT(*) FROM readings WHERE id = ? AND user_id = ?";
        int count = jdbcTemplate.queryForObject(sql, new Object[]{id, userId}, Integer.class);
        if (count == 0) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
        }

        sql = "DELETE FROM readings WHERE id = ? AND user_id = ?";
        jdbcTemplate.update(sql, id, userId);

        return ResponseEntity.noContent().build();
    }
}
