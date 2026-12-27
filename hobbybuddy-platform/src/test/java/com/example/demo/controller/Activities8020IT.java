package com.example.demo.controller;

import com.example.demo.model.Event;
import com.example.demo.repository.EventRepository;
import com.example.demo.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDateTime;
import java.util.ArrayList;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * 80/20 events rethink: activities first, culture capped in the mixed
 * feed, archived excess never lists, weekly proposals roll forward.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class Activities8020IT {

    @Autowired MockMvc mockMvc;
    @Autowired EventRepository eventRepository;
    @Autowired UserRepository userRepository;

    @BeforeEach
    void setUp() {
        eventRepository.deleteAll();
        userRepository.deleteAll();
    }

    private Event save(String title, String kind, String externalId, LocalDateTime date) {
        Event e = new Event();
        e.setTitle(title);
        e.setDescription("desc");
        e.setHobbyCategory("Social");
        e.setLocation("Palermo");
        e.setCity("Palermo");
        e.setDate(date);
        e.setMaxParticipants(20);
        e.setKind(kind);
        e.setExternalId(externalId);
        e.setParticipants(new ArrayList<>());
        return eventRepository.save(e);
    }

    @Test
    void mixedFeedIsActivitiesFirstAndCultureCapped() throws Exception {
        for (int i = 0; i < 16; i++) {
            save("Attivita " + i, "activity", "proposal:pa-test-" + i,
                    LocalDateTime.now().plusDays(2 + i));
        }
        for (int i = 0; i < 6; i++) {
            save("Concerto " + i, "culture", "seed:test-culture-" + i,
                    LocalDateTime.now().plusDays(1 + i));
        }
        String body = mockMvc.perform(get("/api/events").param("city", "Palermo")
                        .param("size", "30"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.events[0].kind").value("activity"))
                .andReturn().getResponse().getContentAsString();
        long culture = body.split("\"kind\":\"culture\"", -1).length - 1;
        assertEquals(2, culture, "16 activities allow at most 2 culture cards (80/10/10)");
        assertFalse(body.contains("participantCount"));
    }

    @Test
    void kindFilterAndArchivedHidden() throws Exception {
        save("Corsa insieme", "activity", "proposal:pa-corsa",
                LocalDateTime.now().plusDays(3));
        Event archived = save("Macbeth archiviato", "culture", "seed:test-archived",
                LocalDateTime.now().plusDays(2));
        archived.setArchived(true);
        eventRepository.save(archived);
        save("Mostra tenuta", "culture", "seed:test-kept",
                LocalDateTime.now().plusDays(4));

        mockMvc.perform(get("/api/events").param("city", "Palermo")
                        .param("kind", "activity"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.events.length()").value(1))
                .andExpect(jsonPath("$.events[0].proposal").value(true));
        mockMvc.perform(get("/api/events").param("city", "Palermo")
                        .param("kind", "culture"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.events.length()").value(1))
                .andExpect(jsonPath("$.events[0].title").value("Mostra tenuta"));
        mockMvc.perform(get("/api/events/" + archived.getId()))
                .andExpect(status().isNotFound());
    }

    @Test
    void pastWeeklyProposalRollsToNextWeek() throws Exception {
        Event proposal = save("Corsa settimanale", "activity", "proposal:pa-roll",
                LocalDateTime.now().minusDays(3));
        mockMvc.perform(get("/api/events").param("city", "Palermo"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.events[0].title").value("Corsa settimanale"));
        Event rolled = eventRepository.findById(proposal.getId()).orElseThrow();
        assertTrue(rolled.getDate().isAfter(LocalDateTime.now()));
        assertTrue(rolled.getDate().isBefore(LocalDateTime.now().plusDays(8)));
    }
}
