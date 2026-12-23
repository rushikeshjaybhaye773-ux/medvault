import React, { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { MediaType, Subject } from '@/types';
import { formatBytes } from '@/utils/format';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';

interface QueuedFile {
  id: string;
  file: File;
  title: string;
  progress: number;
  speedBps: number;
  etaSeconds: number;
  status: 'pending' | 'uploading' | 'paused' | 'completed' | 'error';
  error?: string;
  abortController?: AbortController;
}

const CHUNK_SIZE = 25 * 1024 * 1024; // 25 MB parts for large 10GB+ video multipart uploads

function inferMediaType(file: File): MediaType {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (['mp4', 'webm', 'mov', 'mkv'].includes(ext)) return 'video';
  if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) return 'image';
  if (ext === 'pdf') return 'pdf';
  if (ext === 'pptx') return 'presentation';
  return 'document';
}

export function UploadMaterialPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [subjectId, setSubjectId] = useState('');
  const [folderId, setFolderId] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'shared_all' | 'selected'>('shared_all');
  const [deidentifiedConfirmed, setDeidentifiedConfirmed] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const { data: subjectsData } = useQuery({
    queryKey: ['subjects'],
    queryFn: async () => (await api.get('/subjects')).data,
  });

  const { data: foldersData } = useQuery({
    queryKey: ['folders-for-upload', subjectId],
    enabled: Boolean(subjectId),
    queryFn: async () => (await api.get('/subjects/folders/list', { params: { subjectId } })).data,
  });

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const next: QueuedFile[] = Array.from(files).map((file) => ({
      id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
      file,
      title: file.name.replace(/\.[^.]+$/, ''),
      progress: 0,
      speedBps: 0,
      etaSeconds: 0,
      status: 'pending',
    }));
    setQueue((prev) => [...prev, ...next]);
  };

  const updateItem = (id: string, patch: Partial<QueuedFile>) => {
    setQueue((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  };

  const uploadSingleItem = async (item: QueuedFile) => {
    if (!subjectId) {
      toast.error('Please select a Subject before uploading.');
      return;
    }

    const mediaType = inferMediaType(item.file);
    if (mediaType === 'image' && !deidentifiedConfirmed) {
      toast.error('Please confirm that medical images are de-identified before uploading.');
      return;
    }

    const controller = new AbortController();
    updateItem(item.id, { status: 'uploading', error: undefined, abortController: controller });

    const isMultipart = item.file.size > 50 * 1024 * 1024;
    const partCount = isMultipart ? Math.ceil(item.file.size / CHUNK_SIZE) : 1;

    try {
      const initRes = await api.post('/content/uploads/initiate', {
        fileName: item.file.name,
        mimeType: item.file.type || 'application/octet-stream',
        fileSizeBytes: item.file.size,
        mediaType,
        subjectId,
        isMultipart,
        partCount,
      });

      const { uploadSessionId, uploadUrl, partUrls, conversionNote, duplicateWarning } = initRes.data;
      if (duplicateWarning) toast.warning(duplicateWarning);
      if (conversionNote) toast.info(conversionNote);

      const startedAt = Date.now();
      let uploadedParts: Array<{ partNumber: number; etag: string }> = [];

      if (isMultipart && Array.isArray(partUrls)) {
        let uploadedBytes = 0;
        for (const p of partUrls) {
          const start = (p.partNumber - 1) * CHUNK_SIZE;
          const end = Math.min(item.file.size, start + CHUNK_SIZE);
          const chunk = item.file.slice(start, end);

          const putRes = await axios.put(p.url, chunk, {
            signal: controller.signal,
            headers: { 'Content-Type': item.file.type || 'application/octet-stream' },
            onUploadProgress: (ev) => {
              const totalLoaded = uploadedBytes + (ev.loaded || 0);
              const elapsed = Math.max(0.1, (Date.now() - startedAt) / 1000);
              const speedBps = totalLoaded / elapsed;
              const etaSeconds = speedBps > 0 ? Math.round((item.file.size - totalLoaded) / speedBps) : 0;
              updateItem(item.id, {
                progress: Math.min(99, Math.round((totalLoaded / item.file.size) * 100)),
                speedBps,
                etaSeconds,
              });
            },
          });

          uploadedBytes += chunk.size;
          const etag = putRes.headers.etag || putRes.data?.etag || `"part-${p.partNumber}"`;
          uploadedParts.push({ partNumber: p.partNumber, etag });
        }
      } else {
        await axios.put(uploadUrl, item.file, {
          signal: controller.signal,
          headers: { 'Content-Type': item.file.type || 'application/octet-stream' },
          onUploadProgress: (ev) => {
            const loaded = ev.loaded || 0;
            const elapsed = Math.max(0.1, (Date.now() - startedAt) / 1000);
            const speedBps = loaded / elapsed;
            const etaSeconds = speedBps > 0 ? Math.round((item.file.size - loaded) / speedBps) : 0;
            updateItem(item.id, {
              progress: Math.min(99, Math.round((loaded / item.file.size) * 100)),
              speedBps,
              etaSeconds,
            });
          },
        });
      }

      await api.post('/content/uploads/complete', {
        uploadSessionId,
        parts: isMultipart ? uploadedParts : undefined,
        title: item.title || item.file.name,
        description,
        subjectId,
        folderId: folderId || null,
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
        visibility,
        deidentifiedConfirmed,
      });

      updateItem(item.id, { status: 'completed', progress: 100, etaSeconds: 0 });
      toast.success(`Uploaded "${item.title}"`);
    } catch (err: any) {
      if (axios.isCancel(err)) {
        updateItem(item.id, { status: 'paused' });
      } else {
        const msg = err?.response?.data?.error || err?.message || 'Upload failed';
        updateItem(item.id, { status: 'error', error: msg });
        toast.error(msg);
      }
    }
  };

  const handleStartAll = async () => {
    for (const item of queue) {
      if (item.status === 'pending' || item.status === 'error' || item.status === 'paused') {
        await uploadSingleItem(item);
      }
    }
  };

  const initialHint = searchParams.get('type');

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Upload Study Material</h1>
        <p className="text-sm text-muted-foreground">
          Direct-to-cloud encrypted upload for MD videos, de-identified medical images, PDFs, and presentations.
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-700 dark:text-amber-300">
        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
        <div>
          <strong>Medical Privacy & Copyright Notice:</strong> Never upload patient-identifying
          information (names, MRNs, faces, or DICOM headers with PHI). Only upload legally shareable
          educational materials.
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Material Metadata</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Subject *</label>
            <select
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setFolderId('');
              }}
              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">Select a Subject...</option>
              {(subjectsData?.subjects || []).map((s: Subject) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium">Folder (Optional)</label>
            <select
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              disabled={!subjectId}
              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm disabled:opacity-50"
            >
              <option value="">Root of Subject</option>
              {(foldersData?.folders || []).map((f: any) => (
                <option key={f._id} value={f._id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-medium">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief clinical summary, key takeaways, or exam relevance..."
              className="w-full rounded-lg border border-input bg-background p-3 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium">Tags (comma separated)</label>
            <input
              type="text"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="ecg, arrhythmia, high-yield"
              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium">Visibility</label>
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as any)}
              className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="shared_all">Shared With All Authorized Members</option>
              <option value="private">Private (Only Me & Admins)</option>
              <option value="selected">Selected Users / Groups</option>
            </select>
          </div>

          <label className="flex items-center gap-2 text-xs sm:col-span-2 cursor-pointer">
            <input
              type="checkbox"
              checked={deidentifiedConfirmed}
              onChange={(e) => setDeidentifiedConfirmed(e.target.checked)}
              className="h-4 w-4 rounded border-input"
            />
            <span>
              I confirm that any medical images/cases are fully de-identified and contain no patient PHI.
            </span>
          </label>
        </CardContent>
      </Card>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          addFiles(e.dataTransfer.files);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center transition-colors ${
          isDragging ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'
        }`}
      >
        <FileUp className="h-10 w-10 text-primary mb-3" />
        <p className="text-sm font-semibold">
          Drag and drop {initialHint ? `${initialHint} ` : ''}files here, or click to browse
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Supports MP4, WebM, MOV, MKV, JPG, PNG, WebP, PDF, DOCX, PPTX, TXT
        </p>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => addFiles(e.target.files)}
        />
      </div>

      {/* Upload Queue */}
      {queue.length > 0 && (
        <Card className="p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Upload Queue ({queue.length})</h3>
            <div className="flex gap-2">
              <Button size="sm" onClick={handleStartAll}>
                <Upload className="h-4 w-4" />
                Start All Uploads
              </Button>
              <Button size="sm" variant="outline" onClick={() => navigate('/my-uploads')}>
                Go to My Uploads
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            {queue.map((item) => (
              <div key={item.id} className="rounded-xl border border-border p-3 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <input
                    type="text"
                    value={item.title}
                    disabled={item.status === 'uploading' || item.status === 'completed'}
                    onChange={(e) => updateItem(item.id, { title: e.target.value })}
                    className="h-8 flex-1 rounded border border-input bg-background px-2.5 text-sm font-medium"
                  />
                  <span className="text-xs text-muted-foreground shrink-0">
                    {formatBytes(item.file.size)}
                  </span>
                  <div className="flex items-center gap-1">
                    {item.status === 'uploading' && (
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => item.abortController?.abort()}
                        title="Pause / Cancel"
                      >
                        <Pause className="h-4 w-4" />
                      </Button>
                    )}
                    {(item.status === 'pending' || item.status === 'paused' || item.status === 'error') && (
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => uploadSingleItem(item)}
                        title="Start / Retry"
                      >
                        {item.status === 'error' ? (
                          <RotateCcw className="h-4 w-4" />
                        ) : (
                          <Play className="h-4 w-4" />
                        )}
                      </Button>
                    )}
                    {item.status !== 'uploading' && (
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => setQueue((q) => q.filter((x) => x.id !== item.id))}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full transition-all ${
                      item.status === 'error'
                        ? 'bg-destructive'
                        : item.status === 'completed'
                        ? 'bg-emerald-500'
                        : 'bg-primary'
                    }`}
                    style={{ width: `${item.progress}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    {item.status === 'completed' && (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    )}
                    {item.status === 'error' && (
                      <XCircle className="h-3.5 w-3.5 text-destructive" />
                    )}
                    {item.error || item.status}
                  </span>
                  <span>
                    {item.progress}%
                    {item.status === 'uploading' && item.speedBps > 0
                      ? ` • ${formatBytes(item.speedBps)}/s • ${item.etaSeconds}s left`
                      : ''}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
