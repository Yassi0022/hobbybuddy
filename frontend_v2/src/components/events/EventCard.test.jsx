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
    expect(screen.getByText('Porta')).toBeInTheDocument();
    expect(screen.getByText(/Scarpe da corsa/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ci sono' })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/%|\d+ partecipanti/);
  });

  it('same structure and join button across kinds, Via Zona Città order', () => {
    const kinds = [
      { kind: 'activity', proposal: true, location: 'Foro Italico, Palermo' },
      { kind: 'nightlife', location: "Piazza Sant'Anna, Kalsa, Palermo" },
      { kind: 'culture', location: 'Real Albergo delle Povere, Corso Calatafimi 217, Palermo', priceLabel: 'da 8 €' },
    ];
    kinds.forEach((k, i) => {
      const { unmount } = render(<MemoryRouter><EventCard event={{ ...base, id: i + 1, ...k }} /></MemoryRouter>);
      const btn = screen.getByRole('button', { name: 'Ci sono' });
      expect(btn.className).toContain('hb-event-join-btn');
      expect(screen.getByText('Dove')).toBeInTheDocument();
      expect(screen.getByText('Dettagli')).toBeInTheDocument();
      expect(screen.getByText('Via')).toBeInTheDocument();
      expect(screen.getByText('Città')).toBeInTheDocument();
      const text = document.body.textContent;
      expect(text.indexOf('Via')).toBeLessThan(text.indexOf('Città'));
      if (k.location.split(',').length > 2) {
        expect(screen.getByText('Zona')).toBeInTheDocument();
        expect(text.indexOf('Via')).toBeLessThan(text.indexOf('Zona'));
        expect(text.indexOf('Zona')).toBeLessThan(text.indexOf('Città'));
      }
      unmount();
    });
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
