import { useState } from 'react'
import { AlertTriangle, Plus, Download, MessageSquare } from 'lucide-react'

const ISSUES = [
  { id: '1', title: 'Va chạm ống HVAC với dầm D1-Tầng 3', status: 'OPEN', priority: 'HIGH', assignee: 'Lê Văn C', comments: 3, date: '2026-05-08' },
  { id: '2', title: 'Ống nước xuyên qua cột C5', status: 'IN_PROGRESS', priority: 'CRITICAL', assignee: 'Phạm Thị D', comments: 7, date: '2026-05-07' },
  { id: '3', title: 'Thiếu khoảng trống bảo trì AHU tầng kỹ thuật', status: 'OPEN', priority: 'MEDIUM', assignee: 'Nguyễn Văn A', comments: 1, date: '2026-05-06' },
  { id: '4', title: 'Sàn hạ cốt WC không đúng cao độ', status: 'RESOLVED', priority: 'LOW', assignee: 'Trần Thị B', comments: 5, date: '2026-05-04' },
]

const PRI_MAP: Record<string,{label:string,color:string}> = {
  CRITICAL: { label: '🔴 Nghiêm trọng', color: '#ef4444' },
  HIGH: { label: '🟠 Cao', color: '#f97316' },
  MEDIUM: { label: '🟡 Trung bình', color: '#eab308' },
  LOW: { label: '🟢 Thấp', color: '#22c55e' },
}

const STS_MAP: Record<string,{label:string,cls:string}> = {
  OPEN: { label: 'Mở', cls: 'badge-pending' },
  IN_PROGRESS: { label: 'Đang xử lý', cls: 'badge-wip' },
  RESOLVED: { label: 'Đã xử lý', cls: 'badge-approved' },
  CLOSED: { label: 'Đóng', cls: 'badge-published' },
}

export default function IssuesPage() {
  const [filter, setFilter] = useState('')
  const filtered = ISSUES.filter(i => !filter || i.status === filter)

  return (
    <>
      <header className="topbar">
        <h1 className="topbar-title"><AlertTriangle size={20} style={{ marginRight: 8, verticalAlign: 'middle' }} />Quản lý Va chạm & Issues</h1>
        <div className="topbar-actions">
          <button className="btn btn-secondary btn-sm"><Download size={14} /> Export BCF</button>
          <button className="btn btn-primary btn-sm"><Plus size={14} /> Tạo Issue</button>
        </div>
      </header>
      <div className="page-content animate-fadeIn">
        <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
          {['', 'OPEN', 'IN_PROGRESS', 'RESOLVED'].map(s => (
            <button key={s} className={`btn btn-sm ${filter === s ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setFilter(s)}>
              {s ? STS_MAP[s]?.label : 'Tất cả'}
            </button>
          ))}
        </div>
        <div className="card">
          <table className="data-table">
            <thead><tr><th>Issue</th><th>Mức độ</th><th>Trạng thái</th><th>Phụ trách</th><th>💬</th><th>Ngày</th></tr></thead>
            <tbody>
              {filtered.map(issue => (
                <tr key={issue.id}>
                  <td style={{ fontWeight: 600, fontSize: 14 }}>{issue.title}</td>
                  <td><span style={{ color: PRI_MAP[issue.priority]?.color, fontSize: 13 }}>{PRI_MAP[issue.priority]?.label}</span></td>
                  <td><span className={`badge ${STS_MAP[issue.status]?.cls}`}>{STS_MAP[issue.status]?.label}</span></td>
                  <td style={{ fontSize: 13 }}>{issue.assignee}</td>
                  <td><span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, color: 'var(--text-secondary)' }}><MessageSquare size={14} />{issue.comments}</span></td>
                  <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{issue.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
