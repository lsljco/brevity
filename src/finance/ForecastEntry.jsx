import {useId, useRef, useState, useLayoutEffect} from 'react'
import {createPortal} from 'react-dom'
import {transactionDescription, transactionVisibleName} from './transactionList.js'
import {fmtMoney} from './projection.js'

function Preview({anchor,id,children}){
  const ref=useRef(null)
  useLayoutEffect(()=>{
    const el=ref.current
    const place=()=>{
      const r=anchor.current.getBoundingClientRect()
      const above=r.top-el.offsetHeight-8
      el.style.left=Math.max(8,Math.min(innerWidth-el.offsetWidth-8,r.left+(r.width-el.offsetWidth)/2))+'px'
      el.style.top=Math.max(8,Math.min(innerHeight-el.offsetHeight-8,above>=8?above:r.bottom+8))+'px'
    }
    place()
    window.addEventListener('resize',place)
    window.addEventListener('scroll',place,true)
    return ()=>{window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true)}
  },[anchor,children])
  return createPortal(<div className="cash-entry-preview" role="tooltip" id={id} ref={ref}>{children}</div>,document.body)
}

export default function ForecastEntry({tx,date,status,amount,onOpen,children,...props}){
  const anchor=useRef(null)
  const [show,setShow]=useState(false)
  const id=useId()
  const full=transactionDescription(tx)||transactionVisibleName(tx)||'Transaction'
  const name=transactionVisibleName(tx)||full
  const details=[date,status,tx.category||tx.cat,tx.vendorName,tx.freq].filter(Boolean).join(' · ')
  return <button {...props} ref={anchor} type="button" aria-label={[name,full===name?'':full,amount,status].filter(Boolean).join(' · ')}
    aria-describedby={show?id:undefined}
    onPointerEnter={e=>{if(e.pointerType==='mouse')setShow(true)}} onPointerLeave={()=>setShow(false)}
    onFocus={e=>{if(e.currentTarget.matches(':focus-visible'))setShow(true)}} onBlur={()=>setShow(false)}
    onKeyDown={e=>{if(e.key==='Escape')setShow(false)}}
    onClick={e=>{e.stopPropagation();setShow(!onOpen);onOpen?.()}}>
    <span className="finance-calendar-description">{name}</span>
    {children}
    <span className="finance-calendar-amount">{amount}</span>
    {show&&<Preview anchor={anchor} id={id}>
      <strong>{name}</strong>
      {name!==full&&<span>{full}</span>}
      <span>{details}</span>
      <b>{fmtMoney(Math.abs(Number(tx.amount)))}</b>
    </Preview>}
  </button>
}
