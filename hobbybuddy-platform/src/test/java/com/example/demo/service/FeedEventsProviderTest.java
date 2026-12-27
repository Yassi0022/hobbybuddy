package com.example.demo.service;

import org.junit.jupiter.api.Test;
import java.util.List;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

class FeedEventsProviderTest {
    @Test
    void parsesIcalEvents() {
        String ical = "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:abc-1\r\n"
                + "SUMMARY:Allenamento running club\r\nDTSTART:20270105T190000\r\n"
                + "LOCATION:Foro Italico\\, Palermo\r\nURL:https://example.org/run\r\n"
                + "END:VEVENT\r\nEND:VCALENDAR";
        List<Map<String, String>> items = FeedEventsProvider.parseIcal(ical);
        assertEquals(1, items.size());
        assertEquals("Allenamento running club", items.get(0).get("title"));
        assertEquals("Foro Italico, Palermo", items.get(0).get("location"));
        assertNotNull(FeedEventsProvider.parseDate(items.get(0).get("date")));
    }

    @Test
    void parsesRssItems() {
        String rss = "<rss><channel><item><title>DJ set in Kalsa</title>"
                + "<link>https://example.org/dj</link><guid>dj-1</guid>"
                + "<pubDate>Fri, 08 Jan 2027 21:00:00 +0100</pubDate></item></channel></rss>";
        List<Map<String, String>> items = FeedEventsProvider.parseRss(rss);
        assertEquals(1, items.size());
        assertEquals("DJ set in Kalsa", items.get(0).get("title"));
        assertNotNull(FeedEventsProvider.parseDate(items.get(0).get("date")));
    }
}
