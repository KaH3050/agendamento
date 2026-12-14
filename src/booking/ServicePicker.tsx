import type { Service } from '../data/types'
import { formatDuration, formatPrice } from '../lib/format'

interface ServicePickerProps {
  services: Service[]
  selectedId: string | null
  onSelect: (serviceId: string) => void
}

/**
 * Native radio buttons, styled as rows. The browser gives us keyboard
 * support (arrow keys) and screen reader labels for free.
 */
export function ServicePicker({ services, selectedId, onSelect }: ServicePickerProps) {
  return (
    <fieldset className="choice-list">
      <legend className="visually-hidden">Serviço</legend>
      {services.map((service) => (
        <label key={service.id} className="choice">
          <input
            type="radio"
            name="service"
            value={service.id}
            checked={selectedId === service.id}
            onChange={() => onSelect(service.id)}
          />
          <span className="choice__name">{service.name}</span>
          <span className="choice__meta">{formatDuration(service.durationMin)}</span>
          <span className="choice__price">{formatPrice(service.priceCents)}</span>
        </label>
      ))}
    </fieldset>
  )
}
