import { NativeModules } from 'react-native';
import { violationBus } from '../utils/ViolationEventBus';

const { ExamGuardNative } = NativeModules;

// Comprehensive AI app blacklist — same concept as blacklist.py
const AI_APP_BLACKLIST = [
  // AI Chatbots
  'com.openai.chatgpt',
  'com.anthropic.claude',
  'com.google.android.googlequicksearchbox',
  'com.google.android.apps.bard',
  'com.microsoft.copilot',
  'com.perplexity.app',
  'com.inflection.pi',
  'com.character.ai',
  // AI Writing
  'com.grammarly.android.keyboard',
  'com.wordtune.editor',
  'com.jasper.ai',
  // AI Search
  'com.you.browser',
  'com.opera.browser',
  // Screen sharing / Remote access
  'com.anydesk.anydeskandroid',
  'com.teamviewer.teamviewer',
  'com.realvnc.viewer.android',
  'com.logmein.rescuereceiver',
  // AI Assistants
  'com.amazon.alexa',
  'com.samsung.android.bixby.agent',
  'com.huawei.vassistant',
  // Cheating tools
  'com.lbe.parallel.intl',
  'com.excelliance.dualaid',
  'com.ludashi.dualspace',
];

interface RunningProcess {
  processName: string;
  importance: number;
}

interface RunningService {
  service: string;
  process: string;
  foreground: boolean;
}

export class ProcessMonitorGuard {
  private pollInterval: ReturnType<typeof setInterval> | null = null;
  private detectedProcesses = new Set<string>();
  private detectedServices = new Set<string>();

  start(): void {
    this.runChecks();
    this.pollInterval = setInterval(this.runChecks, 5000);
  }

  stop(): void {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    this.detectedProcesses.clear();
    this.detectedServices.clear();
  }

  private runChecks = async (): Promise<void> => {
    await this.checkRunningProcesses();
    await this.checkRunningServices();
  };

  private checkRunningProcesses = async (): Promise<void> => {
    if (!ExamGuardNative?.getRunningProcesses) return;
    try {
      const processes: RunningProcess[] = await ExamGuardNative.getRunningProcesses();
      for (const process of processes) {
        const matched = AI_APP_BLACKLIST.find(app =>
          process.processName.toLowerCase().includes(app.toLowerCase())
        );
        if (matched && !this.detectedProcesses.has(process.processName)) {
          this.detectedProcesses.add(process.processName);
          violationBus.emit(
            'SUSPICIOUS_APP_FOREGROUND',
            'AI app detected in running processes: ' + process.processName,
            { processName: process.processName, importance: process.importance },
            'critical'
          );
        }
      }
    } catch {}
  };

  private checkRunningServices = async (): Promise<void> => {
    if (!ExamGuardNative?.getRunningServices) return;
    try {
      const services: RunningService[] = await ExamGuardNative.getRunningServices();
      for (const service of services) {
        const matched = AI_APP_BLACKLIST.find(app =>
          service.service.toLowerCase().includes(app.toLowerCase()) ||
          service.process.toLowerCase().includes(app.toLowerCase())
        );
        if (matched && !this.detectedServices.has(service.service)) {
          this.detectedServices.add(service.service);
          violationBus.emit(
            'SUSPICIOUS_APP_FOREGROUND',
            'AI app service running in background: ' + service.service,
            { service: service.service, process: service.process, foreground: service.foreground },
            'high'
          );
        }
      }
    } catch {}
  };
}