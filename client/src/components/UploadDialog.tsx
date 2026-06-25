import { useState, useCallback, useRef, useEffect } from 'react'
import { FolderOpen, Upload, X, Check, Loader, AlertTriangle, Trash2, File, FileUp } from 'lucide-react'
import { projectsApi } from '../services/api'

interface FileItem {
  file: File
  relativePath: string
  status: 'pending' | 'uploading' | 'success' | 'error'
  progress: number
  error?: string
  nameCode?: string
  holding?: boolean
}

interface Props {
  open: boolean
  onClose: () => void
  onUploaded?: () => void
  projectId?: string
  projectCode?: string
  folderId?: string
}

export default function UploadDialog({ open, onClose, onUploaded, projectId, projectCode: propProjectCode, folderId }: Props) {
  const [files, setFiles] = useState<FileItem[]>([])
  const [uploading, setUploading] = useState(false)
  const [completed, setCompleted] = useState(0)
  const [totalErrors, setTotalErrors] = useState(0)
  const [localProjectCode, setLocalProjectCode] = useState(propProjectCode || '')
  const abortRef = useRef(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // Fetch project code from API based on active projectId
  useEffect(() => {
    if (!open || !projectId) return
    projectsApi.list()
      .then(data => {
        const p = data.find((x: any) => x.id === projectId)
        if (p) setLocalProjectCode(p.code)
      })
      .catch(() => {
        // Silent fallback
      })
  }, [open, projectId])

  const handleFolderSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files
    if (!fileList) return

    const allFiles: FileItem[] = []
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i]
      // Exclude hidden system files
      if (f.name.startsWith('.') || f.name === 'desktop.ini' || f.name === 'Thumbs.db') continue

      allFiles.push({
        file: f,
        relativePath: (f as any).webkitRelativePath || f.name,
        status: 'pending',
        progress: 0,
      })
    }

    // Sort by name for consistent display
    allFiles.sort((a, b) => a.relativePath.localeCompare(b.relativePath))
    setFiles(allFiles)
    setCompleted(0)
    setTotalErrors(0)
  }, [])

  const removeFile = useCallback((index: number) => {
    setFiles(prev => prev.filter((_, i) => i !== index))
  }, [])

  const handleUploadAll = useCallback(async () => {
    if (files.length === 0) return
    setUploading(true)
    abortRef.current = false
    let done = 0
    let errors = 0

    for (let i = 0; i < files.length; i++) {
      if (abortRef.current) break

      const item = files[i]
      if (item.status === 'success') { done++; continue }

      // Update status to uploading
      setFiles(prev => prev.map((f, idx) =>
        idx === i ? { ...f, status: 'uploading', progress: 0 } : f
      ))

      try {
        const token = localStorage.getItem('accessToken')

        // Generate a name based on filename (remove last extension)
        const lastDotIdx = item.file.name.lastIndexOf('.')
        const baseName = lastDotIdx !== -1 ? item.file.name.substring(0, lastDotIdx) : item.file.name
        
        // Use filename as nameCode, sanitized
        const nameCode = localProjectCode
          ? `${localProjectCode}-${baseName.replace(/[^a-zA-Z0-9-]/g, '-')}`
          : baseName

        const formData = new FormData()
        const activeProjectId = projectId || localStorage.getItem('activeProjectId')
        if (activeProjectId) {
          formData.append('projectId', activeProjectId)
        }
        if (folderId) {
          formData.append('folderId', folderId)
        }
        
        formData.append('nameCode', item.file.name) // Use original filename to preserve casing and match folder prefix rules
        
        // Guess discipline from filename or default to GEN
        const upperName = item.file.name.toUpperCase()
        let disc = 'GEN'
        if (upperName.includes('ARC') || upperName.includes('KIEN_TRUC') || upperName.includes('KIENTRUC')) disc = 'ARC'
        else if (upperName.includes('STR') || upperName.includes('KET_CAU') || upperName.includes('KETCAU')) disc = 'STR'
        else if (upperName.includes('MEP') || upperName.includes('CO_DIEN') || upperName.includes('CODIEN')) disc = 'MEP'
        else if (upperName.includes('ELE') || upperName.includes('DIEN')) disc = 'ELE'
        else if (upperName.includes('PLB') || upperName.includes('NUOC')) disc = 'PLB'
        else if (upperName.includes('FPR') || upperName.includes('PCCC')) disc = 'FPR'
        else if (upperName.includes('CIV') || upperName.includes('HA_TANG') || upperName.includes('HATANG')) disc = 'CIV'
        else if (upperName.includes('LDS') || upperName.includes('CANH_QUAN') || upperName.includes('CANHQUAN')) disc = 'LDS'
        
        formData.append('discipline', disc)
        formData.append('file', item.file)
        formData.append('level', 'L00')
        formData.append('docType', 'OTHER')
        formData.append('relativePath', item.relativePath)

        const res = await fetch('/api/documents/upload', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        })

        if (!res.ok) {
          const err = await res.json().catch(() => ({ error: 'Upload failed' }))
          throw new Error(err.error || `HTTP ${res.status}`)
        }

        const createdDoc = await res.json().catch(() => null)
        const holding = createdDoc?.namingCompliant === false

        done++
        setCompleted(done)
        setFiles(prev => prev.map((f, idx) =>
          idx === i ? { ...f, status: 'success', progress: 100, nameCode, holding } : f
        ))
      } catch (err: any) {
        errors++
        setTotalErrors(errors)
        setFiles(prev => prev.map((f, idx) =>
          idx === i ? { ...f, status: 'error', error: err.message } : f
        ))
      }
    }

    setUploading(false)
    if (done > 0) onUploaded?.()
  }, [files, projectId, localProjectCode, onUploaded])

  const handleAbort = useCallback(() => {
    abortRef.current = true
  }, [])

  const handleReset = useCallback(() => {
    setFiles([])
    setCompleted(0)
    setTotalErrors(0)
    if (inputRef.current) inputRef.current.value = ''
  }, [])

  if (!open) return null

  const totalSize = files.reduce((sum, f) => sum + f.file.size, 0)
  const successCount = files.filter(f => f.status === 'success').length
  const allDone = files.length > 0 && files.every(f => f.status === 'success' || f.status === 'error')

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 100,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
    }} onClick={uploading ? undefined : onClose}>
      <div style={{
        width: 640, maxHeight: '85vh', overflow: 'hidden',
        display: 'flex', flexDirection: 'column',
        background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)',
        borderRadius: 'var(--radius-xl)', boxShadow: 'var(--shadow-lg)',
      }} onClick={e => e.stopPropagation()} className="animate-fadeIn">

        {/* Header */}
        <div style={{
          padding: '20px 28px', borderBottom: '1px solid var(--border-primary)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          flexShrink: 0,
        }}>
          <h2 style={{ fontSize: 18, fontWeight: 700 }}>
            <FileUp size={18} style={{ marginRight: 8, verticalAlign: 'middle', color: 'var(--color-primary)' }} />
            Upload File Tài liệu
          </h2>
          {!uploading && (
            <button className="btn btn-ghost" onClick={onClose}><X size={18} /></button>
          )}
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflow: 'auto', padding: '20px 28px' }}>
          {files.length === 0 ? (
            /* Folder selector */
            <div
              style={{
                border: '2px dashed var(--border-primary)',
                borderRadius: 'var(--radius-lg)',
                padding: '48px 24px',
                textAlign: 'center',
                background: 'var(--bg-glass)',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
              onClick={() => inputRef.current?.click()}
              onMouseEnter={e => {
                e.currentTarget.style.borderColor = 'var(--color-primary)'
                e.currentTarget.style.background = 'var(--color-primary-light)'
              }}
              onMouseLeave={e => {
                e.currentTarget.style.borderColor = 'var(--border-primary)'
                e.currentTarget.style.background = 'var(--bg-glass)'
              }}
            >
              <FileUp size={56} style={{ color: 'var(--color-primary)', opacity: 0.6, marginBottom: 16 }} />
              <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
                Chọn file tài liệu
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 16 }}>
                Hệ thống sẽ upload tất cả các file được chọn và đánh giá tiêu chuẩn đặt tên
              </div>
              <div style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '8px 20px', borderRadius: 'var(--radius-md)',
                background: 'var(--color-primary)', color: 'white',
                fontSize: 14, fontWeight: 600,
              }}>
                <FileUp size={16} /> Chọn file
              </div>
              <input
                ref={inputRef}
                type="file"
                multiple
                style={{ display: 'none' }}
                onChange={handleFolderSelect}
              />
            </div>
          ) : (
            <>
              {/* Summary bar */}
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                marginBottom: 16, padding: '12px 16px',
                background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-primary)',
              }}>
                <div>
                  <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-accent)' }}>
                    {files.length} tài liệu
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 8 }}>
                    ({(totalSize / 1024 / 1024).toFixed(1)} MB tổng)
                  </span>
                </div>
                {uploading && (
                  <span style={{ fontSize: 12, color: 'var(--color-primary)', fontWeight: 600 }}>
                    {completed}/{files.length} hoàn tất
                  </span>
                )}
                {allDone && (
                  <span style={{
                    fontSize: 12, fontWeight: 600,
                    color: totalErrors > 0 ? '#f59e0b' : '#10b981',
                  }}>
                    ✅ {successCount} thành công
                    {totalErrors > 0 && ` · ❌ ${totalErrors} lỗi`}
                  </span>
                )}
              </div>

              {/* Progress bar (overall) */}
              {(uploading || allDone) && (
                <div style={{ marginBottom: 16 }}>
                  <div style={{
                    height: 6, borderRadius: 3, background: 'var(--bg-tertiary)',
                    overflow: 'hidden',
                  }}>
                    <div style={{
                      height: '100%', borderRadius: 3,
                      width: `${files.length > 0 ? ((successCount + totalErrors) / files.length * 100) : 0}%`,
                      background: totalErrors > 0
                        ? 'linear-gradient(90deg, #10b981, #f59e0b)'
                        : 'linear-gradient(90deg, var(--color-primary), #10b981)',
                      transition: 'width 0.3s ease',
                    }} />
                  </div>
                </div>
              )}

              {/* File list */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {files.map((item, idx) => (
                  <div key={idx} style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: '10px 14px', borderRadius: 'var(--radius-md)',
                    background: item.status === 'success' ? 'rgba(16,185,129,0.06)'
                      : item.status === 'error' ? 'rgba(239,68,68,0.06)'
                      : item.status === 'uploading' ? 'rgba(59,130,246,0.06)'
                      : 'var(--bg-glass)',
                    border: `1px solid ${
                      item.status === 'success' ? 'rgba(16,185,129,0.2)'
                      : item.status === 'error' ? 'rgba(239,68,68,0.2)'
                      : item.status === 'uploading' ? 'rgba(59,130,246,0.3)'
                      : 'var(--border-secondary)'
                    }`,
                    transition: 'all 0.2s ease',
                  }}>
                    {/* Status icon */}
                    <div style={{ flexShrink: 0 }}>
                      {item.status === 'success' ? (
                        <Check size={16} style={{ color: '#10b981' }} />
                      ) : item.status === 'error' ? (
                        <AlertTriangle size={16} style={{ color: '#ef4444' }} />
                      ) : item.status === 'uploading' ? (
                        <Loader size={16} style={{ color: 'var(--color-primary)', animation: 'spin 1s linear infinite' }} />
                      ) : (
                        <File size={16} style={{ color: 'var(--text-muted)' }} />
                      )}
                    </div>

                    {/* File info */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{
                        fontSize: 13, fontWeight: 600,
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        color: item.status === 'error' ? '#ef4444' : 'var(--text-primary)',
                      }}>
                        {item.relativePath}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>
                        {(item.file.size / 1024 / 1024).toFixed(1)} MB
                        {item.status === 'uploading' && ' · Đang upload...'}
                        {item.status === 'success' && item.nameCode && ` · ${item.nameCode}`}
                        {item.status === 'success' && item.holding && (
                          <span style={{ color: '#f59e0b', fontWeight: 600 }}> · ⏳ Vào khu vực chờ (tên chưa chuẩn ISO 19650)</span>
                        )}
                        {item.status === 'error' && item.error && ` · ${item.error.length > 60 ? item.error.slice(0, 60) + '...' : item.error}`}
                      </div>
                    </div>

                    {/* Remove button (only when not uploading) */}
                    {!uploading && item.status === 'pending' && (
                      <button
                        className="btn btn-ghost btn-sm"
                        style={{ padding: 4, flexShrink: 0 }}
                        onClick={() => removeFile(idx)}
                        title="Bỏ file này"
                      >
                        <Trash2 size={14} style={{ color: 'var(--text-muted)' }} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding: '16px 28px', borderTop: '1px solid var(--border-primary)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          flexShrink: 0,
        }}>
          {allDone ? (
            <>
              <button className="btn btn-secondary" onClick={handleReset}>
                <FolderOpen size={14} /> Chọn file khác
              </button>
              <button className="btn btn-primary" onClick={onClose}>
                Đóng
              </button>
            </>
          ) : uploading ? (
            <>
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                <Loader size={14} style={{ animation: 'spin 1s linear infinite', verticalAlign: 'middle', marginRight: 6 }} />
                Đang upload {completed + 1}/{files.length}...
              </div>
              <button className="btn btn-secondary" onClick={handleAbort}>
                Dừng lại
              </button>
            </>
          ) : (
            <>
              {files.length > 0 ? (
                <button className="btn btn-secondary" onClick={handleReset}>
                  <Trash2 size={14} /> Chọn lại
                </button>
              ) : <div />}
              <button
                className="btn btn-primary"
                disabled={files.length === 0}
                onClick={handleUploadAll}
              >
                <Upload size={14} /> Upload {files.length > 0 ? `${files.length} file` : ''}
              </button>
            </>
          )}
        </div>
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}

/**
 * Detect discipline from filename
 * E.g. "ARC_Building.ifc" → "ARC", "MEP_HVAC.ifc" → "MEP"
 */
function detectDiscipline(filename: string): string {
  const upper = filename.toUpperCase()
  const disciplines = ['ARC', 'STR', 'MEP', 'ELE', 'PLB', 'FPR', 'LDS', 'CIV']
  for (const d of disciplines) {
    if (upper.includes(d)) return d
  }
  return 'GEN'
}

function detectDocType(filename: string): string {
  const ext = filename.substring(filename.lastIndexOf('.')).toLowerCase()
  if (ext === '.ifc') return 'MO'
  if (ext === '.pdf' || ext === '.dwg') return 'DR'
  if (ext === '.xls' || ext === '.xlsx' || ext === '.csv') return 'SC'
  return 'RP' // Default to Report
}
