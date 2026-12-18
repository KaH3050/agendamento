import type { Service } from '../data/types'
import { formatDuration, formatPrice } from '../lib/format'

interface ServicePickerProps {
  services: Service[]
  selectedId: string | null
  onSelect: (serviceId: string) => void
}

/**
 * The price board on the wall: big names, big prices. Each row is a native
 * radio button, so arrow keys and screen reader labels work for free.
 */
export function ServicePicker({ services, selectedId, onSelect }: ServicePickerProps) {
  return (
    <fieldset className="board">
      <legend className="visually-hidden">Serviço</legend>
      {services.map((service) => (
        <label key={service.id} className="board__row">
          <input
            type="radio"
            name="service"
            value={service.id}
            checked={selectedId === service.id}
            onChange={() => onSelect(service.id)}
          />
          <span className="board__name">{service.name}</span>
          <span className="board__time">{formatDuration(service.durationMin)}</span>
          <span className="board__price">{formatPrice(service.priceCents)}</span>
        </label>
      ))}
    </fieldset>
  )
}
