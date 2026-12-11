import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Database,
  Download,
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { api, errorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { ErrorState, LoadingState } from '../components/ui/Common';

const SAMPLE_CSV = `title,type,priority,status,description,dueDate
Fix session timeout edge case,bug,high,open,Ensure refresh keeps session active,2026-12-30
Optimize dashboard aggregation index,improvement,medium,open,Add compound index on project and status,`;

export default function DataCenter() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [projectId, setProjectId] = useState('');
  const [exportProject, setExportProject] = useState('');
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [preview, setPreview] = useState(null);
  const [importError, setImportError] = useState('');

  const summaryQuery = useQuery({
    queryKey: ['data', 'summary'],
    queryFn: async ({ signal }) =>
      (await api.get('/data/summary', { signal })).data.data,
  });

  const projectsQuery = useQuery({
    queryKey: ['projects', 'datacenter'],
    queryFn: async ({ signal }) =>
      (await api.get('/projects?limit=100', { signal })).data.data.items,
  });

  const activeProjects = (projectsQuery.data || []).filter(
    (p) => p.status !== 'archived',
  );

  const previewMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/data/import/preview', {
          project: projectId,
          csv: csvText,
        })
      ).data.data,
    onSuccess: (data) => {
      setImportError('');
      setPreview(data);
    },
    onError: (err) => {
      setPreview(null);
      setImportError(errorMessage(err));
    },
  });

  const commitMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/data/import', {
          project: projectId,
          csv: csvText,
        })
      ).data.data,
    onSuccess: (res) => {
      setImportError('');
      setPreview(null);
      queryClient.invalidateQueries({ queryKey: ['data'] });
      queryClient.invalidateQueries({ queryKey: ['issues'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      notify(`Imported ${res.importedCount} issues`, 'success');
    },
    onError: (err) => setImportError(errorMessage(err)),
  });

  async function handleExport(format) {
    try {
      const params = new URLSearchParams({ format });
      if (exportProject) params.set('project', exportProject);
      const response = await api.get(`/data/export?${params.toString()}`, {
        responseType: 'blob',
      });
      const blob = new Blob([response.data]);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `devtrack-issues-export.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      notify(`Exported ${format.toUpperCase()} dataset`, 'success');
    } catch (err) {
      notify(errorMessage(err), 'error');
    }
  }

  function handleFileUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      setImportError('File exceeds 512 KB upload limit.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ''));
      setPreview(null);
      setImportError('');
    };
    reader.readAsText(file);
  }

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1>Data Center</h1>
          <p className="muted">
            Authorized dataset summaries, validated CSV issue imports, and
            formula-safe exports.
          </p>
        </div>
      </div>

      {summaryQuery.isPending ? (
        <LoadingState label="Loading dataset summary…" />
      ) : summaryQuery.isError ? (
        <ErrorState
          message={errorMessage(summaryQuery.error)}
          onRetry={() => summaryQuery.refetch()}
        />
      ) : (
        <section className="cards" aria-label="Accessible dataset totals">
          {[
            ['Projects', summaryQuery.data.projects],
            ['Issues', summaryQuery.data.issues],
            ['Comments', summaryQuery.data.comments],
            ['Activity events', summaryQuery.data.activities],
          ].map(([label, val]) => (
            <article key={label}>
              <Database size={18} aria-hidden="true" />
              <h2>{label}</h2>
              <strong>{val}</strong>
            </article>
          ))}
        </section>
      )}

      <div className="grid-2">
        <section className="panel">
          <h2>
            <Download size={16} aria-hidden="true" /> Export Authorized Dataset
          </h2>
          <p className="muted small">
            Exports only issues from projects you own or belong to. CSV cells
            are sanitized against spreadsheet formula injection.
          </p>
          <div className="field-group">
            <label htmlFor="export-project">Scope</label>
            <select
              id="export-project"
              value={exportProject}
              onChange={(e) => setExportProject(e.target.value)}
            >
              <option value="">All accessible projects</option>
              {(projectsQuery.data || []).map((p) => (
                <option key={p._id} value={p._id}>
                  {p.key} — {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="actions-row">
            <button
              type="button"
              className="primary"
              onClick={() => handleExport('csv')}
            >
              <FileSpreadsheet size={15} />
              Download CSV
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => handleExport('json')}
            >
              <Download size={15} />
              Download JSON
            </button>
          </div>
        </section>

        <section className="panel">
          <h2>
            <Upload size={16} aria-hidden="true" /> CSV Issue Import
          </h2>
          <div className="field-group">
            <label htmlFor="import-project">Target project</label>
            <select
              id="import-project"
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                setPreview(null);
              }}
            >
              <option value="">Select an active project…</option>
              {activeProjects.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.key} — {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="csv-file">Upload CSV file (max 512 KB)</label>
            <input
              id="csv-file"
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileUpload}
            />
          </div>

          <div className="field-group">
            <label htmlFor="csv-text">CSV payload</label>
            <textarea
              id="csv-text"
              rows={6}
              className="mono small"
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                setPreview(null);
              }}
            />
          </div>

          {importError && (
            <p className="error" role="alert">
              {importError}
            </p>
          )}

          <div className="actions-row">
            <button
              type="button"
              className="secondary"
              disabled={
                !projectId || !csvText.trim() || previewMutation.isPending
              }
              onClick={() => previewMutation.mutate()}
            >
              {previewMutation.isPending ? 'Validating…' : 'Preview import'}
            </button>
            {preview && preview.summary.validCount > 0 && (
              <button
                type="button"
                className="primary"
                disabled={commitMutation.isPending}
                onClick={() => commitMutation.mutate()}
              >
                {commitMutation.isPending
                  ? 'Importing…'
                  : `Import ${preview.summary.validCount} valid issue(s)`}
              </button>
            )}
          </div>
        </section>
      </div>

      {preview && (
        <section className="panel" aria-label="Import preview results">
          <h2>Import Preview ({preview.totalRows} rows)</h2>
          <div className="badge-row">
            <span className="badge badge-status-resolved">
              <CheckCircle2 size={12} /> Valid: {preview.summary.validCount}
            </span>
            <span className="badge badge-status-in_progress">
              Duplicates: {preview.summary.duplicateCount}
            </span>
            <span className="badge badge-priority-critical">
              <AlertTriangle size={12} /> Invalid:{' '}
              {preview.summary.invalidCount}
            </span>
          </div>

          {preview.invalidRows.length > 0 && (
            <div>
              <h3 className="small">Invalid rows</h3>
              <ul className="compact-list">
                {preview.invalidRows.map((row) => (
                  <li key={row.rowNumber}>
                    <span>
                      Row {row.rowNumber} ({row.title || 'untitled'}):{' '}
                      <span className="text-danger">
                        {row.errors.join('; ')}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {preview.duplicateRows.length > 0 && (
            <div>
              <h3 className="small">Duplicate rows (skipped)</h3>
              <ul className="compact-list">
                {preview.duplicateRows.map((row) => (
                  <li key={row.rowNumber}>
                    <span>
                      Row {row.rowNumber}: {row.title} —{' '}
                      <span className="muted">{row.reason}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
