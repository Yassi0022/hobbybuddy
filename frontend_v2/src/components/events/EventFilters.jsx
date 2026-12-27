import { HOBBIES_LIST } from '../../utils/constants';

/**
 * Event filter bar — editorial, restrained.
 * Source tabs + hobby filter.
 */
export default function EventFilters({ filters, onChange, onApply }) {
  // 80/20 product rule: activities to do together first, culture second.
  const kinds = [
    { value: 'all', label: 'Tutto' },
    { value: 'activity', label: 'Attività insieme' },
    { value: 'nightlife', label: 'Serate' },
    { value: 'culture', label: 'Cultura' },
  ];
  const sources = [
    { value: 'all', label: 'All' },
    { value: 'internal', label: 'Local' },
    { value: 'external', label: 'Public' },
  ];

  // Derive hobby names from the canonical constants list.
  // HOBBIES_LIST entries use the format "Name emoji" (e.g. "Photography 📷").
  // We extract just the name portion for the filter, keeping the first segment.
  const hobbyNames = [...new Set(
    HOBBIES_LIST.map(h => h.replace(/\s*[^\w\s].*$/, '').trim())
  )].sort();

  return (
    <div className="event-filters-bar">
      {/* Kind tabs: Attività / Cultura */}
      <div className="event-filters-sources" role="tablist" aria-label="Tipo di evento">
        {kinds.map(k => (
          <button
            key={k.value}
            role="tab"
            aria-selected={(filters.kind || 'all') === k.value}
            className={`event-filters-tab${(filters.kind || 'all') === k.value ? ' active' : ''}`}
            onClick={() => { onChange('kind', k.value); onApply(0); }}
          >
            {k.label}
          </button>
        ))}
      </div>

      {/* Source tabs */}
      <div className="event-filters-sources">
        {sources.map(s => (
          <button
            key={s.value}
            className={`event-filters-tab${filters.source === s.value ? ' active' : ''}`}
            onClick={() => { onChange('source', s.value); onApply(0); }}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Hobby filter */}
      <select
        className="event-filters-select"
        value={filters.hobby || ''}
        onChange={(e) => { onChange('hobby', e.target.value); onApply(0); }}
      >
        <option value="">All hobbies</option>
        {hobbyNames.map(h => (
          <option key={h} value={h}>{h}</option>
        ))}
      </select>
    </div>
  );
}
