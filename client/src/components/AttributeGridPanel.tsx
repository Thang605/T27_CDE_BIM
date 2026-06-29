import React, { useState, useMemo } from 'react'
import { Search, Download, Focus, Minimize2, Maximize2, X, Filter } from 'lucide-react'

interface Props {
  open: boolean
  onClose: () => void
  ifcProps: any[]
  selectedElement: any | null
  actions: {
    selectElement?: (expressID: number | null) => void
    zoomToSelected?: () => void
  } | null
}

export default function AttributeGridPanel({ open, onClose, ifcProps, selectedElement, actions }: Props) {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('ALL')
  const [onlyShowSelected, setOnlyShowSelected] = useState(false)
  const [isMinimized, setIsMinimized] = useState(false)

  // Get unique IFC types from props
  const categories = useMemo(() => {
    const types = new Set<string>()
    ifcProps.forEach(item => {
      if (item.type) {
        types.add(item.type)
      }
    })
    return Array.from(types).sort()
  }, [ifcProps])

  // Filtered elements
  const filteredElements = useMemo(() => {
    let source = ifcProps

    // Mode: Only show selected element
    if (onlyShowSelected) {
      if (selectedElement) {
        const id = selectedElement['Express ID'] || selectedElement.expressID
        const found = ifcProps.find(item => item.expressID === id)
        source = found ? [found] : []
      } else {
        source = []
      }
    }

    return source.filter(item => {
      // 1. Filter by category
      if (selectedCategory !== 'ALL' && item.type !== selectedCategory) {
        return false
      }

      // 2. Filter by search query (Name or ID or Tag)
      if (searchQuery) {
        const q = searchQuery.toLowerCase()
        const name = (item.Name || '').toLowerCase()
        const id = String(item.expressID || '').toLowerCase()
        const tag = (item.Tag || '').toLowerCase()
        const desc = (item.Description || '').toLowerCase()
        
        return name.includes(q) || id.includes(q) || tag.includes(q) || desc.includes(q)
      }

      return true
    })
  }, [ifcProps, selectedCategory, searchQuery, onlyShowSelected, selectedElement])

  // Handle Zoom to Element
  const handleZoomToElement = (expressId: number) => {
    if (!actions) return
    
    // Select the element first
    if (actions.selectElement) {
      actions.selectElement(expressId)
    }

    // Trigger zoom to selected
    setTimeout(() => {
      if (actions.zoomToSelected) {
        actions.zoomToSelected()
      }
    }, 150)
  }

  // Export to CSV
  const handleExportCSV = () => {
    if (filteredElements.length === 0) return

    // Define CSV headers
    const headers = ['Express ID', 'Tên cấu kiện', 'Loại cấu kiện', 'Tag', 'Mô tả', 'Định nghĩa sẵn (PredefinedType)']
    
    // Build CSV rows
    const rows = filteredElements.map(item => [
      item.expressID,
      `"${(item.Name || '').replace(/"/g, '""')}"`,
      item.type || '',
      `"${item.Tag || ''}"`,
      `"${(item.Description || '').replace(/"/g, '""')}"`,
      item.PredefinedType || ''
    ])

    // Join with CSV formatting
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n')
    
    // Trigger download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute('download', `CDE_BIM_Properties_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  if (!open) return null

  return (
    <div 
      style={{
        position: 'fixed',
        bottom: 27, // Ngay trên footer status bar (cao 27px)
        left: 0,
        right: 0,
        height: isMinimized ? '40px' : '260px',
        background: 'rgba(23, 23, 27, 0.85)',
        backdropFilter: 'blur(12px)',
        borderTop: '1px solid var(--border-primary)',
        boxShadow: '0 -4px 20px rgba(0, 0, 0, 0.4)',
        zIndex: 50,
        display: 'flex',
        flexDirection: 'column',
        transition: 'height 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        color: 'var(--text-primary)',
        fontFamily: 'system-ui, -apple-system, sans-serif'
      }}
    >
      {/* Header Bar */}
      <div 
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '6px 16px',
          background: 'rgba(30, 30, 36, 0.9)',
          borderBottom: isMinimized ? 'none' : '1px solid var(--border-primary)',
          height: '40px',
          flexShrink: 0
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
            📊 Bảng thuộc tính tập trung (BIM Grid)
          </span>
          <span style={{ fontSize: 11, background: 'rgba(59, 130, 246, 0.2)', color: '#3b82f6', padding: '2px 8px', borderRadius: 10, fontWeight: 600 }}>
            {filteredElements.length} cấu kiện
          </span>
        </div>

        {/* Toolbar Controls */}
        {!isMinimized && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, justifyContent: 'center', margin: '0 24px' }}>
            
            {/* Search Input */}
            <div style={{ position: 'relative', width: '220px' }}>
              <Search size={12} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Tìm ID, Tên, Tag..."
                style={{
                  width: '100%',
                  background: 'rgba(0, 0, 0, 0.3)',
                  border: '1px solid var(--border-primary)',
                  borderRadius: 4,
                  padding: '4px 8px 4px 26px',
                  fontSize: 11,
                  color: 'white',
                  outline: 'none'
                }}
              />
            </div>

            {/* Category Filter */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Filter size={11} style={{ color: 'var(--text-muted)' }} />
              <select
                value={selectedCategory}
                onChange={e => setSelectedCategory(e.target.value)}
                style={{
                  background: 'rgba(0, 0, 0, 0.3)',
                  border: '1px solid var(--border-primary)',
                  borderRadius: 4,
                  padding: '4px 20px 4px 6px',
                  fontSize: 11,
                  color: 'white',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                <option value="ALL">Tất cả loại IFC</option>
                {categories.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            {/* Selection Toggle */}
            <button
              onClick={() => setOnlyShowSelected(!onlyShowSelected)}
              style={{
                background: onlyShowSelected ? 'rgba(59, 130, 246, 0.3)' : 'rgba(255, 255, 255, 0.05)',
                border: `1px solid ${onlyShowSelected ? '#3b82f6' : 'var(--border-primary)'}`,
                color: onlyShowSelected ? '#60a5fa' : 'var(--text-secondary)',
                borderRadius: 4,
                padding: '4px 10px',
                fontSize: 11,
                cursor: 'pointer',
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                transition: 'all 0.2s'
              }}
            >
              <span>{onlyShowSelected ? '✓ Chỉ xem đối tượng chọn' : 'Xem toàn bộ'}</span>
            </button>

            {/* Export CSV Button */}
            <button
              onClick={handleExportCSV}
              disabled={filteredElements.length === 0}
              style={{
                background: 'rgba(16, 185, 129, 0.15)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                color: '#34d399',
                borderRadius: 4,
                padding: '4px 10px',
                fontSize: 11,
                cursor: filteredElements.length === 0 ? 'not-allowed' : 'pointer',
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                opacity: filteredElements.length === 0 ? 0.5 : 1
              }}
              title="Xuất danh sách sang file Excel CSV"
            >
              <Download size={12} />
              <span>Xuất Excel</span>
            </button>
          </div>
        )}

        {/* Panel Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button 
            onClick={() => setIsMinimized(!isMinimized)}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }}
            title={isMinimized ? 'Mở rộng bảng' : 'Thu nhỏ bảng'}
          >
            {isMinimized ? <Maximize2 size={13} /> : <Minimize2 size={13} />}
          </button>
          <button 
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Grid Content */}
      {!isMinimized && (
        <div 
          style={{
            flex: 1,
            overflow: 'auto',
            background: 'rgba(10, 10, 12, 0.6)'
          }}
        >
          {filteredElements.length === 0 ? (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', color: 'var(--text-muted)', fontSize: 13 }}>
              {onlyShowSelected && !selectedElement ? 'Chọn một cấu kiện trên mô hình 3D để hiển thị thuộc tính.' : 'Không tìm thấy cấu kiện phù hợp.'}
            </div>
          ) : (
            <table 
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: 11,
                textAlign: 'left'
              }}
            >
              <thead>
                <tr style={{ background: 'rgba(255, 255, 255, 0.05)', borderBottom: '1px solid var(--border-primary)', position: 'sticky', top: 0, zIndex: 10 }}>
                  <th style={{ padding: '8px 12px', fontWeight: 600, color: 'var(--text-accent)' }}>Express ID</th>
                  <th style={{ padding: '8px 12px', fontWeight: 600, color: 'var(--text-accent)' }}>Tên cấu kiện</th>
                  <th style={{ padding: '8px 12px', fontWeight: 600, color: 'var(--text-accent)' }}>Loại cấu kiện</th>
                  <th style={{ padding: '8px 12px', fontWeight: 600, color: 'var(--text-accent)' }}>Tag thiết kế</th>
                  <th style={{ padding: '8px 12px', fontWeight: 600, color: 'var(--text-accent)' }}>PredefinedType</th>
                  <th style={{ padding: '8px 12px', fontWeight: 600, color: 'var(--text-accent)', textAlign: 'center' }}>Zoom</th>
                </tr>
              </thead>
              <tbody>
                {filteredElements.map((item, index) => {
                  const isRowSelected = selectedElement && (selectedElement['Express ID'] === item.expressID || selectedElement.expressID === item.expressID)
                  return (
                    <tr 
                      key={item.expressID || index}
                      onClick={() => actions?.selectElement?.(item.expressID)}
                      style={{
                        borderBottom: '1px solid rgba(255, 255, 255, 0.03)',
                        background: isRowSelected ? 'rgba(59, 130, 246, 0.15)' : 'none',
                        cursor: 'pointer',
                        transition: 'background 0.15s'
                      }}
                      onMouseEnter={e => {
                        if (!isRowSelected) e.currentTarget.style.background = 'rgba(255, 255, 255, 0.02)'
                      }}
                      onMouseLeave={e => {
                        if (!isRowSelected) e.currentTarget.style.background = 'none'
                      }}
                    >
                      <td style={{ padding: '6px 12px', color: '#60a5fa', fontWeight: 600, fontFamily: 'monospace' }}>{item.expressID}</td>
                      <td style={{ padding: '6px 12px', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.Name}>{item.Name || '---'}</td>
                      <td style={{ padding: '6px 12px', color: 'var(--text-muted)' }}>{item.type}</td>
                      <td style={{ padding: '6px 12px', fontFamily: 'monospace' }}>{item.Tag || '---'}</td>
                      <td style={{ padding: '6px 12px', color: 'var(--text-muted)' }}>{item.PredefinedType || '---'}</td>
                      <td style={{ padding: '4px 12px', textAlign: 'center' }}>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            handleZoomToElement(item.expressID)
                          }}
                          style={{
                            background: 'rgba(59, 130, 246, 0.15)',
                            border: '1px solid rgba(59, 130, 246, 0.3)',
                            color: '#60a5fa',
                            borderRadius: 4,
                            padding: '2px 6px',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4
                          }}
                          title="Zoom thẳng camera vào cấu kiện"
                        >
                          <Focus size={10} />
                          <span style={{ fontSize: 9 }}>Fit</span>
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}
