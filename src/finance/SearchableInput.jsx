import {useEffect,useId,useRef,useState} from 'react'
import {filterTypeaheadOptions} from './typeahead.js'

export default function SearchableInput({ value, onChange, onBlur, options, ariaLabel, placeholder, style }) {
  const listId = useId()
  const rootRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [filtering, setFiltering] = useState(false)
  const filtered = filterTypeaheadOptions(options, filtering ? value : '')

  useEffect(() => {
    const close = event => { if (!rootRef.current?.contains(event.target)) setOpen(false) }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  return (
    <div ref={rootRef} style={{ position: 'relative' }}>
      <input
        id={listId}
        autoComplete="off"
        aria-controls={open ? listId+'-options' : undefined}
        aria-label={ariaLabel}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        value={value}
        onChange={event => { onChange(event); setFiltering(true); setOpen(true) }}
        onFocus={event => { setFiltering(false); setOpen(true); event.currentTarget.select() }}
        onBlur={event => { window.setTimeout(() => onBlur?.(event), 0) }}
        onKeyDown={event => {
          if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false) }
          if (event.key === 'Tab' || event.key === 'Enter') setOpen(false)
          if (event.key === 'ArrowDown') setOpen(true)
        }}
        placeholder={placeholder}
        style={style}
      />
      {open && <div id={listId+'-options'} role="listbox" aria-labelledby={listId} style={{
        position: 'absolute', zIndex: 40, top: 'calc(100% + 5px)', left: 0, right: 0,
        maxHeight: 210, overflowY: 'auto', padding: 5, borderRadius: 9,
        background: 'var(--card-bg, #202020)', border: '1px solid rgba(255,255,255,.16)',
        boxShadow: '0 12px 30px rgba(0,0,0,.5)',
      }}>
        {filtered.length ? filtered.map(option => <button key={option} type="button" role="option"
          aria-selected={option.toLocaleLowerCase() === String(value || '').toLocaleLowerCase()}
          onPointerDown={event => event.preventDefault()}
          onClick={() => { onChange({ target: { value: option } }); setFiltering(false); setOpen(false) }}
          style={{ width: '100%', border: 0, borderRadius: 6, padding: '9px 10px', background: 'transparent', color: '#F7F6F2', textAlign: 'left', cursor: 'pointer', font: 'inherit', fontSize: 13 }}>
          {option}
        </button>) : <div style={{ padding: '9px 10px', color: '#888884', fontSize: 12 }}>No saved matches. Your typed value can still be saved.</div>}
      </div>}
    </div>
  )
}
