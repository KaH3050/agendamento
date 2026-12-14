import { useEffect } from 'react'

const APP_NAME = 'Agendamento'

/** Sets the browser tab title, so each page can be told apart in tabs and history. */
export function useDocumentTitle(title: string | null) {
  useEffect(() => {
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME
  }, [title])
}
