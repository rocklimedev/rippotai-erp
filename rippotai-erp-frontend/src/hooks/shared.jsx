import React from 'react';
import { downloadFile } from '@/lib/download-file';
import { responseDownloadName } from '@/lib/download-name';
import { toast } from 'sonner';

export async function downloadDocument(docId, filename) {
  try {
    await downloadFile(`/documents/${encodeURIComponent(docId)}/download`, {
      fallbackName: filename,
      resolveName: (headers) => responseDownloadName(headers.get('Content-Disposition'), filename, 'Document'),
    });
  } catch {
    toast.error('Download failed');
  }
}

export const Shell = ({ title, subtitle, action, children }) => (
  <div className="space-y-5">
    <div className="flex items-start justify-between flex-wrap gap-3">
      <div>
        <div className="text-[11px] normal-case tracking-widest text-[#B5C4B6] mb-1.5 font-semibold">
          Documents
        </div>
        <h1 className="text-[34px] font-bold text-[#333333]" style={{ fontFamily: 'Poppins' }}>
          {title}
        </h1>
        {subtitle && <p className="text-[14px] text-[#6B7B7C] mt-1">{subtitle}</p>}
      </div>
      {action}
    </div>
    {children}
  </div>
);

export const Card = ({ children, className = '' }) => (
  <div className={`bc-card p-5 ${className}`}>{children}</div>
);

export const Input = (p) => (
  <input {...p} className={`bc-input h-10 w-full ${p.className || ''}`} />
);

export const TextArea = (p) => (
  <textarea {...p} className={`bc-input w-full text-[14px] ${p.className || ''}`} />
);

export const CATEGORIES = [
  'Agreements',
  'Pitch',
  'Scope of Work',
  'Time and Cost',
  'Project Brief',
  'Site Reki',
  'BOQs',
  'Drawings',
  'GFC Drawings',
  '3D Views',
  'Approvals',
  'Other',
  'Handover Documents',
];
