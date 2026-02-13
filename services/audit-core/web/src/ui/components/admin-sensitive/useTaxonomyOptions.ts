import { useEffect, useState } from 'react'
import { apiGet } from '../../../api/client'

export type TaxonomyOption = { id: string; name: string }

export function useTaxonomyOptions() {
  const [tags, setTags] = useState<TaxonomyOption[]>([])
  const [groups, setGroups] = useState<TaxonomyOption[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      try {
        const [tagResp, groupResp] = await Promise.all([
          apiGet<{ items: TaxonomyOption[] }>('/api/admin/sensitive/taxonomy/tags?status=ENABLED&pageSize=200'),
          apiGet<{ items: TaxonomyOption[] }>('/api/admin/sensitive/taxonomy/groups?status=ENABLED&pageSize=200'),
        ])
        if (!cancelled) {
          setTags(tagResp.items || [])
          setGroups(groupResp.items || [])
        }
      } catch {
        if (!cancelled) {
          setTags([])
          setGroups([])
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  return { tags, groups, loading }
}
