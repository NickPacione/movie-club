'use client'

import Link, { useLinkStatus } from 'next/link'
import { useState, type ComponentProps } from 'react'

/**
 * A link for rows in long lists. It doesn't load anything ahead for every row on screen; it starts
 * loading the moment a finger lands (or the mouse hovers), and shows a soft pulse until the page is ready.
 */
export function FastLink({ children, className = '', ...props }: ComponentProps<typeof Link>) {
  const [touched, setTouched] = useState(false)
  const touch = () => setTouched(true)
  return (
    <Link {...props} prefetch={touched} onPointerDown={touch} onMouseEnter={touch} onFocus={touch} className={`relative ${className}`}>
      {children}
      <Pending />
    </Link>
  )
}

function Pending() {
  const { pending } = useLinkStatus()
  return pending ? <span aria-hidden="true" className="absolute inset-0 animate-pulse rounded-2xl bg-ink/10" /> : null
}
