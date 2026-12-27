package com.example.demo.service;

import com.example.demo.model.Event;
import com.example.demo.model.ExternalApiUsage;
import com.example.demo.repository.EventRepository;
import com.example.demo.repository.ExternalApiUsageRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.boot.web.client.RestTemplateBuilder;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/**
 * JamBase adapter stays inert without a key, enforces the persisted
 * 800/month internal cap, and upserts synced concerts with attribution.
 */
@ExtendWith(MockitoExtension.class)
class JamBaseProviderTest {

    @Mock EventRepository eventRepository;
    @Mock ExternalApiUsageRepository usageRepository;

    private JamBaseProvider provider;

    @BeforeEach
    void setUp() {
        provider = new JamBaseProvider(new RestTemplateBuilder(), eventRepository, usageRepository);
        ReflectionTestUtils.setField(provider, "monthlyCap", 800);
    }

    @Test
    void inertWithoutKey() {
        ReflectionTestUtils.setField(provider, "apiKey", "");
        assertFalse(provider.isConfigured());
        assertTrue(provider.searchEvents("Palermo", null, 12).isEmpty());
        verifyNoInteractions(eventRepository, usageRepository);
    }

    @Test
    void capBlocksAt800() {
        when(usageRepository.findById(any())).thenReturn(
                Optional.of(new ExternalApiUsage("jambase", "2027-01", 800)));
        assertFalse(provider.reserveCall());
        verify(usageRepository, never()).save(any());
    }

    @Test
    void reserveCallIncrementsBelowCap() {
        when(usageRepository.findById(any())).thenReturn(
                Optional.of(new ExternalApiUsage("jambase", "2027-01", 799)));
        assertTrue(provider.reserveCall());
        ArgumentCaptor<ExternalApiUsage> captor = ArgumentCaptor.forClass(ExternalApiUsage.class);
        verify(usageRepository).save(captor.capture());
        assertEquals(800, captor.getValue().getCalls());
    }

    @Test
    void upsertStoresAttributionMeetingPointAndPrice() {
        when(eventRepository.findByExternalId("jambase:123")).thenReturn(Optional.empty());
        Map<String, Object> data = Map.of(
                "identifier", "jambase:123",
                "name", "Live at Politeama",
                "url", "https://www.jambase.com/show/example",
                "startDate", LocalDateTime.now().plusDays(10).withNano(0).toString(),
                "eventStatus", "scheduled",
                "x-genre", "rock",
                "location", Map.of(
                        "name", "Teatro Politeama",
                        "address", Map.of("addressLocality", "Palermo", "streetAddress", "Via Turati 2")),
                "offers", List.of(Map.of(
                        "url", "https://tickets.example/1",
                        "priceSpecification", Map.of("minPrice", 25, "priceCurrency", "EUR"))));
        assertTrue(provider.upsert(data, "Palermo"));
        ArgumentCaptor<Event> captor = ArgumentCaptor.forClass(Event.class);
        verify(eventRepository).save(captor.capture());
        Event saved = captor.getValue();
        assertEquals("JamBase", saved.getSourceName());
        assertEquals("Dati evento forniti da JamBase", saved.getAttribution());
        assertEquals("da 25 €", saved.getPriceLabel());
        assertEquals("https://tickets.example/1", saved.getExternalUrl());
        assertTrue(saved.getMeetingPoint().contains("Teatro Politeama"));
        assertEquals("Palermo", saved.getCity());
        assertNull(saved.getCreatedBy());
    }

    @Test
    void upsertSkipsCancelledAndPast() {
        Map<String, Object> cancelled = Map.of(
                "identifier", "jambase:9", "name", "Nope",
                "startDate", LocalDateTime.now().plusDays(3).toString(),
                "eventStatus", "cancelled");
        assertFalse(provider.upsert(cancelled, "Palermo"));
        Map<String, Object> past = Map.of(
                "identifier", "jambase:10", "name", "Old",
                "startDate", LocalDateTime.now().minusDays(3).toString(),
                "eventStatus", "scheduled");
        assertFalse(provider.upsert(past, "Palermo"));
        verify(eventRepository, never()).save(any());
    }
}
