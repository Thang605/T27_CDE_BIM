import React, { useState, useRef, useEffect } from 'react'

interface Props {
  title: React.ReactNode
  open: boolean
  onClose: () => void
  children: React.ReactNode
  defaultPosition?: { x: number; y: number }
  width?: number | string
  zIndex?: number
}

export default function DraggablePanel({
  title,
  open,
  onClose,
  children,
  defaultPosition = { x: 0, y: 0 },
  width = 340,
  zIndex = 15,
}: Props) {
  const [position, setPosition] = useState(defaultPosition)
  const [isDragging, setIsDragging] = useState(false)
  const dragRef = useRef({ startX: 0, startY: 0, posX: defaultPosition.x, posY: defaultPosition.y })
  const panelRef = useRef<HTMLDivElement>(null)

  // Sync with defaultPosition when it changes OR when the panel is opened
  useEffect(() => {
    if (open) {
      setPosition(defaultPosition)
      dragRef.current.posX = defaultPosition.x
      dragRef.current.posY = defaultPosition.y
    }
  }, [open, defaultPosition.x, defaultPosition.y])

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return // Only left click
    const target = e.target as HTMLElement
    if (target.closest('button') || target.closest('input') || target.closest('select')) return // Don't drag when clicking inputs/buttons
    
    setIsDragging(true)
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      posX: position.x,
      posY: position.y,
    }
    e.preventDefault()
  }

  useEffect(() => {
    if (!isDragging) return

    const handleMouseMove = (e: MouseEvent) => {
      const dx = e.clientX - dragRef.current.startX
      const dy = e.clientY - dragRef.current.startY
      
      const newX = dragRef.current.posX + dx
      const newY = dragRef.current.posY + dy

      setPosition({ x: newX, y: newY })
    }

    const handleMouseUp = () => {
      setIsDragging(false)
    }

    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)

    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
  }, [isDragging])

  if (!open) return null

  return (
    <div
      ref={panelRef}
      style={{
        position: 'absolute',
        top: position.y,
        left: position.x,
        width,
        background: 'rgba(17, 24, 39, 0.95)',
        backdropFilter: 'blur(16px)',
        border: '1px solid var(--border-primary)',
        borderRadius: 'var(--radius-lg)',
        boxShadow: 'var(--shadow-lg)',
        overflow: 'hidden',
        zIndex,
        cursor: 'default',
        display: 'flex',
        flexDirection: 'column',
      }}
      className="animate-slideIn"
    >
      {/* Header (Drag Handle) */}
      <div
        onMouseDown={handleMouseDown}
        style={{
          padding: '12px 16px',
          borderBottom: '1px solid var(--border-primary)',
          cursor: isDragging ? 'grabbing' : 'grab',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          userSelect: 'none',
          background: 'rgba(255, 255, 255, 0.02)',
        }}
      >
        <span style={{ fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
          {title}
        </span>
        <button
          onClick={onClose}
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            padding: 4,
            fontSize: 14,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 24,
            height: 24,
            borderRadius: '50%',
            transition: 'background 0.2s',
          }}
          onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-hover)'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        >
          ✕
        </button>
      </div>
      {children}
    </div>
  )
}
