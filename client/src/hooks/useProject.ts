/**
 * useProject — Active project context hook (Phase 3.13)
 */
import { useState, useEffect, useCallback } from 'react'
import { projectsApi } from '../services/api'

export function useProject() {
  const [projects, setProjects] = useState<any[]>([])
  const [activeProjectId, setActiveProjectId] = useState<string | null>(() => localStorage.getItem('activeProjectId'))
  const [loading, setLoading] = useState(true)

  const fetchProjects = useCallback(async () => {
    setLoading(true)
    try {
      const data = await projectsApi.list()
      setProjects(data)
      // Auto-set first project if none selected
      if (!activeProjectId && data.length > 0) {
        setActiveProjectId(data[0].id)
        localStorage.setItem('activeProjectId', data[0].id)
      }
    } catch { /* silent */ }
    setLoading(false)
  }, [activeProjectId])

  useEffect(() => { fetchProjects() }, [])

  const setActive = useCallback((id: string) => {
    setActiveProjectId(id)
    localStorage.setItem('activeProjectId', id)
  }, [])

  const activeProject = projects.find(p => p.id === activeProjectId) || projects[0] || null

  return { projects, activeProject, activeProjectId, setActive, loading, refresh: fetchProjects }
}
