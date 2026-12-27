import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import EventCard from './EventCard';
import EventFilters from './EventFilters';

const base = {
  id: 1, title: 'Corsa insieme al Foro Italico', description: 'Giro facile',
  hobbyCategory: 'Running', location: 'Foro Italico, Palermo', city: 'Palermo',
  date: '2027-01-02T09:00:00', participants: [], source: 'internal',
};

describe('EventCard activities/serate', () => {
  it('shows proposal facts without counters or percentages', () => {
    render(
      <MemoryRouter>
        <EventCard event={{
          ...base, kind: 'activity', proposal: true,
          levelLabel: 'Tutti i livelli', durationLabel: '~1 ora',
          bringLabel: 'Scarpe da corsa, acqua', priceLabel: 'Gratis',
          recurringLabel: 'Ogni sabato 9:00',
          meetingPoint: 'Ingresso Foro Italico, 9:00',
        }} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Cerca compagni')).toBeInTheDocument();
    expect(screen.getByText(/Tutti i livelli/)).toBeInTheDocument();
    expect(screen.getByText(/Porta: Scarpe da corsa/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Join event' })).toHaveClass('hb-event-join-btn');
    expect(screen.getByText(/Foro Italico · Palermo/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Ci sono|Via:|Zona:|Città:/);
    expect(document.body.textContent).not.toMatch(/%|\d+ partecipanti/);
  });

  it('labels nightlife as Serata', () => {
    render(
      <MemoryRouter>
        <EventCard event={{
          ...base, title: 'Aperitivo in Kalsa', kind: 'nightlife',
          levelLabel: '18+', priceLabel: 'Consumazione a scelta',
        }} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Serata')).toBeInTheDocument();
    expect(screen.getByText(/18\+/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Join event' })).toHaveClass('hb-event-join-btn');
  });

  it('culture card: same Join event button, Via Zona Città line, tickets secondary', () => {
    render(
      <MemoryRouter>
        <EventCard event={{
          ...base, title: 'Joan Miró', kind: 'culture', source: 'internal',
          location: 'Corso Calatafimi 217, Real Albergo delle Povere, Palermo',
          priceLabel: 'da 8 €', externalUrl: 'https://example.org/tickets',
        }} />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Corso Calatafimi 217 · Real Albergo delle Povere · Palermo/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Join event' })).toHaveClass('hb-event-join-btn');
    expect(screen.getByRole('link', { name: /Biglietti sul sito ufficiale/ })).toBeInTheDocument();
  });
});

describe('EventFilters kinds', () => {
  it('offers Attività, Serate, Cultura tabs', () => {
    render(<EventFilters filters={{ kind: 'all', source: 'all', hobby: '' }}
      onChange={() => {}} onApply={() => {}} />);
    expect(screen.getByRole('tab', { name: 'Attività insieme' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Serate' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Cultura' })).toBeInTheDocument();
  });
});
