package overcut.model.services.quizai;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.*;

class QuizAiBankTest {
    @Test
    void shippedResourceServesEveryCombinationOfDecadeLanguageAndTopic() throws Exception {
        var bank = new QuizBank();
        assertTrue(bank.revision().matches("[0-9a-f]{64}"));
        assertTrue(bank.cards("history").size() >= 30_000);
        assertTrue(bank.cards("press").size() >= 2_300);
        Set<Integer> seasons = IntStream.rangeClosed(1950,2026).boxed().collect(Collectors.toSet());
        assertTrue(bank.cards("period").stream().map(QuizBank.Card::year).collect(Collectors.toSet())
                .containsAll(seasons));
        assertTrue(bank.cards("retrospective").stream().allMatch(card ->
                card.year() < Integer.parseInt(card.published().substring(0,4))));
        var game = new QuizAiService(bank,new QuizSelector(0));
        long player = 0;
        for (String lang : List.of("es","en")) {
            if (QuizBank.calibrated()) {
                assertEquals(10,bank.cards("history").stream().map(c -> c.local(lang).modelScore())
                        .distinct().limit(10).count());
            } else {
                assertTrue(bank.cards("history").stream().allMatch(c ->
                        c.local(lang).modelScore() == 0 && !c.local(lang).generated()));
            }
            for (int decade = 1950; decade<=2020; decade+=10) {
                for (String topic : List.of("all","press","period","retrospective","race","drivers",
                        "teams","technology","titles","stories")) {
                    var q = game.question(++player,lang,topic,decade);
                    var answer = game.answer(player,q.ticket(),0);
                    assertEquals(4,q.options().size());
                    assertEquals(decade/10,answer.year()/10);
                    if (topic.equals("all")) {
                        assertEquals(QuizBank.calibrated() ? "model" : "history",answer.origin(),lang+decade);
                    }
                    if (topic.equals("period") || topic.equals("retrospective")) {
                        assertEquals("press",answer.origin());
                        assertNotNull(answer.published());
                    }
                }
            }
        }
    }
}
