// Case study report PDF download (viewGroupDetails → report.report_url, a signed S3 file
// URL). Delegates to the shared `@core/utils` `downloadToDevice` so it behaves identically
// to every other module: Android saves to the public Downloads folder + system
// notification; iOS presents a single share / "Save to Files" sheet.
import { downloadToDevice } from '@core/utils';

// Downloads + saves the report; resolves true on success, throws on failure (the caller
// toasts on success / alerts on error).
export const downloadReportFile = async (url: string, fileName: string): Promise<boolean> => {
  const safe = fileName.replace(/[^\w.-]+/g, '_') || 'Case_Study_Report.pdf';
  const name = /\.pdf$/i.test(safe) ? safe : `${safe}.pdf`;
  await downloadToDevice({ url, filename: name, mimeType: 'application/pdf' });
  return true;
};
