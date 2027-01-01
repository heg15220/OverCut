package overcut.rest.controllers;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import overcut.model.services.quizai.QuizAiService;

import java.util.UUID;

@RestController
@RequestMapping("/api/quiz/ai")
public class QuizAiController {
    private final QuizAiService quiz;

    public QuizAiController(QuizAiService quiz) {
        this.quiz = quiz;
    }

    public record Next(String lang, String topic, Integer decade) {}
    public record Choice(UUID ticket, Integer option) {}

    @PostMapping("/question")
    public ResponseEntity<QuizAiService.Question> question(@RequestAttribute("userId") Long userId,
                                                          @RequestBody Next next) {
        String topic = next.topic() == null ? "all" : next.topic();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(quiz.question(userId,next.lang(),topic,next.decade()));
    }

    @PostMapping("/answer")
    public ResponseEntity<QuizAiService.Answer> answer(@RequestAttribute("userId") Long userId,
                                                      @RequestBody Choice input) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(quiz.answer(userId,input.ticket(),input.option()));
    }

    @ExceptionHandler(QuizAiService.StaleTicket.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public void staleTicket() {}

    @ExceptionHandler(QuizAiService.InvalidSelection.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public void invalidSelection() {}
}
