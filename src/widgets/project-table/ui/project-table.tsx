import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  functionalUpdate,
  useTable,
  type ColumnFiltersState,
  type SortingState,
  type ColumnVisibilityState,
} from '@tanstack/react-table'
import type { Project } from '@/entities/project'
import { ProjectDeleteDialog, ProjectEditorDialog } from '@/features/project-editor'
import { useTableView, type TableViewColumn } from '@/features/table-view'
import { useTranslation } from '@/shared/lib/i18n'
import type { SearchChange } from '@/shared/lib/search-params'
import { Card, CardContent } from '@/shared/ui/card'
import { projectTableSearchSchema, type ProjectTableSearch } from '../model/search'
import { projectTableFeatures } from '../model/table-features'
import { ProjectDetailsSheet } from './project-details-sheet'
import { useProjectColumns } from './use-project-columns'
import { ProjectTableToolbar } from './project-table-toolbar'
import { ProjectTableViewport } from './project-table-viewport'
import { ProjectTablePagination } from './project-table-pagination'

interface ProjectTableProps {
  search: ProjectTableSearch
  onSearchChange: SearchChange<ProjectTableSearch>
  projects: Project[]
  isLoading?: boolean
  isFetching?: boolean
  hasData?: boolean
  compact?: boolean
  error?: Error | null
  onRetry?: () => void
}

