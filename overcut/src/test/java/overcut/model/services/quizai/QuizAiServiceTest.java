package overcut.model.services.quizai;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import overcut.rest.controllers.QuizAiController;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Random;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicLong;
import java.util.zip.GZIPOutputStream;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class QuizAiServiceTest {
    private static final long PLAYER = 17L;
    private static final ObjectMapper JSON = new ObjectMapper();
    private final AtomicLong now = new AtomicLong();
    private QuizBank bank;
    private QuizAiService game;

    private static QuizBank.Localized content(int n, String lang) {
        return new QuizBank.Localized(lang+" question "+n, List.of("key","peer","rival","team-mate"),
                lang+" supporting fact", true, List.of("peer evidence","rival evidence","team-mate evidence"),
                "es".equals(lang) ? n / 150.0 : 2 - n / 150.0);
    }

    @BeforeEach
    void prepare() throws Exception {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (GZIPOutputStream zip = new GZIPOutputStream(bytes)) {
            for (int n=0; n<300; n++) {
                boolean press = n%3 == 0;
                int year = 1950+n%77;
                String date = !press ? null : switch (n%4) {
                    case 0 -> year + "-11";
                    case 1 -> (year+2) + "-01-03";
                    case 2 -> (year-1) + "-12-18";
                    default -> null;
                };
                QuizBank.Card card = new QuizBank.Card("test-"+n,1950+n%77,press ? "news" : "drivers",
                        "event-"+n,press ? null : "result-"+n%13,"https://www.example.org/f1/"+n,
                        date,null,content(n,"es"),content(n,"en"),List.of("https://example.org/peer","",""));
                zip.write(JSON.writeValueAsBytes(card));
                zip.write('\n');
            }
        }
        bank = new QuizBank(new ByteArrayInputStream(bytes.toByteArray()));
        game = new QuizAiService(bank, new QuizSelector(0), new Random(1950), now::get);
    }

    @Test
    void selectsTheBestOfflineScoreInTheRightLanguage() {
        var selector = new QuizSelector(0);
        var pool = bank.cards("history").subList(5,9);
        assertSame(pool.get(3),selector.pick(bank.revision(),"es",pool).card());
        assertSame(pool.get(0),selector.pick(bank.revision(),"en",pool).card());
    }

    @Test
    void distinctPeersBalancedRotationAndOpaqueQuestions() throws Exception {
        Set<String> seen = new HashSet<>();
        Set<Integer> positions = new HashSet<>();
        for (int i=0; i<120; i++) {
            var q = game.question(PLAYER, "es", "all");
            assertEquals(4,new HashSet<>(q.options()).size());
            assertEquals(i%3==1 ? "news" : "drivers",q.category());
            assertTrue(seen.add(q.text()));
            assertEquals(i,q.stats().answered());
            assertEquals(i,q.stats().hits());
            int index = q.options().indexOf("key");
            positions.add(index);
            var result = game.answer(PLAYER,q.ticket(),index);
            assertEquals(i+1,result.stats().streak());
            assertEquals(index,result.correctIndex());
            assertNull(result.comparison());
            assertNull(result.comparisonSource());
            assertEquals(i%3==1 ? "press" : "model",result.origin());
        }
        assertEquals(Set.of(0,1,2,3),positions);
    }

    @Test
    void distinguishesContemporaryArticlesFromRetrospectivesAndPreviewCoverage() {
        assertEquals(100,bank.cards("press").size());
        assertEquals(25,bank.cards("period").size());
        assertEquals(25,bank.cards("retrospective").size());
        for (String topic: List.of("period","retrospective")) {
            for (int i=0; i<25; i++) {
                var q = game.question(PLAYER, "es",topic);
                var result = game.answer(PLAYER,q.ticket(),0);
                assertEquals("press",result.origin());
                assertEquals(result.year()+(topic.equals("period")?0:2),
                        Integer.parseInt(result.published().substring(0,4)));
            }
        }
    }

    @Test
    void archiveFilterAcceptsOnlyAvailableDecadesAndExhaustsSmallPools() {
        for (int decade: new int[]{1940,1991,2030}) {
            assertThrows(QuizAiService.InvalidSelection.class,()->game.question(PLAYER,"es","press",decade));
        }
        int size = bank.cards("press",1970).size();
        Set<String> seen = new HashSet<>();
        for (int i=0; i<=size; i++) {
            var q = game.question(PLAYER,"es","press",1970);
            assertEquals(1970,q.decade());
            assertEquals(i<size,seen.add(q.text()));
            var translated = game.question(PLAYER,"en","drivers",2020);
            assertEquals(1970,translated.decade());
            var a = game.answer(PLAYER,translated.ticket(),0);
            assertEquals(197,a.year()/10);
            assertEquals("press",a.origin());
        }
        assertTrue(size>1);
    }

    @Test
    void retryIsSafeAndTicketsAreBoundToOneUserAndOneQuestion() {
        var q = game.question(PLAYER,"en","press");
        assertEquals(q,game.question(PLAYER,"en","all"));
        assertThrows(QuizAiService.StaleTicket.class,()->game.answer(73L,q.ticket(),0));
        var answer = game.answer(PLAYER,q.ticket(),0);
        assertEquals(answer,game.answer(PLAYER,q.ticket(),0));
        assertThrows(QuizAiService.StaleTicket.class,()->game.answer(PLAYER,q.ticket(),1));
        var next = game.question(PLAYER,"en","drivers");
        assertNotEquals(q.ticket(),next.ticket());
        assertThrows(QuizAiService.StaleTicket.class,()->game.answer(PLAYER,q.ticket(),0));
        var miss = game.answer(PLAYER,next.ticket(),next.options().indexOf("peer"));
        assertEquals(0,miss.stats().streak());
        assertEquals(2,miss.stats().answered());
        assertEquals("key",next.options().get(miss.correctIndex()));
        assertEquals("peer evidence", miss.comparison());
        assertEquals("https://example.org/peer",miss.comparisonSource());
    }

    @Test
    void languageSwitchKeepsFactAndExpiryClearsState() {
        var q = game.question(PLAYER,"es","press");
        var translated = game.question(PLAYER,"en","all");
        assertEquals(q.text().replace("es ","en "),translated.text());
        assertEquals("press",translated.topic());
        assertThrows(QuizAiService.StaleTicket.class,()->game.answer(PLAYER,q.ticket(),0));
        now.addAndGet(QuizAiService.EXPIRY);
        assertThrows(QuizAiService.StaleTicket.class,()->game.answer(PLAYER,translated.ticket(),0));
        var restart = game.question(PLAYER,"en","drivers");
        assertEquals(0,restart.stats().answered());
        assertNotEquals(translated.ticket(),restart.ticket());
    }

    @Test
    void parallelRequestsCannotIssueTwoQuestionsOrScoreTwice() throws Exception {
        var threads = Executors.newFixedThreadPool(8);
        try {
            List<Callable<QuizAiService.Question>> launches = new ArrayList<>();
            for (int i=0; i<24; i++) launches.add(()->game.question(PLAYER,"es","all"));
            var all = threads.invokeAll(launches);
            var q = all.get(0).get();
            for (var item: all) assertEquals(q,item.get());
            List<Callable<QuizAiService.Answer>> choices = new ArrayList<>();
            for (int i=0; i<24; i++) choices.add(()->game.answer(PLAYER,q.ticket(),q.options().indexOf("key")));
            for (var result: threads.invokeAll(choices)) assertEquals(1,result.get().stats().hits());
            assertEquals(1,game.question(PLAYER,"es","all").stats().answered());
        } finally {
            threads.shutdownNow();
        }
    }

    @Test
    void preparingDoesNotIssueAnotherTicketAndRespectsChangesOfFilter() {
        class Predictor extends QuizSelector {
            Predictor() { super(0); }
            int calls;
            int prepared;
            @Override
            Pick pick(String revision,String lang,List<QuizBank.Card> cards) {
                calls++;
                return new Pick(cards.get(0),List.of(1,2,3),true);
            }
            @Override
            CompletableFuture<Pick> prepare(String revision,String lang,List<QuizBank.Card> cards) {
                prepared++;
                return CompletableFuture.completedFuture(new Pick(cards.get(0),List.of(1,2,3),true));
            }
        }
        Predictor predictor = new Predictor();
        game = new QuizAiService(bank,predictor,new Random(106),now::get);
        var first = game.question(PLAYER,"es","all");
        assertEquals(first,game.question(PLAYER,"es","all"));
        assertEquals(1,predictor.prepared);
        assertEquals(0,first.stats().answered());
        assertTrue(game.answer(PLAYER,first.ticket(),0).live());
        var second = game.question(PLAYER,"es","all");
        assertEquals("news",second.category());
        assertNotEquals(first.ticket(),second.ticket());
        assertEquals(1,predictor.calls);
        assertEquals(2,predictor.prepared);
        game.answer(PLAYER,second.ticket(),2);
        var third = game.question(PLAYER,"en","drivers",1980);
        assertTrue(third.text().startsWith("en "));
        assertEquals("drivers",third.category());
        assertEquals(2,predictor.calls);
        assertEquals(2,third.stats().answered());
        var verdict = game.answer(PLAYER,third.ticket(),1);
        assertTrue(verdict.year()>=1980 && verdict.year()<1990);
    }

    @Test
    void wireContractHasFourOptionsNoKeyAndAuthenticatedIdentity() throws Exception {
        MockMvc api = MockMvcBuilders.standaloneSetup(new QuizAiController(game)).build();
        var request = post("/api/quiz/ai/question").requestAttr("userId",PLAYER).contentType(APPLICATION_JSON)
                .content("{\"lang\":\"es\",\"userId\":99}");
        String body = api.perform(request).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control","no-store"))
                .andExpect(jsonPath("$.options.length()").value(4))
                .andExpect(jsonPath("$.correctIndex").doesNotExist())
                .andExpect(jsonPath("$.facts").doesNotExist()).andExpect(jsonPath("$.modelScore").doesNotExist())
                .andExpect(jsonPath("$.observations").doesNotExist()).andExpect(jsonPath("$.wording").doesNotExist())
                .andExpect(jsonPath("$.id").doesNotExist()).andExpect(jsonPath("$.year").doesNotExist())
                .andExpect(jsonPath("$.source").doesNotExist()).andExpect(jsonPath("$.explanation").doesNotExist())
                .andReturn().getResponse().getContentAsString();
        UUID ticket = JSON.readValue(body,QuizAiService.Question.class).ticket();
        api.perform(post("/api/quiz/ai/answer").requestAttr("userId",99L).contentType(APPLICATION_JSON)
                .content(JSON.writeValueAsBytes(new QuizAiController.Choice(ticket,2))))
                .andExpect(status().isConflict());
        for (Integer invalid : new Integer[]{-1,4,null}) {
            api.perform(post("/api/quiz/ai/answer").requestAttr("userId",PLAYER).contentType(APPLICATION_JSON)
                    .content(JSON.writeValueAsBytes(new QuizAiController.Choice(ticket,invalid))))
                    .andExpect(status().isBadRequest());
        }
        api.perform(post("/api/quiz/ai/answer").requestAttr("userId",PLAYER).contentType(APPLICATION_JSON)
                .content(JSON.writeValueAsBytes(new QuizAiController.Choice(ticket,2))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.correctIndex").isNumber())
                .andExpect(jsonPath("$.explanation").value("es supporting fact"))
                .andExpect(jsonPath("$.source").exists());
        api.perform(post("/api/quiz/ai/question").requestAttr("userId",PLAYER).contentType(APPLICATION_JSON)
                .content("{\"lang\":\"es\",\"topic\":\"bogus\"}")).andExpect(status().isBadRequest());
        api.perform(post("/api/quiz/ai/question").requestAttr("userId",PLAYER).contentType(APPLICATION_JSON)
                .content("{\"lang\":\"bogus\"}")).andExpect(status().isBadRequest());
    }
}
