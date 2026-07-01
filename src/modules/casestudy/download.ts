// Download the case study report PDF (viewGroupDetails → report.report_url, a signed S3
// file URL) to the device with NO further prompts — mirrors the Student Projects file
// download (src/modules/projects/screens/sheets.tsx):
//   • Android → react-native-blob-util's DownloadManager drops the file straight into the
//     public Downloads folder and posts a system notification. No permission prompt.
//   • iOS → save into the app's Documents dir (visible in Files when file sharing is on).
//     No share sheet → no further interaction.
import { Platform } from 'react-native';
import RNBlobUtil from 'react-native-blob-util';

// Downloads + saves the report; resolves true on success, throws on failure (the caller
// toasts on success / alerts on error). There is no "cancel" path — nothing to prompt.
export const downloadReportFile = async (url: string, fileName: string): Promise<boolean> => {
  const safe = fileName.replace(/[^\w.-]+/g, '_') || 'Case_Study_Report.pdf';
  const name = /\.pdf$/i.test(safe) ? safe : `${safe}.pdf`;
  const { dirs } = RNBlobUtil.fs;
  const mime = 'application/pdf';

  if (Platform.OS === 'android') {
    await RNBlobUtil.config({
      addAndroidDownloads: {
        useDownloadManager: true,
        notification: true,
        title: name,
        path: `${dirs.DownloadDir}/${name}`,
        mediaScannable: true,
        mime,
      },
    }).fetch('GET', url);
  } else {
    await RNBlobUtil.config({ path: `${dirs.DocumentDir}/${name}` }).fetch('GET', url);
  }
  return true;
};
