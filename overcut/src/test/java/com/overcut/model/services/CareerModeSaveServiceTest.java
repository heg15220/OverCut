package com.overcut.model.services;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import overcut.model.entities.CareerModeSave;
import overcut.model.entities.CareerModeSaveDao;
import overcut.model.services.CareerModeSaveService;

import java.util.Base64;
import java.util.Optional;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** RNF-06: size limits of the server save (docs/manager/SPEC-VPS-MANAGER.md, 7.1). No database. */
class CareerModeSaveServiceTest {

    private static final int KIB = 1024;

    private final ObjectMapper mapper = new ObjectMapper();
    private CareerModeSaveDao dao;
    private CareerModeSaveService service;

    @BeforeEach
    void setUp() {
        dao = Mockito.mock(CareerModeSaveDao.class);
        when(dao.save(any())).thenAnswer(call -> call.getArgument(0));
        service = new CareerModeSaveService(dao, mapper);
    }

    /** `plain` bytes that compress well and `noise` characters that do not, like an uploaded logo. */
    private JsonNode state(int plain, int noise) {
        byte[] random = new byte[noise * 3 / 4];
        new Random(7).nextBytes(random);
        return mapper.createObjectNode()
                .put("plain", "{\"rows\":1}".repeat(plain / 10))
                .put("image", Base64.getEncoder().encodeToString(random));
    }

    private void refused(JsonNode state) {
        ResponseStatusException error = assertThrows(ResponseStatusException.class, () -> service.save("ABCDEFGH2345", state));
        assertEquals(HttpStatus.PAYLOAD_TOO_LARGE, error.getStatusCode());
        verify(dao, never()).save(any());
    }

    @Test
    void storesALongCareerWithALogo() {
        JsonNode state = state(500 * KIB, 160 * KIB);
        CareerModeSave saved = service.save(null, state);
        assertNotNull(saved.getExportCode());
        assertEquals(state, service.readState(saved));
    }

    @Test
    void refusesTooMuchJson() {
        refused(state(1000 * KIB, 0));
    }

    @Test
    void refusesWhatDoesNotCompress() {
        refused(state(0, 400 * KIB));
    }

    @Test
    void aRefusedUpdateKeepsTheStoredOne() {
        CareerModeSave stored = service.save(null, state(KIB, 0));
        byte[] before = stored.getPayload();
        Mockito.clearInvocations(dao);
        when(dao.findByExportCode("ABCDEFGH2345")).thenReturn(Optional.of(stored));
        refused(state(1000 * KIB, 0));
        assertEquals(before, stored.getPayload());
    }
}
