import {useState} from 'react'
import './FinanceDisclosure.css'

export default function FinanceDisclosure({label, children}) {
  const [opened, setOpened] = useState(false)
  return <details className="finance-disclosure" onToggle={event => {
    if (event.currentTarget.open) setOpened(true)
  }}>
    <summary>{label}</summary>
    {opened && <div className="finance-disclosure-content">{children}</div>}
  </details>
}