export function ProjectTable({
  search,
  onSearchChange,
  projects,
  isLoading = false,
  isFetching = false,
  hasData = projects.length > 0,
  compact = false,
  error,
  onRetry,
}: ProjectTableProps) {
  const { t } = useTranslation('workspace')
  const showLoading = isLoading && !hasData
  const showError = Boolean(error) && !hasData
  const showRefreshError = Boolean(error) && hasData
  const sorting = useMemo<SortingState>(
    () => [{ id: search.sort, desc: search.order === 'desc' }],
    [search.sort, search.order],
  )
  const columnFilters = useMemo<ColumnFiltersState>(
    () => (search.status === 'all' ? [] : [{ id: 'status', value: search.status }]),
    [search.status],
  )
  const pagination = useMemo(
    () => ({ pageIndex: search.page - 1, pageSize: compact ? 5 : search.pageSize }),
    [search.page, search.pageSize, compact],
  )
  const viewColumns = useMemo<TableViewColumn[]>(
    () => [
      { id: 'select', label: t('table.selectAll'), width: 64, locked: true, pin: 'left' },
      { id: 'name', label: t('table.project'), width: 320, minWidth: 240, hideable: false },
      { id: 'status', label: t('common.status'), width: 160, minWidth: 160 },
      { id: 'owner', label: t('table.owner'), width: 224, minWidth: 192 },
      { id: 'progress', label: t('table.progress'), width: 192, minWidth: 192 },
      { id: 'updatedAt', label: t('table.updated'), width: 208, minWidth: 208 },
      { id: 'actions', label: t('table.actions'), width: 64, locked: true, pin: 'right' },
    ],
    [t],
  )
  const view = useTableView('projects', viewColumns)
  const [columnVisibility, setColumnVisibility] = useState<ColumnVisibilityState>({})
  const visibleColumns = useMemo(
    () => (compact ? { ...columnVisibility, updatedAt: false } : view.state.columnVisibility),
    [compact, columnVisibility, view.state.columnVisibility],
  )
  const columnPinning = useMemo(
    () => ({
      start: view.state.columnPinning.left,
      end: view.state.columnPinning.right,
    }),
    [view.state.columnPinning.left, view.state.columnPinning.right],
  )
  const [rowSelection, setRowSelection] = useState({})
  const [editSession, setEditSession] = useState<{ project: Project; detail: string } | null>(null)
  // An approved history change also dismisses the editor belonging to the previous detail.
  if (editSession && editSession.detail !== search.detail) setEditSession(null)
  const editingProject = editSession?.detail === search.detail ? editSession.project : null
  const [deletingProject, setDeletingProject] = useState<Project | null>(null)
  const tableRef = useRef<HTMLDivElement | null>(null)
  const searchRef = useRef<HTMLInputElement | null>(null)
  const actionTriggerRef = useRef<HTMLElement | null>(null)
  const detailTriggerId = useRef<string | null>(null)

  const openEditor = useCallback(
    (project: Project) => {
      setEditSession({ project, detail: search.detail })
    },
    [search.detail],
  )

  const openDetails = useCallback(
    (project: Project) => {
      detailTriggerId.current = project.id
      onSearchChange({ detail: project.id })
    },
    [onSearchChange],
  )

  function restoreActionFocus(event: Event) {
    event.preventDefault()
    const target = actionTriggerRef.current?.isConnected
      ? actionTriggerRef.current
      : tableRef.current
    target?.focus()
  }

  const columns = useProjectColumns({
    compact,
    actionTriggerRef,
    onView: openDetails,
    onEdit: openEditor,
    onDelete: setDeletingProject,
  })

  const table = useTable({
    features: projectTableFeatures,
    data: projects,
    columns,
    state: {
      sorting,
      pagination,
      columnFilters,
      columnVisibility: visibleColumns,
      ...(compact
        ? {}
        : {
            columnOrder: view.state.columnOrder,
            columnPinning,
          }),
      rowSelection,
      globalFilter: search.q,
    },
    getRowId: (project) => project.id,
    onSortingChange: (updater) => {
      const next = functionalUpdate(updater, sorting)[0]
      if (!next) return
      onSearchChange({
        sort: projectTableSearchSchema.shape.sort.parse(next.id),
        order: next.desc ? 'desc' : 'asc',
        page: 1,
      })
    },
    onPaginationChange: (updater) => {
      const next = functionalUpdate(updater, pagination)
      onSearchChange({
        page: next.pageSize === pagination.pageSize ? next.pageIndex + 1 : 1,
        pageSize: projectTableSearchSchema.shape.pageSize.parse(next.pageSize),
      })
    },
    onColumnVisibilityChange: (updater) => {
      if (compact) {
        setColumnVisibility(updater)
        return
      }
      const next = functionalUpdate(updater, view.state.columnVisibility)
      for (const column of view.columns) {
        if (next[column.id] !== view.state.columnVisibility[column.id]) {
          view.setVisibility(column.id, next[column.id] !== false)
        }
      }
    },
    onRowSelectionChange: setRowSelection,
    globalFilterFn: (row, _columnId, value: string) =>
      [
        row.original.name,
        row.original.description,
        row.original.owner.name,
        row.original.owner.email,
      ]
        .join(' ')
        .toLowerCase()
        .includes(value.trim().toLowerCase()),
    // URL pagination must survive the first response and browser history navigation.
    autoResetPageIndex: false,
  })

  const hasFilters = Boolean(search.q || columnFilters.length)
  const pageCount = Math.max(1, table.getPageCount())

  useEffect(() => {
    if (
      hasData &&
      !isLoading &&
      !isFetching &&
      !error &&
      !editingProject &&
      !deletingProject &&
      search.page > pageCount
    ) {
      onSearchChange({ page: pageCount }, { replace: true })
    }
  }, [
    hasData,
    isLoading,
    isFetching,
    error,
    editingProject,
    deletingProject,
    search.page,
    pageCount,
    onSearchChange,
  ])

  function clearFilters() {
    onSearchChange({ q: '', status: 'all', page: 1 })
    searchRef.current?.focus()
  }

  return (
    <>
      <Card
        ref={tableRef}
        tabIndex={-1}
        aria-label={t(compact ? 'table.recent' : 'table.all')}
        aria-busy={showLoading}
        className="gap-0 overflow-hidden py-0 shadow-none"
      >
        <ProjectTableToolbar
          table={table}
          compact={compact}
          view={compact ? undefined : view}
          projectCount={hasData ? projects.length : undefined}
          search={search}
          onSearchChange={onSearchChange}
          searchRef={searchRef}
          hasFilters={hasFilters}
          onClearFilters={clearFilters}
          showLoading={showLoading}
          showError={showError}
          showRefreshError={showRefreshError}
          onRetry={onRetry}
        />
        <CardContent className="px-0">
          <ProjectTableViewport
            table={table}
            compact={compact}
            view={compact ? undefined : view}
            showLoading={showLoading}
            showError={showError}
            hasFilters={hasFilters}
            onClearFilters={clearFilters}
            onRetry={onRetry}
          />
          {!compact && (
            <ProjectTablePagination
              table={table}
              showLoading={showLoading}
              showError={showError}
              isLoading={isLoading}
            />
          )}
        </CardContent>
      </Card>
      <ProjectDetailsSheet
        open={Boolean(search.detail)}
        project={
          search.detail ? projects.find((project) => project.id === search.detail) : undefined
        }
        search={search}
        isLoading={showLoading}
        error={error}
        onRetry={onRetry}
        onOpenChange={(open) => {
          if (!open) onSearchChange({ detail: '' })
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          // Sorting or renaming can remount the initiating cell while the sheet is open.
          const opener = Array.from(
            tableRef.current?.querySelectorAll<HTMLButtonElement>(
              'button[data-project-detail-id]',
            ) ?? [],
          ).find((button) => button.dataset.projectDetailId === detailTriggerId.current)
          const target = opener ?? tableRef.current
          target?.focus()
          detailTriggerId.current = null
        }}
        onEdit={(project, trigger) => {
          actionTriggerRef.current = trigger
          openEditor(project)
        }}
      />
      <ProjectEditorDialog
        open={Boolean(editingProject)}
        project={editingProject ?? undefined}
        onCloseAutoFocus={restoreActionFocus}
        onOpenChange={(open) => {
          if (!open) setEditSession(null)
        }}
      />
      <ProjectDeleteDialog
        open={Boolean(deletingProject)}
        project={deletingProject}
        onCloseAutoFocus={restoreActionFocus}
        onOpenChange={(open) => {
          if (!open) setDeletingProject(null)
        }}
      />
    </>
  )
}
