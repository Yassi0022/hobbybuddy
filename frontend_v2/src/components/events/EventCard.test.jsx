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
    expect(screen.getByRole('button', { name: 'Ci sono' })).toHaveClass('hb-event-join-btn');
    expect(screen.getByText(/Via: Foro Italico/)).toBeInTheDocument();
    expect(screen.getByText(/Città: Palermo/)).toBeInTheDocument();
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
    expect(screen.getByRole('button', { name: 'Ci sono' })).toHaveClass('hb-event-join-btn');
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
